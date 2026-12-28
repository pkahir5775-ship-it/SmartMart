import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { Product } from "../src/models/Product.js";
import {
  closePerformanceDatabase,
  connectPerformanceDatabase,
  parseLongOption,
  redactErrorMessage
} from "./performanceMongoDb.js";
import { ROLES, USER_STATUSES } from "../src/constants/roles.js";

const SAMPLE_COUNT = 20;
const WARMUP_COUNT = 2;
const EXPLAIN_COUNT = 5;
const POS_PAGE_SIZE = 24;
const BENCHMARK_USER_ID = new mongoose.Types.ObjectId(
  "00000000000000000000b001"
);
const TEST_ONLY_SECRET = crypto.randomBytes(48).toString("hex");
const CANDIDATE_INDEXES = [
  {
    keys: { isActive: 1, name: 1 },
    options: { name: "perf_pos_active_name" }
  },
  {
    keys: { categoryId: 1, isActive: 1, name: 1 },
    options: { name: "perf_pos_category_active_name" }
  }
];

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};

const percentile95 = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * 0.95) - 1];
};

const summarize = (values) => ({
  median: Number(median(values).toFixed(3)),
  p95: Number(percentile95(values).toFixed(3)),
  samples: values.length
});

const collectPlanDetails = (plan) => {
  const stages = new Set();
  const indexNames = new Set();
  const visit = (value) => {
    if (!value || typeof value !== "object") return;
    if (typeof value.stage === "string") stages.add(value.stage);
    if (typeof value.indexName === "string") indexNames.add(value.indexName);
    for (const child of Object.values(value)) visit(child);
  };
  visit(plan);
  return {
    stages: [...stages].sort(),
    indexNames: [...indexNames].sort(),
    hasCollectionScan: stages.has("COLLSCAN"),
    hasIndexScan: stages.has("IXSCAN")
  };
};

const getExplainExecutionStats = (explain) =>
  explain.executionStats ||
  explain.stages?.find((stage) => stage.$cursor)?.$cursor?.executionStats ||
  null;

const summarizeExplain = async (explainQuery) => {
  const results = [];
  for (let index = 0; index < EXPLAIN_COUNT; index += 1) {
    results.push(await explainQuery());
  }
  const latest = results[results.length - 1];
  const statistics = results.map(getExplainExecutionStats);
  if (statistics.some((stats) =>
    !stats ||
    typeof stats.executionTimeMillis !== "number" ||
    typeof stats.totalDocsExamined !== "number" ||
    typeof stats.totalKeysExamined !== "number"
  )) {
    throw new Error("MongoDB did not return complete executionStats for an explain.");
  }
  const executionStats = statistics[statistics.length - 1];
  const winningPlan =
    latest.queryPlanner?.winningPlan ||
    latest.queryPlanner?.winningPlan?.queryPlan ||
    latest.stages ||
    null;
  const planDetails = collectPlanDetails(winningPlan);
  const executionTimes = statistics.map((stats) => stats.executionTimeMillis);
  const docsExamined = statistics.map((stats) => stats.totalDocsExamined);
  const keysExamined = statistics.map((stats) => stats.totalKeysExamined);

  return {
    executionTimeMillis: summarize(executionTimes),
    totalDocsExamined: summarize(docsExamined),
    totalKeysExamined: summarize(keysExamined),
    nReturned: executionStats.nReturned ?? null,
    winningPlan:
      latest.queryPlanner?.winningPlan ||
      latest.stages?.find((stage) => stage.$cursor)?.$cursor?.queryPlanner
        ?.winningPlan ||
      latest.stages ||
      null,
    ...planDetails
  };
};

const measureOperation = async (operation, validate) => {
  for (let index = 0; index < WARMUP_COUNT; index += 1) {
    validate(await operation());
  }
  const samples = [];
  for (let index = 0; index < SAMPLE_COUNT; index += 1) {
    const startedAt = performance.now();
    const result = await operation();
    samples.push(performance.now() - startedAt);
    validate(result);
  }
  return summarize(samples);
};

const makeQueryCases = (categoryId) => [
  { name: "name_search", query: { search: "Organic Oat Milk" } },
  { name: "partial_name_search", query: { search: "at Mi" } },
  { name: "exact_sku_search", query: { search: "PF-000123" } },
  { name: "partial_sku_search", query: { search: "F-0001" } },
  { name: "exact_barcode_search", query: { search: "SM000000000123" } },
  { name: "partial_barcode_search", query: { search: "SM0000000" } },
  { name: "brand_search", query: { search: "Northstar Foods" } },
  { name: "empty_search", query: {} },
  { name: "category_filter", query: { categoryId, isActive: "true" } },
  { name: "active_filter", query: { isActive: "true" } },
  { name: "inactive_filter", query: { isActive: "false" } },
  {
    name: "pagination",
    query: { categoryId, isActive: "true", page: 4 }
  },
  {
    name: "combined_filters",
    query: { search: "Black", categoryId, isActive: "true" }
  }
];

const buildApiParams = (query) => ({
  view: "pos",
  includeAvailableStock: "true",
  page: 1,
  limit: POS_PAGE_SIZE,
  sortBy: "name",
  sortOrder: "asc",
  ...query
});

const issueHttpRequest = async ({ baseUrl, token, endpoint, query }) => {
  const url = new URL(
    endpoint.replace(/^\/+/, ""),
    `${baseUrl.replace(/\/+$/, "")}/`
  );
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const startedAt = performance.now();
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30000)
  });
  const payload = await response.json();
  const elapsedMs = performance.now() - startedAt;
  if (!response.ok) {
    throw new Error(`Test product API returned HTTP ${response.status}.`);
  }
  return { payload, elapsedMs };
};

const benchmarkEndpoint = async (request, validateResponse) => {
  for (let index = 0; index < WARMUP_COUNT; index += 1) {
    const warmup = await issueHttpRequest(request);
    validateResponse(warmup.payload);
  }
  const samples = [];
  let finalPayload;
  for (let index = 0; index < SAMPLE_COUNT; index += 1) {
    const sample = await issueHttpRequest(request);
    validateResponse(sample.payload);
    samples.push(sample.elapsedMs);
    finalPayload = sample.payload;
  }
  return {
    latencyMs: summarize(samples),
    resultCount: finalPayload?.data?.products?.length ?? null,
    total: finalPayload?.data?.pagination?.total ?? null
  };
};

const createBenchmarkUser = async () => {
  const { User } = await import("../src/models/User.js");
  const now = new Date();
  const user = {
    _id: BENCHMARK_USER_ID,
    name: "SmartMart Test Cashier",
    email: "perf-cashier@smartmart.test",
    role: "Cashier",
    isActive: true,
    status: USER_STATUSES.ACTIVE,
    statusHistory: [],
    createdAt: now,
    updatedAt: now
  };
  await User.collection.updateOne(
    { _id: BENCHMARK_USER_ID },
    { $setOnInsert: user },
    { upsert: true }
  );
  const stored = await User.collection.findOne({ _id: BENCHMARK_USER_ID });
  if (
    !stored ||
    stored.email !== user.email ||
    stored.role !== user.role ||
    stored.isActive !== true ||
    stored.status !== USER_STATUSES.ACTIVE
  ) {
    throw new Error("The isolated benchmark cashier record did not verify.");
  }
  return User;
};

const ensureCandidateIndexes = async () => {
  const created = [];
  for (const index of CANDIDATE_INDEXES) {
    const startedAt = performance.now();
    const name = await Product.collection.createIndex(index.keys, index.options);
    created.push({
      name,
      keys: index.keys,
      buildMs: Number((performance.now() - startedAt).toFixed(2))
    });
  }
  return created;
};

const getCollectionStats = async (db) => {
  const stats = await db.command({
    collStats: Product.collection.name,
    scale: 1
  });
  return {
    count: stats.count,
    sizeBytes: stats.size,
    storageSizeBytes: stats.storageSize,
    totalIndexSizeBytes: stats.totalIndexSize,
    indexSizesBytes: stats.indexSizes
  };
};

const main = async () => {
  const args = process.argv.slice(2);
  const size = Number(parseLongOption(args, "size"));
  const phase = parseLongOption(args, "phase", "baseline");
  if (![1000, 10000, 50000, 100000].includes(size)) {
    throw new Error("--size must be 1000, 10000, 50000, or 100000.");
  }
  if (!["baseline", "after"].includes(phase)) {
    throw new Error("--phase must be baseline or after.");
  }
  const applyCandidateIndexes = args.includes("--apply-candidate-indexes");
  if (applyCandidateIndexes && phase !== "after") {
    throw new Error("Candidate indexes are allowed only for --phase after.");
  }

  const originalRuntimeUri = process.env.MONGODB_URI || "";
  const { db, databaseName, state } = await connectPerformanceDatabase({
    phase,
    size
  });
  if (
    originalRuntimeUri &&
    originalRuntimeUri === process.env.MONGODB_TEST_URI
  ) {
    throw new Error("Refusing to benchmark the runtime MongoDB URI.");
  }
  const productCount = await Product.countDocuments();
  if (productCount !== size) {
    throw new Error(`Expected ${size} test products, found ${productCount}.`);
  }
  const unownedProducts = await Product.countDocuments({
    seedKey: { $not: /^smartmart-products-v1-/ }
  });
  if (unownedProducts > 0) {
    throw new Error("Unowned products exist in the test collection; benchmark stopped.");
  }

  const indexesBefore = await Product.collection.indexes();
  const indexStorageBefore = await getCollectionStats(db);
  const candidateIndexes = applyCandidateIndexes
    ? await ensureCandidateIndexes()
    : [];
  const indexesAfter = await Product.collection.indexes();
  const indexStorage = await getCollectionStats(db);
  const serverInfo = await db.admin().command({ buildInfo: 1 });

  process.env.MONGODB_URI = "";
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = TEST_ONLY_SECRET;
  process.env.JWT_REFRESH_SECRET = crypto.randomBytes(48).toString("hex");
  const {
    getProducts,
    getProductBySku,
    buildProductSearchFilter,
    POS_PRODUCT_SEARCH_FIELDS
  } = await import("../src/services/product.service.js");
  const { findProductByBarcode } = await import("../src/services/barcode.service.js");
  const { env } = await import("../src/config/env.js");
  const { default: app } = await import("../src/app.js");
  const { User } = await import("../src/models/User.js");
  if (env.jwtSecret !== TEST_ONLY_SECRET) {
    throw new Error("The isolated benchmark JWT secret was not applied.");
  }

  await createBenchmarkUser();
  const token = jwt.sign(
    { sub: BENCHMARK_USER_ID.toString(), role: ROLES.CASHIER },
    TEST_ONLY_SECRET,
    { expiresIn: "2h" }
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
  const categoryId = "000000000000000000000002";
  const queryResults = [];
  const directLookups = [];

  try {
    for (const queryCase of makeQueryCases(categoryId)) {
      const params = buildApiParams(queryCase.query);
      const filter = buildProductSearchFilter(params);
      const expectedTotal = await Product.countDocuments(filter);
      const countFilter = Product.countDocuments(filter).cast(Product);
      const listExplain = await summarizeExplain(() =>
        Product.find(filter)
          .select(POS_PRODUCT_SEARCH_FIELDS)
          .sort({ [params.sortBy]: 1 })
          .skip((params.page - 1) * params.limit)
          .limit(params.limit)
          .explain("executionStats")
      );
      const countExplain = await summarizeExplain(() =>
        Product.aggregate([
          { $match: countFilter },
          { $count: "total" }
        ]).explain("executionStats")
      );
      const countLatencyMs = await measureOperation(
        () => Product.countDocuments(filter),
        (total) => {
          if (total !== expectedTotal) {
            throw new Error(
              `Count result changed for benchmark case '${queryCase.name}'.`
            );
          }
        }
      );
      const apiResult = await benchmarkEndpoint(
        {
          baseUrl,
          token,
          endpoint: "/products",
          query: params
        },
        (payload) => {
          if (payload?.data?.pagination?.total !== expectedTotal) {
            throw new Error(
              `Result count changed for benchmark case '${queryCase.name}'.`
            );
          }
          if (!Array.isArray(payload?.data?.products)) {
            throw new Error(
              `Product response shape changed for benchmark case '${queryCase.name}'.`
            );
          }
        }
      );

      const serviceStartedAt = performance.now();
      const serviceResult = await getProducts(params);
      const serviceLatencyMs = performance.now() - serviceStartedAt;
      if (serviceResult.pagination.total !== expectedTotal) {
        throw new Error(`Service result count changed for '${queryCase.name}'.`);
      }
      queryResults.push({
        name: queryCase.name,
        params,
        expectedTotal,
        listExplain,
        countExplain,
        countLatencyMs,
        serviceLatencyMs: Number(serviceLatencyMs.toFixed(3)),
        api: apiResult
      });
    }

    for (const lookup of [
      {
        name: "exact_sku",
        endpoint: "/products/sku/PF-000123",
        filter: { sku: "PF-000123" },
        validate: (payload) =>
          payload?.data?.product?.sku === "PF-000123",
        service: () => getProductBySku("PF-000123")
      },
      {
        name: "exact_barcode",
        endpoint: "/products/barcode/SM000000000123",
        filter: { barcode: "SM000000000123", isActive: true },
        validate: (payload) =>
          payload?.data?.product?.barcode === "SM000000000123",
        service: () => findProductByBarcode("SM000000000123")
      }
    ]) {
      const explain = await summarizeExplain(() =>
        Product.findOne(lookup.filter)
          .select("_id sku barcode")
          .explain("executionStats")
      );
      const api = await benchmarkEndpoint(
        {
          baseUrl,
          token,
          endpoint: lookup.endpoint
        },
        (payload) => {
          if (!lookup.validate(payload)) {
            throw new Error(`Exact lookup failed for '${lookup.name}'.`);
          }
        }
      );
      const serviceStartedAt = performance.now();
      await lookup.service();
      directLookups.push({
        name: lookup.name,
        explain,
        serviceLatencyMs: Number(
          (performance.now() - serviceStartedAt).toFixed(3)
        ),
        api
      });
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  const result = {
    reportVersion: 1,
    measuredAt: new Date().toISOString(),
    databaseName,
    phase,
    datasetSize: size,
    datasetVersion: state.datasetVersion,
    mongoServerVersion: serverInfo.version,
    sampleCount: SAMPLE_COUNT,
    warmupCount: WARMUP_COUNT,
    explainCount: EXPLAIN_COUNT,
    candidateIndexesApplied: candidateIndexes,
    indexesBefore: indexesBefore.map(({ name, key, unique, sparse }) => ({
      name,
      key,
      ...(unique ? { unique } : {}),
      ...(sparse ? { sparse } : {})
    })),
    indexesAfter: indexesAfter.map(({ name, key, unique, sparse }) => ({
      name,
      key,
      ...(unique ? { unique } : {}),
      ...(sparse ? { sparse } : {})
    })),
    indexStorageBefore,
    indexStorageAfter: indexStorage,
    queryResults,
    directLookups
  };
  const outputPath = parseLongOption(args, "output");
  if (outputPath) {
    const absolutePath = path.resolve(outputPath);
    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.writeFile(absolutePath, JSON.stringify(result, null, 2), "utf8");
    console.log(`Benchmark JSON written to ${absolutePath}`);
  } else {
    console.log(JSON.stringify(result));
  }
};

main()
  .catch((error) => {
    console.error(
      `Product search benchmark stopped safely (${error.name || "Error"}): ${redactErrorMessage(error)}`
    );
    process.exitCode = 1;
  })
  .finally(closePerformanceDatabase);
