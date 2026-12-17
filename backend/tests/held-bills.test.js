import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env.js";
import { BATCH_STATUS } from "../src/constants/orderStatus.js";
import { ROLES } from "../src/constants/roles.js";
import { Counter } from "../src/models/Counter.js";
import { HELD_BILL_STATUS, HeldBill } from "../src/models/HeldBill.js";
import { InventoryBatch } from "../src/models/InventoryBatch.js";
import { Product } from "../src/models/Product.js";
import { User } from "../src/models/User.js";
import {
  cancelHeldBill,
  createHeldBill,
  listHeldBills,
  resumeHeldBill
} from "../src/services/heldBill.service.js";
import app from "../src/app.js";

const makeProduct = ({
  _id = new mongoose.Types.ObjectId(),
  name = "Held Product",
  sku = "HOLD-001",
  totalStock = 5,
  sellingPrice = 100,
  gstRate = 18,
  isActive = true
} = {}) => ({
  _id,
  name,
  sku,
  barcode: "8901234567890",
  imageUrl: "",
  unit: "pcs",
  sellingPrice,
  gstRate,
  totalStock,
  isActive
});

const makeBatch = ({
  productId,
  batchNo = "B-01",
  quantity,
  expiryDate = null,
  status = BATCH_STATUS.ACTIVE
}) => ({
  _id: new mongoose.Types.ObjectId(),
  productId,
  batchNo,
  quantity,
  expiryDate,
  status
});

const wrapQuery = (result) => ({
  sort: () => wrapQuery(result),
  lean: async () => result
});

const withHeldBillStubs = async (
  { products: initialProducts = [], batches: initialBatches = [] },
  callback
) => {
  const originals = {
    productFind: Product.find,
    batchFind: InventoryBatch.find,
    heldBillFind: HeldBill.find,
    heldBillFindOne: HeldBill.findOne,
    heldBillFindOneAndUpdate: HeldBill.findOneAndUpdate,
    heldBillCreate: HeldBill.create,
    counterFindOneAndUpdate: Counter.findOneAndUpdate,
    readyState: Object.getOwnPropertyDescriptor(
      mongoose.connection,
      "readyState"
    )
  };

  const products = initialProducts.map((p) => ({ ...p }));
  const batches = initialBatches.map((b) => ({ ...b }));
  const heldBills = [];
  let sequence = 0;

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });

  Counter.findOneAndUpdate = async () => {
    sequence += 1;
    return { seq: sequence };
  };

  Product.find = (filter = {}) => {
    const ids = (filter._id?.$in || []).map((id) => id.toString());
    const matched = products
      .filter((p) => ids.includes(p._id.toString()))
      .map((p) => ({ ...p }));
    return wrapQuery(matched);
  };

  InventoryBatch.find = (filter = {}) => {
    const ids = (filter.productId?.$in || []).map((id) => id.toString());
    const minQty = filter.quantity?.$gt ?? -Infinity;
    const matched = batches
      .filter(
        (b) => ids.includes(b.productId.toString()) && b.quantity > minQty
      )
      .map((b) => ({ ...b }));
    return wrapQuery(matched);
  };

  HeldBill.create = async (doc) => {
    const created = {
      ...doc,
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date(Date.now() + heldBills.length * 1000),
      updatedAt: new Date(Date.now() + heldBills.length * 1000)
    };
    heldBills.push(created);
    return {
      ...created,
      toObject: () => ({ ...created })
    };
  };

  const matchesFilter = (bill, filter = {}) => {
    if (filter._id && bill._id.toString() !== filter._id.toString()) {
      return false;
    }
    if (filter.heldBy && bill.heldBy.toString() !== filter.heldBy.toString()) {
      return false;
    }
    if (filter.status && bill.status !== filter.status) {
      return false;
    }
    return true;
  };

  HeldBill.find = (filter = {}) => {
    const matched = heldBills
      .filter((bill) => matchesFilter(bill, filter))
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((bill) => ({ ...bill }));
    return wrapQuery(matched);
  };

  HeldBill.findOne = (filter = {}) => {
    const found = heldBills.find((bill) => matchesFilter(bill, filter)) || null;
    return wrapQuery(found ? { ...found } : null);
  };

  HeldBill.findOneAndUpdate = (filter = {}, update = {}) => {
    const index = heldBills.findIndex((bill) => matchesFilter(bill, filter));
    if (index === -1) {
      return wrapQuery(null);
    }
    heldBills[index] = {
      ...heldBills[index],
      ...(update.$set || {}),
      updatedAt: new Date()
    };
    return wrapQuery({ ...heldBills[index] });
  };

  try {
    await callback({ products, batches, heldBills });
  } finally {
    Product.find = originals.productFind;
    InventoryBatch.find = originals.batchFind;
    HeldBill.find = originals.heldBillFind;
    HeldBill.findOne = originals.heldBillFindOne;
    HeldBill.findOneAndUpdate = originals.heldBillFindOneAndUpdate;
    HeldBill.create = originals.heldBillCreate;
    Counter.findOneAndUpdate = originals.counterFindOneAndUpdate;
    if (originals.readyState) {
      Object.defineProperty(
        mongoose.connection,
        "readyState",
        originals.readyState
      );
    } else {
      delete mongoose.connection.readyState;
    }
  }
};

test("creates multiple held bills, preserves discount authorization, and isolates bills per cashier", async () => {
  const product = makeProduct({ sellingPrice: 100, gstRate: 18, totalStock: 10 });
  const batch = makeBatch({ productId: product._id, quantity: 10 });
  const cashierA = new mongoose.Types.ObjectId();
  const cashierB = new mongoose.Types.ObjectId();

  await withHeldBillStubs(
    { products: [product], batches: [batch] },
    async () => {
      await assert.rejects(
        createHeldBill({
          items: [{ productId: product._id.toString(), quantity: 1 }],
          discount: { type: "percentage", value: 10 },
          heldBy: cashierA,
          role: ROLES.CASHIER
        }),
        (err) => err.statusCode === 403
      );

      const first = await createHeldBill({
        items: [{ productId: product._id.toString(), quantity: 2 }],
        note: "Counter 1",
        heldBy: cashierA,
        role: ROLES.CASHIER
      });
      const second = await createHeldBill({
        items: [{ productId: product._id.toString(), quantity: 1 }],
        discount: { type: "percentage", value: 10 },
        heldBy: cashierA,
        role: ROLES.STORE_MANAGER
      });

      assert.match(first.holdNumber, /^HOLD-/);
      assert.equal(first.note, "Counter 1");
      assert.equal(second.discount.type, "percentage");
      assert.equal(second.discount.value, 10);

      const listA = await listHeldBills(cashierA);
      const listB = await listHeldBills(cashierB);
      assert.equal(listA.length, 2);
      assert.equal(listB.length, 0);

      // Cashier B cannot resume or cancel Cashier A's held bill
      await assert.rejects(
        resumeHeldBill({
          heldBillId: first._id.toString(),
          heldBy: cashierB,
          role: ROLES.CASHIER
        }),
        (err) => err.statusCode === 404
      );
      await assert.rejects(
        cancelHeldBill({
          heldBillId: first._id.toString(),
          heldBy: cashierB
        }),
        (err) => err.statusCode === 404
      );
      assert.equal((await listHeldBills(cashierA)).length, 2);
    }
  );
});

test("resume validates live stock, excludes inactive/deleted products, and prevents duplicate resume", async () => {
  const activeProduct = makeProduct({
    name: "Fresh Milk",
    sellingPrice: 50,
    gstRate: 5,
    totalStock: 2
  });
  const deactivatedProduct = makeProduct({
    name: "Old Bread",
    sku: "HOLD-002",
    sellingPrice: 40,
    gstRate: 5,
    totalStock: 5
  });
  const activeBatch = makeBatch({
    productId: activeProduct._id,
    quantity: 2
  });
  const deactivatedBatch = makeBatch({
    productId: deactivatedProduct._id,
    quantity: 5
  });
  const managerId = new mongoose.Types.ObjectId();

  await withHeldBillStubs(
    {
      products: [activeProduct, deactivatedProduct],
      batches: [activeBatch, deactivatedBatch]
    },
    async ({ products }) => {
      const held = await createHeldBill({
        items: [
          { productId: activeProduct._id.toString(), quantity: 4 },
          { productId: deactivatedProduct._id.toString(), quantity: 1 }
        ],
        discount: { type: "percentage", value: 10 },
        heldBy: managerId,
        role: ROLES.STORE_MANAGER
      });

      // Simulate product deactivation and price update while bill was on hold
      products[0].sellingPrice = 60;
      products[1].isActive = false;

      // Concurrent resume attempts: only one succeeds, second gets 409
      const settled = await Promise.allSettled([
        resumeHeldBill({
          heldBillId: held._id.toString(),
          heldBy: managerId,
          role: ROLES.STORE_MANAGER
        }),
        resumeHeldBill({
          heldBillId: held._id.toString(),
          heldBy: managerId,
          role: ROLES.STORE_MANAGER
        })
      ]);

      const fulfilled = settled.filter((r) => r.status === "fulfilled");
      const rejected = settled.filter((r) => r.status === "rejected");
      assert.equal(fulfilled.length, 1);
      assert.equal(rejected.length, 1);
      assert.equal(rejected[0].reason.statusCode, 409);

      const resumed = fulfilled[0].value;
      assert.equal(resumed.items.length, 1);
      assert.equal(resumed.items[0].name, "Fresh Milk");
      assert.equal(resumed.items[0].sellingPrice, 60);
      assert.equal(resumed.items[0].availableStock, 2);
      assert.equal(resumed.items[0].quantity, 4);
      assert.deepEqual(resumed.discount, { type: "percentage", value: 10 });
      assert.equal(resumed.removedItems.length, 1);
      assert.equal(resumed.removedItems[0].reason, "inactive");
      assert.equal(resumed.warnings.length, 1);
      assert.match(resumed.warnings[0], /Only 2 pcs available/);

      assert.equal((await listHeldBills(managerId)).length, 0);
    }
  );
});

test("keeps held bill intact when all products are inactive and allows cancelling it", async () => {
  const product = makeProduct({ isActive: true, totalStock: 5 });
  const batch = makeBatch({ productId: product._id, quantity: 5 });
  const cashierId = new mongoose.Types.ObjectId();

  await withHeldBillStubs(
    { products: [product], batches: [batch] },
    async ({ products, heldBills }) => {
      const held = await createHeldBill({
        items: [{ productId: product._id.toString(), quantity: 1 }],
        heldBy: cashierId,
        role: ROLES.CASHIER
      });

      products[0].isActive = false;

      await assert.rejects(
        resumeHeldBill({
          heldBillId: held._id.toString(),
          heldBy: cashierId,
          role: ROLES.CASHIER
        }),
        (err) => err.statusCode === 409
      );
      assert.equal(heldBills[0].status, HELD_BILL_STATUS.HELD);

      const cancelled = await cancelHeldBill({
        heldBillId: held._id.toString(),
        heldBy: cashierId
      });
      assert.equal(cancelled.status, HELD_BILL_STATUS.CANCELLED);
      assert.equal((await listHeldBills(cashierId)).length, 0);

      await assert.rejects(
        cancelHeldBill({
          heldBillId: held._id.toString(),
          heldBy: cashierId
        }),
        (err) => err.statusCode === 409
      );
    }
  );
});

test("held bills route enforces authentication and POS role authorization", async () => {
  env.jwtSecret = "test_only_jwt_secret_for_held_bills";
  const nonPosToken = jwt.sign(
    { sub: "507f1f77bcf86cd799439099" },
    env.jwtSecret,
    { expiresIn: "1h" }
  );
  const originalFindById = User.findById;
  const readyStateDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  User.findById = async () => ({
    _id: new mongoose.Types.ObjectId(),
    role: "Auditor",
    isActive: true
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/held-bills`;

  try {
    assert.equal((await fetch(baseUrl)).status, 401);
    assert.equal(
      (
        await fetch(baseUrl, {
          headers: { Authorization: `Bearer ${nonPosToken}` }
        })
      ).status,
      403
    );
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
    User.findById = originalFindById;
    if (readyStateDescriptor) {
      Object.defineProperty(
        mongoose.connection,
        "readyState",
        readyStateDescriptor
      );
    } else {
      delete mongoose.connection.readyState;
    }
  }
});
