import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

dotenv.config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  quiet: true
});

export const PERFORMANCE_DB_PREFIX = "smartmart_performance_test";
export const PERFORMANCE_DATASET_VERSION = "smartmart-products-v1";
export const PERFORMANCE_STATE_COLLECTION = "_smartmartPerformanceState";
const PERFORMANCE_STATE_ID = "product-search-benchmark";
const ALLOWED_SIZES = new Set([1000, 10000, 50000, 100000]);
const ALLOWED_PHASES = new Set(["baseline", "after"]);
const ALLOWED_COLLECTIONS = new Set([
  "categories",
  "products",
  "users",
  PERFORMANCE_STATE_COLLECTION
]);

export const redactErrorMessage = (error) =>
  String(error?.message || "Unexpected error")
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, "[MongoDB URI redacted]")
    .replace(/(password|passwd|secret|token)=([^&\s]+)/gi, "$1=[redacted]");

export const getPerformanceDatabaseName = (phase, size) => {
  if (!ALLOWED_PHASES.has(phase) || !ALLOWED_SIZES.has(Number(size))) {
    throw new Error("Benchmark phase or dataset size is unsupported.");
  }
  if (phase === "baseline" && Number(size) === 1000) {
    return PERFORMANCE_DB_PREFIX;
  }
  return `${PERFORMANCE_DB_PREFIX}_${phase}_${Number(size)}`;
};

export const validatePerformanceUri = ({
  uri,
  phase,
  size,
  runtimeUri = "",
  remoteConfirmation = ""
}) => {
  if (!uri) {
    throw new Error("MONGODB_TEST_URI must be set explicitly.");
  }
  if (runtimeUri && uri === runtimeUri) {
    throw new Error("The test URI must not equal MONGODB_URI.");
  }

  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("MONGODB_TEST_URI is not a valid MongoDB URI.");
  }
  if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol)) {
    throw new Error("MONGODB_TEST_URI must use the MongoDB protocol.");
  }

  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  if (databaseName !== getPerformanceDatabaseName(phase, size)) {
    throw new Error("The URI database name does not match the requested test target.");
  }

  const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
  if (!localHosts.has(parsed.hostname) && remoteConfirmation !== "YES") {
    throw new Error(
      "Remote MongoDB requires SMARTMART_TEST_MONGODB_CONFIRMED=YES after verifying it is an isolated test cluster."
    );
  }

  return { databaseName, isLocal: localHosts.has(parsed.hostname) };
};

export const assertPerformanceDatabaseOwnership = async ({
  db,
  databaseName,
  phase,
  size,
  initializeIfEmpty = false
}) => {
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  const collectionNames = collections.map((collection) => collection.name);
  const unknownCollections = collectionNames.filter(
    (name) => !ALLOWED_COLLECTIONS.has(name)
  );
  if (unknownCollections.length > 0) {
    throw new Error("The target database contains an unrecognized collection; refusing to use it.");
  }

  const stateCollection = db.collection(PERFORMANCE_STATE_COLLECTION);
  let state = await stateCollection.findOne({ _id: PERFORMANCE_STATE_ID });
  if (!state) {
    if (collectionNames.length > 0 || !initializeIfEmpty) {
      throw new Error(
        "The target database is not marked as this benchmark dataset; refusing database operations."
      );
    }

    state = {
      _id: PERFORMANCE_STATE_ID,
      datasetVersion: PERFORMANCE_DATASET_VERSION,
      databaseName,
      phase,
      size: Number(size),
      createdAt: new Date()
    };
    await stateCollection.insertOne(state);
  } else if (
    state.datasetVersion !== PERFORMANCE_DATASET_VERSION ||
    state.databaseName !== databaseName ||
    state.phase !== phase ||
    state.size !== Number(size)
  ) {
    throw new Error(
      "The existing benchmark marker does not match this run; refusing database operations."
    );
  }

  return state;
};

export const connectPerformanceDatabase = async ({
  phase,
  size,
  initializeIfEmpty = false
}) => {
  const runtimeUri = process.env.MONGODB_URI || "";
  const { databaseName, isLocal } = validatePerformanceUri({
    uri: process.env.MONGODB_TEST_URI,
    phase,
    size,
    runtimeUri,
    remoteConfirmation: process.env.SMARTMART_TEST_MONGODB_CONFIRMED
  });

  await mongoose.connect(process.env.MONGODB_TEST_URI, {
    serverSelectionTimeoutMS: 5000,
    autoIndex: false,
    autoCreate: false
  });
  const db = mongoose.connection.db;
  if (!db || db.databaseName !== databaseName || mongoose.connection.name !== databaseName) {
    await mongoose.disconnect();
    throw new Error("Connected MongoDB database did not match the verified test target.");
  }

  const state = await assertPerformanceDatabaseOwnership({
    db,
    databaseName,
    phase,
    size,
    initializeIfEmpty
  });
  return { db, databaseName, isLocal, state };
};

export const closePerformanceDatabase = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

export const parseLongOption = (args, name, fallback = "") => {
  const inlinePrefix = `--${name}=`;
  const inlineValue = args.find((arg) => arg.startsWith(inlinePrefix));
  if (inlineValue) return inlineValue.slice(inlinePrefix.length);

  const optionIndex = args.indexOf(`--${name}`);
  return optionIndex >= 0 ? args[optionIndex + 1] || "" : fallback;
};
