import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env.js";
import { ROLES } from "../src/constants/roles.js";
import { STOCK_MOVEMENT_TYPES } from "../src/constants/stockTypes.js";
import { User } from "../src/models/User.js";
import { InventoryBatch } from "../src/models/InventoryBatch.js";
import { Product } from "../src/models/Product.js";
import { StockMovement } from "../src/models/StockMovement.js";
import {
  classifyStockStatus,
  getExpiringBatches,
  getInventoryOverview
} from "../src/services/inventory.service.js";
import {
  expiringQuerySchema,
  inventoryQuerySchema,
  movementQuerySchema,
  stockAdjustmentSchema
} from "../src/validators/inventory.validator.js";
import app from "../src/app.js";

test("InventoryBatch and StockMovement models enforce constraints", async () => {
  const badBatch = new InventoryBatch({
    productId: new mongoose.Types.ObjectId(),
    batchNo: "B-100",
    quantity: -5
  });
  await assert.rejects(badBatch.validate(), (err) => Boolean(err.errors.quantity));

  const validBatch = new InventoryBatch({
    productId: new mongoose.Types.ObjectId(),
    batchNo: "b-100",
    quantity: 25,
    purchasePrice: 45
  });
  await validBatch.validate();
  assert.equal(validBatch.batchNo, "B-100");

  const badMovement = new StockMovement({
    productId: new mongoose.Types.ObjectId(),
    movementType: "invalid_type",
    quantity: 5,
    quantityDelta: 5,
    previousStock: 0,
    updatedStock: 5,
    createdBy: new mongoose.Types.ObjectId()
  });
  await assert.rejects(badMovement.validate(), (err) => Boolean(err.errors.movementType));

  const validMovement = new StockMovement({
    productId: new mongoose.Types.ObjectId(),
    movementType: STOCK_MOVEMENT_TYPES.STOCK_IN,
    quantity: 10,
    quantityDelta: 10,
    previousStock: 0,
    updatedStock: 10,
    reason: "Physical stock count",
    createdBy: new mongoose.Types.ObjectId()
  });
  await validMovement.validate();
});

test("classifyStockStatus distinguishes out_of_stock, low_stock, and in_stock", () => {
  assert.equal(classifyStockStatus(0, 10), "out_of_stock");
  assert.equal(classifyStockStatus(5, 10), "low_stock");
  assert.equal(classifyStockStatus(10, 10), "low_stock");
  assert.equal(classifyStockStatus(11, 10), "in_stock");
});

test("expiring batch queries validate and resolve an exact notification batch ID", async () => {
  const batchId = new mongoose.Types.ObjectId();
  const batch = {
    _id: batchId,
    batchNo: "EXPIRY-001",
    expiryDate: new Date("2020-01-01T00:00:00.000Z"),
    productId: { _id: new mongoose.Types.ObjectId(), name: "Rice" }
  };
  const originalFind = InventoryBatch.find;
  const originalReadyState = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  let filter;

  assert.equal(
    expiringQuerySchema.safeParse({ batchId: batchId.toString() }).success,
    true
  );
  assert.equal(
    expiringQuerySchema.safeParse({ nearExpiry: "true" }).success,
    true
  );
  assert.equal(
    expiringQuerySchema.safeParse({ nearExpiry: "false" }).data.nearExpiry,
    false
  );
  assert.equal(expiringQuerySchema.safeParse({ batchId: "invalid" }).success, false);

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  InventoryBatch.find = (query) => {
    filter = query;
    return {
      populate() {
        return this;
      },
      sort() {
        return this;
      },
      limit() {
        return this;
      },
      lean: async () => [batch]
    };
  };

  try {
    const result = await getExpiringBatches({ batchId: batchId.toString(), limit: 1 });
    assert.deepEqual(filter, { _id: batchId.toString() });
    assert.equal(result.length, 1);
    assert.equal(result[0]._id, batchId);
    assert.equal(result[0].isExpired, true);
  } finally {
    InventoryBatch.find = originalFind;
    if (originalReadyState) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("near-expiry batch queries include only active, stocked batches inside the expiry window", async () => {
  const originalFind = InventoryBatch.find;
  const originalReadyState = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const batch = {
    _id: new mongoose.Types.ObjectId(),
    expiryDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)
  };
  let filter;

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  InventoryBatch.find = (query) => {
    filter = query;
    return {
      populate() {
        return this;
      },
      sort() {
        return this;
      },
      limit() {
        return this;
      },
      lean: async () => [batch]
    };
  };

  try {
    const result = await getExpiringBatches({ nearExpiry: true });
    assert.equal(filter.quantity.$gt, 0);
    assert.equal(filter.status, "active");
    assert.ok(filter.expiryDate.$gt < filter.expiryDate.$lte);
    assert.equal(result[0].remainingDays, 5);
    assert.equal(result[0].isExpired, false);
  } finally {
    InventoryBatch.find = originalFind;
    if (originalReadyState) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("inventory overview counts active in-stock batches using the configured expiry window", async () => {
  const originalAggregate = Product.aggregate;
  const originalCountDocuments = InventoryBatch.countDocuments;
  const originalReadyState = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const originalExpiryAlertDays = env.expiryAlertDays;
  let filter;

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  env.expiryAlertDays = 7;
  Product.aggregate = async () => [];
  InventoryBatch.countDocuments = async (query) => {
    filter = query;
    return 2;
  };

  try {
    const overview = await getInventoryOverview();
    assert.equal(filter.quantity.$gt, 0);
    assert.equal(filter.status, "active");
    assert.equal(filter.expiryDate.$lte - filter.expiryDate.$gt, 7 * 24 * 60 * 60 * 1000);
    assert.equal(overview.expiringSoonCount, 2);
  } finally {
    Product.aggregate = originalAggregate;
    InventoryBatch.countDocuments = originalCountDocuments;
    env.expiryAlertDays = originalExpiryAlertDays;
    if (originalReadyState) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("Inventory validators reject invalid adjustment quantities, modes, and dates", () => {
  const zeroAdd = stockAdjustmentSchema.safeParse({
    productId: "507f1f77bcf86cd799439011",
    mode: "add",
    quantity: 0,
    reason: "Physical stock count"
  });
  assert.equal(zeroAdd.success, false);

  const badDateOrder = stockAdjustmentSchema.safeParse({
    productId: "507f1f77bcf86cd799439011",
    mode: "add",
    quantity: 10,
    reason: "Correction",
    manufacturingDate: "2026-12-10",
    expiryDate: "2026-12-01"
  });
  assert.equal(badDateOrder.success, false);

  const validSetZero = stockAdjustmentSchema.safeParse({
    productId: "507f1f77bcf86cd799439011",
    mode: "set",
    quantity: 0,
    reason: "Physical stock count"
  });
  assert.equal(validSetZero.success, true);

  const validQuery = inventoryQuerySchema.safeParse({
    stockStatus: "low_stock",
    page: "2"
  });
  assert.equal(validQuery.success, true);

  const validMoveQuery = movementQuerySchema.safeParse({
    movementType: STOCK_MOVEMENT_TYPES.DAMAGED
  });
  assert.equal(validMoveQuery.success, true);
});

test("Inventory HTTP endpoints enforce JWT auth, RBAC, and validation", async () => {
  env.jwtSecret = "test_only_jwt_secret_for_inventory_tests";

  const cashierToken = jwt.sign(
    { sub: "507f1f77bcf86cd799439022", role: ROLES.CASHIER },
    env.jwtSecret,
    { expiresIn: "1h" }
  );
  const managerToken = jwt.sign(
    { sub: "507f1f77bcf86cd799439023", role: ROLES.STORE_MANAGER },
    env.jwtSecret,
    { expiresIn: "1h" }
  );

  const originalFindById = User.findById;
  const originalReadyStateDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });

  User.findById = async (id) => {
    if (id === "507f1f77bcf86cd799439022") {
      return { _id: id, role: ROLES.CASHIER, isActive: true };
    }
    if (id === "507f1f77bcf86cd799439023") {
      return { _id: id, role: ROLES.STORE_MANAGER, isActive: true };
    }
    return null;
  };

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  try {
    // 1. Unauthenticated blocked (401)
    const unauthOverview = await fetch(`${baseUrl}/inventory/overview`);
    assert.equal(unauthOverview.status, 401);

    // 2. Cashier blocked from stock adjustment & full inventory management (403)
    const cashierAdjust = await fetch(`${baseUrl}/inventory/adjust`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cashierToken}`
      },
      body: JSON.stringify({
        productId: "507f1f77bcf86cd799439011",
        mode: "add",
        quantity: 10,
        reason: "Physical stock count"
      })
    });
    assert.equal(cashierAdjust.status, 403);

    const cashierList = await fetch(`${baseUrl}/inventory`, {
      headers: { Authorization: `Bearer ${cashierToken}` }
    });
    assert.equal(cashierList.status, 403);

    // 3. StoreManager receives 400 validation error for invalid adjustment payload
    const badAdjust = await fetch(`${baseUrl}/inventory/adjust`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${managerToken}`
      },
      body: JSON.stringify({
        productId: "invalid-id",
        mode: "subtract",
        quantity: -5,
        reason: "Invalid"
      })
    });
    assert.equal(badAdjust.status, 400);
  } finally {
    User.findById = originalFindById;
    if (originalReadyStateDescriptor) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
    await new Promise((resolve) => server.close(resolve));
  }
});
