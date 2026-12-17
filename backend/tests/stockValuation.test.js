import assert from "node:assert/strict";
import test from "node:test";
import http from "node:http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { env } from "../src/config/env.js";
import { ROLES } from "../src/constants/roles.js";
import { User } from "../src/models/User.js";
import { InventoryBatch } from "../src/models/InventoryBatch.js";
import { Product } from "../src/models/Product.js";
import { getStockValuationReport, buildStockValuationPipeline } from "../src/services/stockValuation.service.js";
import { generateStockValuationPdf } from "../src/services/stockValuationPdf.service.js";
import { stockValuationQuerySchema } from "../src/validators/inventory.validator.js";
import app from "../src/app.js";

const walk = (value, predicate) => {
  if (predicate(value)) return true;
  if (!value || typeof value !== "object") return false;
  return Object.values(value).some((entry) => walk(entry, predicate));
};

test("stock valuation query validates status filters, IDs, pagination, and export mode", () => {
  const parsed = stockValuationQuerySchema.safeParse({
    categoryId: "507f1f77bcf86cd799439011",
    productId: "507f1f77bcf86cd799439012",
    stockStatus: "low_stock",
    batchStatus: "near_expiry",
    productPage: "2",
    batchPage: "3",
    limit: "50",
    exportAll: "true"
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.productPage, 2);
  assert.equal(parsed.data.batchPage, 3);
  assert.equal(parsed.data.exportAll, true);
  assert.equal(stockValuationQuerySchema.safeParse({ productId: "not-an-id" }).success, false);
  assert.equal(stockValuationQuerySchema.safeParse({ batchStatus: "unknown" }).success, false);
  assert.equal(stockValuationQuerySchema.safeParse({ limit: "101" }).success, false);
});

test("valuation pipeline uses batch snapshots once, classifies expiry, and paginates both tables", () => {
  const now = new Date("2026-04-01T12:00:00.000Z");
  const pipeline = buildStockValuationPipeline({
    search: "Rice",
    categoryId: "507f1f77bcf86cd799439011",
    productId: "507f1f77bcf86cd799439012",
    stockStatus: "low_stock",
    batchStatus: "near_expiry",
    productPage: 2,
    batchPage: 3,
    limit: 10,
    now,
    expiryAlertDays: 30
  });
  const facet = pipeline.find((stage) => stage.$facet)?.$facet;

  assert.equal(pipeline[0].$match.$expr.$and.length, 2);
  assert.equal(
    pipeline.find((stage) => stage.$lookup?.from === InventoryBatch.collection.name)
      .$lookup.foreignField,
    "productId"
  );
  assert.equal(walk(pipeline, (entry) => entry?.$multiply?.[0] === "$$batch.currentQuantity" &&
    entry?.$multiply?.[1] === "$$batch.purchasePrice"), true);
  assert.equal(walk(pipeline, (entry) => entry?.$isNumber === "$$batch.purchasePrice"), true);
  assert.equal(walk(pipeline, (entry) => entry?.$eq?.[0] === "$$batch.status" &&
    entry?.$eq?.[1] === "depleted"), true);
  assert.equal(walk(pipeline, (entry) => entry?.$eq?.[0] === "$$batch.costKnown" &&
    entry?.$eq?.[1] === false), true);
  assert.equal(walk(pipeline, (entry) => entry?.$switch?.branches?.some(
    (branch) => branch.then === "near_expiry"
  )), true);
  assert.ok(facet.products.some((stage) => stage.$skip === 10));
  assert.ok(facet.batches.some((stage) => stage.$skip === 20));
  assert.equal(
    facet.summary.some((stage) => stage.$group?.totalStockValuation?.$sum === "$totalStockValuation"),
    true
  );
  assert.equal(
    walk(pipeline, (entry) => entry?.$cond?.[0] === "$hasBatchRecords" &&
      entry?.$cond?.[1] === "$batchValuation"),
    true
  );
});

test("stock valuation response includes filtered summaries and separate pagination metadata", async () => {
  const originalAggregate = Product.aggregate;
  const originalReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  Product.aggregate = () => ({
    exec: async () => [
      {
        summary: [{
          totalProducts: 2,
          activeProducts: 1,
          lowStockProducts: 1,
          totalStockQuantity: 12,
          totalStockValuation: 300,
          nearExpiryStockValue: 80,
          expiredStockValue: 40,
          unvaluedStockQuantity: 2
        }],
        products: [{ _id: "product-1", totalStockValuation: 300 }],
        batches: [{ _id: "batch-1", batchValue: 80 }],
        productCount: [{ total: 21 }],
        batchCount: [{ total: 31 }]
      }
    ]
  });

  try {
    const report = await getStockValuationReport({
      productPage: 2,
      batchPage: 3,
      limit: 10,
      stockStatus: "low_stock",
      batchStatus: "near_expiry"
    });
    assert.equal(report.summary.totalStockQuantity, 12);
    assert.equal(report.summary.unvaluedStockQuantity, 2);
    assert.equal(report.pagination.products.page, 2);
    assert.equal(report.pagination.products.totalPages, 3);
    assert.equal(report.pagination.batches.page, 3);
    assert.equal(report.pagination.batches.totalPages, 4);
    assert.equal(report.filters.batchStatus, "near_expiry");
  } finally {
    Product.aggregate = originalAggregate;
    if (originalReadyState) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("stock valuation PDF contains a paginated report for long inventory lists", async () => {
  const products = Array.from({ length: 90 }, (_, index) => ({
    _id: `product-${index}`,
    name: `Product ${index}`,
    sku: `SKU-${index}`,
    categoryName: "Grocery",
    availableStockQuantity: 3,
    purchaseCostPerUnit: 10,
    totalStockValuation: 30,
    sellingPrice: 15,
    potentialSellingValue: 45,
    stockStatus: "in_stock",
    costSource: "batch_snapshots",
    unvaluedStockQuantity: 0
  }));
  products.push({
    name: "Legacy product",
    sku: "LEGACY-1",
    availableStockQuantity: 5,
    purchaseCostPerUnit: 8,
    totalStockValuation: 40,
    costSource: "product_cost",
    quantitySource: "product_total_stock",
    unvaluedStockQuantity: 0
  });
  const pdf = await generateStockValuationPdf({
    summary: {
      totalProducts: 91,
      totalStockQuantity: 275,
      totalStockValuation: 2740,
      nearExpiryStockValue: 80,
      expiredStockValue: 40,
      unvaluedStockQuantity: 2
    },
    products,
    batches: [{
      productName: "Product 1",
      sku: "SKU-1",
      batchNo: "MISSING-COST",
      remainingQuantity: 2,
      purchaseCostPerUnit: null,
      batchValue: null,
      status: "expired",
      costMissing: true
    }],
    pagination: { products: { total: 91 }, batches: { total: 1 } },
    filters: { stockStatus: "all", batchStatus: "all" },
    generatedAt: new Date("2026-04-01T12:00:00.000Z")
  });
  const pdfText = pdf.toString("latin1");
  assert.equal(pdfText.startsWith("%PDF"), true);
  assert.ok((pdfText.match(/\/Type \/Page\b/g) || []).length > 1);
});

test("stock valuation PDF keeps a small report to one page", async () => {
  const pdf = await generateStockValuationPdf({
    summary: {
      totalProducts: 1,
      activeProducts: 1,
      totalStockQuantity: 4,
      totalStockValuation: 80,
      nearExpiryStockValue: 0,
      expiredStockValue: 0,
      unvaluedStockQuantity: 0
    },
    products: [{
      name: "Rice",
      sku: "RICE-1",
      availableStockQuantity: 4,
      purchaseCostPerUnit: 20,
      totalStockValuation: 80,
      stockStatus: "in_stock",
      costSource: "batch_snapshots",
      unvaluedStockQuantity: 0
    }],
    batches: [{
      productName: "Rice",
      sku: "RICE-1",
      batchNo: "R-001",
      remainingQuantity: 4,
      purchaseCostPerUnit: 20,
      batchValue: 80,
      status: "active"
    }],
    filters: { stockStatus: "all", batchStatus: "all" },
    generatedAt: new Date("2026-04-01T12:00:00.000Z")
  });
  const pdfText = pdf.toString("latin1");
  assert.equal((pdfText.match(/\/Type \/Page\b/g) || []).length, 1);
});

test("stock valuation API is restricted to Admin and Store Manager", async () => {
  const cashierId = "507f1f77bcf86cd799439022";
  const managerId = "507f1f77bcf86cd799439023";
  const adminId = "507f1f77bcf86cd799439024";
  const cashierToken = jwt.sign({ sub: cashierId, role: ROLES.CASHIER }, env.jwtSecret, {
    expiresIn: "1h"
  });
  const managerToken = jwt.sign(
    { sub: managerId, role: ROLES.STORE_MANAGER },
    env.jwtSecret,
    { expiresIn: "1h" }
  );
  const adminToken = jwt.sign({ sub: adminId, role: ROLES.ADMIN }, env.jwtSecret, {
    expiresIn: "1h"
  });
  const originalFindById = User.findById;
  const originalAggregate = Product.aggregate;
  const originalReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  User.findById = async (id) => ({
    _id: id,
    role:
      id === cashierId
        ? ROLES.CASHIER
        : id === adminId
          ? ROLES.ADMIN
          : ROLES.STORE_MANAGER,
    isActive: true
  });
  Product.aggregate = () => ({ exec: async () => [{}] });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/inventory/valuation`;
  try {
    const cashierResponse = await fetch(baseUrl, {
      headers: { Authorization: `Bearer ${cashierToken}` }
    });
    assert.equal(cashierResponse.status, 403);

    const managerResponse = await fetch(baseUrl, {
      headers: { Authorization: `Bearer ${managerToken}` }
    });
    assert.equal(managerResponse.status, 200);

    const adminResponse = await fetch(baseUrl, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(adminResponse.status, 200);
  } finally {
    User.findById = originalFindById;
    Product.aggregate = originalAggregate;
    if (originalReadyState) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
    await new Promise((resolve) => server.close(resolve));
  }
});
