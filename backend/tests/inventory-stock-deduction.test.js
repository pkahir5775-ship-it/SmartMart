import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { Product } from "../src/models/Product.js";
import { InventoryBatch } from "../src/models/InventoryBatch.js";
import { StockMovement } from "../src/models/StockMovement.js";
import { User } from "../src/models/User.js";
import { BATCH_STATUS } from "../src/constants/orderStatus.js";
import {
  adjustStock,
  deductStockFEFO,
  getSellableStockByProductIds
} from "../src/services/inventory.service.js";

const createBatch = ({
  productId,
  batchNo,
  quantity,
  expiryDate = null,
  status = BATCH_STATUS.ACTIVE,
  createdAt = new Date("2026-01-01T00:00:00.000Z")
}) => ({
  _id: new mongoose.Types.ObjectId(),
  productId,
  batchNo,
  quantity,
  expiryDate,
  createdAt,
  status
});

test("sellable stock aggregation uses only active, unexpired batches", async () => {
  const originalAggregate = InventoryBatch.aggregate;
  const readyStateDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const productId = new mongoose.Types.ObjectId();
  let pipeline;

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  InventoryBatch.aggregate = async (value) => {
    pipeline = value;
    return [{ _id: productId, quantity: 4 }];
  };

  try {
    const stock = await getSellableStockByProductIds([productId]);
    assert.equal(stock.get(productId.toString()), 4);
    assert.deepEqual(pipeline[0].$match.productId.$in, [productId]);
    assert.equal(pipeline[0].$match.status, BATCH_STATUS.ACTIVE);
    assert.ok(pipeline[0].$match.$or[1].expiryDate.$gt instanceof Date);
    assert.equal(pipeline[1].$group.quantity.$sum, "$quantity");
  } finally {
    InventoryBatch.aggregate = originalAggregate;
    if (readyStateDescriptor) {
      Object.defineProperty(mongoose.connection, "readyState", readyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

const withBatchStubs = async (
  sourceBatches,
  callback,
  { failDecrementForBatchId = null } = {}
) => {
  const originalFind = InventoryBatch.find;
  const originalFindOneAndUpdate = InventoryBatch.findOneAndUpdate;
  const batches = sourceBatches.map((batch) => ({ ...batch }));
  const updateCalls = [];
  let shouldFailDecrement = Boolean(failDecrementForBatchId);

  InventoryBatch.find = (filter, _projection, options) => ({
    lean: async () => {
      return batches
        .filter(
          (batch) =>
            batch.productId.toString() === filter.productId.toString() &&
            batch.quantity > 0 &&
            (!filter.status || batch.status === filter.status) &&
            (!filter.$or ||
              batch.expiryDate == null ||
              new Date(batch.expiryDate) > filter.$or[1].expiryDate.$gt) &&
            (!filter.batchNo || batch.batchNo === filter.batchNo)
        )
        .map((batch) => ({ ...batch }));
    }
  });

  InventoryBatch.findOneAndUpdate = async (filter, update, options = {}) => {
    updateCalls.push({ filter, update, options });

    if (
      shouldFailDecrement &&
      filter._id.toString() === failDecrementForBatchId.toString() &&
      update.$inc?.quantity < 0
    ) {
      shouldFailDecrement = false;
      return null;
    }

    const batch = batches.find((item) => item._id.toString() === filter._id.toString());
    if (!batch) return null;
    if (
      filter.quantity?.$gte !== undefined &&
      batch.quantity < filter.quantity.$gte
    ) {
      return null;
    }
    if (filter.quantity === 0 && batch.quantity !== 0) return null;

    if (update.$inc?.quantity !== undefined) {
      batch.quantity += update.$inc.quantity;
    }
    if (update.$set) {
      Object.assign(batch, update.$set);
    }
    return { ...batch };
  };

  try {
    await callback({ batches, updateCalls });
  } finally {
    InventoryBatch.find = originalFind;
    InventoryBatch.findOneAndUpdate = originalFindOneAndUpdate;
  }
};

const withAdjustmentStubs = async (
  { productStock, batches, transactionSupported = true, failMovement = false },
  callback
) => {
  const originalFind = InventoryBatch.find;
  const originalBatchUpdate = InventoryBatch.findOneAndUpdate;
  const originalProductFindById = Product.findById;
  const originalProductUpdate = Product.findOneAndUpdate;
  const originalMovementCreate = StockMovement.create;
  const originalUserFind = User.find;
  const originalStartSession = mongoose.startSession;
  const readyStateDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const productId = new mongoose.Types.ObjectId();
  const product = {
    _id: productId,
    totalStock: productStock,
    minStockLevel: 2,
    unit: "pcs",
    costPrice: 3
  };
  const batchState = batches.map((batch) => ({ ...batch, productId }));
  const movements = [];
  const session = {
    id: "test-session",
    withTransaction: null,
    endSession: async () => {}
  };
  session.withTransaction = async (work) => {
    if (!transactionSupported) {
      const error = new Error(
        "Transaction numbers are only allowed on a replica set"
      );
      error.code = 20;
      throw error;
    }
    return work(session);
  };
  const productFindSessions = [];
  const productUpdateSessions = [];
  const batchOperationSessions = [];
  const movementSessions = [];

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  User.find = () => ({
    select() {
      return this;
    },
    session() {
      return this;
    },
    lean: async () => []
  });

  InventoryBatch.find = (filter, _projection, options) => ({
    lean: async () => {
      batchOperationSessions.push(options?.session || null);
      return batchState
        .filter(
          (batch) =>
            batch.productId.toString() === filter.productId.toString() &&
            batch.quantity > 0 &&
            (!filter.status || batch.status === filter.status) &&
            (!filter.$or ||
              batch.expiryDate == null ||
              new Date(batch.expiryDate) > filter.$or[1].expiryDate.$gt) &&
            (!filter.batchNo || batch.batchNo === filter.batchNo)
        )
        .map((batch) => ({ ...batch }));
    }
  });

  InventoryBatch.findOneAndUpdate = async (filter, update, options = {}) => {
    batchOperationSessions.push(options.session || null);
    const batch = batchState.find((item) => item._id.toString() === filter._id.toString());
    if (!batch) return null;
    if (
      filter.quantity?.$gte !== undefined &&
      batch.quantity < filter.quantity.$gte
    ) {
      return null;
    }
    if (filter.quantity === 0 && batch.quantity !== 0) return null;
    if (update.$inc?.quantity !== undefined) {
      batch.quantity += update.$inc.quantity;
    }
    if (update.$set) Object.assign(batch, update.$set);
    return { ...batch };
  };

  Product.findById = async (_id, _projection, options) => {
    productFindSessions.push(options?.session || null);
    return { ...product };
  };
  Product.findOneAndUpdate = (filter, update, options = {}) => {
    productUpdateSessions.push(options.session || null);

    if (
      filter.totalStock?.$gte !== undefined &&
      product.totalStock < filter.totalStock.$gte
    ) {
      return { populate: async () => null };
    }

    product.totalStock += update.$inc.totalStock;
    const updatedProduct = {
      ...product,
      toObject: () => ({ ...product })
    };
    return { populate: async () => updatedProduct };
  };

  StockMovement.create = async (entries, options) => {
    movementSessions.push(options?.session || null);
    if (failMovement) throw new Error("Movement write failed");
    movements.push(...entries.map((entry) => ({ ...entry })));
    return entries;
  };

  mongoose.startSession = async () => session;

  try {
    await callback({
      product,
      batchState,
      movements,
      productFindSessions,
      productUpdateSessions,
      batchOperationSessions,
      movementSessions,
      session,
      productId
    });
  } finally {
    InventoryBatch.find = originalFind;
    InventoryBatch.findOneAndUpdate = originalBatchUpdate;
    Product.findById = originalProductFindById;
    Product.findOneAndUpdate = originalProductUpdate;
    StockMovement.create = originalMovementCreate;
    User.find = originalUserFind;
    mongoose.startSession = originalStartSession;
    if (readyStateDescriptor) {
      Object.defineProperty(mongoose.connection, "readyState", readyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  }
};

test("deductStockFEFO consumes multiple batches in expiry order", async () => {
  const productId = new mongoose.Types.ObjectId();
  const lateBatch = createBatch({
    productId,
    batchNo: "LATE",
    quantity: 3,
    expiryDate: new Date("2027-02-01T00:00:00.000Z")
  });
  const earlyBatch = createBatch({
    productId,
    batchNo: "EARLY",
    quantity: 2,
    expiryDate: new Date("2027-01-01T00:00:00.000Z")
  });
  const undatedBatch = createBatch({
    productId,
    batchNo: "GENERAL",
    quantity: 4
  });

  await withBatchStubs([lateBatch, undatedBatch, earlyBatch], async ({
    batches,
    updateCalls
  }) => {
    const deductions = await deductStockFEFO({ productId, quantity: 4 });

    assert.deepEqual(
      deductions.map(({ batchNo, quantity }) => ({ batchNo, quantity })),
      [
        { batchNo: "EARLY", quantity: 2 },
        { batchNo: "LATE", quantity: 2 }
      ]
    );
    assert.deepEqual(
      updateCalls
        .filter((call) => call.update.$inc?.quantity < 0)
        .map((call) => call.filter._id.toString()),
      [earlyBatch._id.toString(), lateBatch._id.toString()]
    );
    assert.equal(batches.find((batch) => batch.batchNo === "EARLY").quantity, 0);
    assert.equal(batches.find((batch) => batch.batchNo === "EARLY").status, BATCH_STATUS.DEPLETED);
    assert.equal(batches.find((batch) => batch.batchNo === "LATE").quantity, 1);
    assert.equal(batches.find((batch) => batch.batchNo === "GENERAL").quantity, 4);
  });
});

test("deductStockFEFO honors a preferred batch", async () => {
  const productId = new mongoose.Types.ObjectId();
  const earlyBatch = createBatch({
    productId,
    batchNo: "EARLY",
    quantity: 5,
    expiryDate: new Date("2027-01-01T00:00:00.000Z")
  });
  const preferredBatch = createBatch({
    productId,
    batchNo: "PREFERRED",
    quantity: 3,
    expiryDate: new Date("2027-02-01T00:00:00.000Z")
  });

  await withBatchStubs([earlyBatch, preferredBatch], async ({ batches }) => {
    const deductions = await deductStockFEFO({
      productId,
      quantity: 2,
      preferredBatchNo: " preferred "
    });

    assert.equal(deductions.length, 1);
    assert.equal(deductions[0].batchNo, "PREFERRED");
    assert.equal(batches.find((batch) => batch.batchNo === "EARLY").quantity, 5);
    assert.equal(batches.find((batch) => batch.batchNo === "PREFERRED").quantity, 1);

    await assert.rejects(
      deductStockFEFO({
        productId,
        quantity: 2,
        preferredBatchNo: "PREFERRED"
      }),
      (error) => error.statusCode === 400 && /Insufficient stock in batch/.test(error.message)
    );
    assert.equal(batches.find((batch) => batch.batchNo === "EARLY").quantity, 5);
    assert.equal(batches.find((batch) => batch.batchNo === "PREFERRED").quantity, 1);
  });
});

test("deductStockFEFO excludes expired and inactive batches", async () => {
  const productId = new mongoose.Types.ObjectId();
  const expiredByDate = createBatch({
    productId,
    batchNo: "PAST-DATE",
    quantity: 3,
    expiryDate: new Date("2020-01-01T00:00:00.000Z")
  });
  const expiredByStatus = createBatch({
    productId,
    batchNo: "EXPIRED-STATUS",
    quantity: 2,
    expiryDate: new Date("2027-01-01T00:00:00.000Z"),
    status: BATCH_STATUS.EXPIRED
  });
  const sellable = createBatch({
    productId,
    batchNo: "SELLABLE",
    quantity: 1,
    expiryDate: new Date("2027-01-01T00:00:00.000Z")
  });

  await withBatchStubs(
    [expiredByDate, expiredByStatus, sellable],
    async ({ batches }) => {
      const deductions = await deductStockFEFO({ productId, quantity: 1 });
      assert.deepEqual(
        deductions.map(({ batchNo }) => batchNo),
        ["SELLABLE"]
      );
      assert.equal(batches.find((batch) => batch.batchNo === "PAST-DATE").quantity, 3);
      assert.equal(batches.find((batch) => batch.batchNo === "EXPIRED-STATUS").quantity, 2);
      assert.equal(batches.find((batch) => batch.batchNo === "SELLABLE").quantity, 0);
    }
  );
});

test("insufficient batch stock fails before changing any batch", async () => {
  const productId = new mongoose.Types.ObjectId();
  const batches = [
    createBatch({ productId, batchNo: "A", quantity: 2 }),
    createBatch({ productId, batchNo: "B", quantity: 1 })
  ];

  await withBatchStubs(batches, async ({ batches: current, updateCalls }) => {
    await assert.rejects(
      deductStockFEFO({ productId, quantity: 4 }),
      (error) => error.statusCode === 400 && /Insufficient batch stock/.test(error.message)
    );
    assert.equal(updateCalls.length, 0);
    assert.deepEqual(
      current.map((batch) => batch.quantity),
      [2, 1]
    );
  });
});

test("invalid deduction quantities and product IDs are rejected", async () => {
  const productId = new mongoose.Types.ObjectId();

  for (const quantity of [0, -1, 1.5, NaN, Infinity, "2", null]) {
    await assert.rejects(
      deductStockFEFO({ productId, quantity }),
      (error) => error.statusCode === 400
    );
  }

  await assert.rejects(
    deductStockFEFO({ productId: "not-an-object-id", quantity: 1 }),
    (error) => error.statusCode === 400
  );
});

test("a concurrent batch update failure rolls back earlier FEFO deductions", async () => {
  const productId = new mongoose.Types.ObjectId();
  const firstBatch = createBatch({
    productId,
    batchNo: "FIRST",
    quantity: 2,
    expiryDate: new Date("2027-01-01T00:00:00.000Z")
  });
  const secondBatch = createBatch({
    productId,
    batchNo: "SECOND",
    quantity: 4,
    expiryDate: new Date("2027-02-01T00:00:00.000Z")
  });

  await withBatchStubs(
    [firstBatch, secondBatch],
    async ({ batches }) => {
      await assert.rejects(
        deductStockFEFO({ productId, quantity: 4 }),
        (error) => error.statusCode === 409
      );
      assert.equal(batches.find((batch) => batch.batchNo === "FIRST").quantity, 2);
      assert.equal(batches.find((batch) => batch.batchNo === "SECOND").quantity, 4);
      assert.equal(batches.find((batch) => batch.batchNo === "FIRST").status, BATCH_STATUS.ACTIVE);
    },
    { failDecrementForBatchId: secondBatch._id }
  );
});

test("stock adjustment keeps product, batch, and movement quantities aligned", async () => {
  const earlyBatch = createBatch({
    batchNo: "EARLY",
    quantity: 2,
    expiryDate: new Date("2027-01-01T00:00:00.000Z")
  });
  const laterBatch = createBatch({
    batchNo: "LATER",
    quantity: 4,
    expiryDate: new Date("2027-02-01T00:00:00.000Z")
  });

  await withAdjustmentStubs(
    { productStock: 6, batches: [laterBatch, earlyBatch] },
    async ({
      product,
      batchState,
      movements,
      productFindSessions,
      productUpdateSessions,
      batchOperationSessions,
      movementSessions,
      session,
      productId
    }) => {
      await adjustStock({
        productId,
        mode: "subtract",
        quantity: 4,
        reason: "Physical stock count",
        userId: new mongoose.Types.ObjectId()
      });

      assert.equal(product.totalStock, 2);
      assert.equal(
        batchState.reduce((total, batch) => total + batch.quantity, 0),
        2
      );
      assert.deepEqual(
        movements.map(({ quantity, quantityDelta, previousStock, updatedStock }) => ({
          quantity,
          quantityDelta,
          previousStock,
          updatedStock
        })),
        [{ quantity: 4, quantityDelta: -4, previousStock: 6, updatedStock: 2 }]
      );
      assert.equal(movements[0].batchId, null);
      assert.deepEqual(productFindSessions, [session]);
      assert.ok(productUpdateSessions.every((usedSession) => usedSession === session));
      assert.ok(batchOperationSessions.every((usedSession) => usedSession === session));
      assert.deepEqual(movementSessions, [session]);
    }
  );
});

test("insufficient batch stock leaves product stock and movements unchanged", async () => {
  const batch = createBatch({ batchNo: "ONLY", quantity: 2 });

  await withAdjustmentStubs(
    { productStock: 5, batches: [batch] },
    async ({ product, batchState, movements, productId }) => {
      await assert.rejects(
        adjustStock({
          productId,
          mode: "subtract",
          quantity: 3,
          reason: "Physical stock count",
          userId: new mongoose.Types.ObjectId()
        }),
        (error) => error.statusCode === 400
      );
      assert.equal(product.totalStock, 5);
      assert.equal(batchState[0].quantity, 2);
      assert.equal(movements.length, 0);
    }
  );
});

test("stock adjustment rejects invalid quantities without writing stock or movement data", async () => {
  const batch = createBatch({ batchNo: "ONLY", quantity: 5 });

  await withAdjustmentStubs(
    { productStock: 5, batches: [batch] },
    async ({ product, batchState, movements, productId }) => {
      for (const quantity of [0, -1, 1.5, NaN, Infinity, "2", null]) {
        await assert.rejects(
          adjustStock({
            productId,
            mode: "subtract",
            quantity,
            reason: "Physical stock count",
            userId: new mongoose.Types.ObjectId()
          }),
          (error) => error.statusCode === 400
        );
      }

      assert.equal(product.totalStock, 5);
      assert.equal(batchState[0].quantity, 5);
      assert.equal(movements.length, 0);
    }
  );
});

test("sessionless movement failure compensates the product and batch deductions", async () => {
  const firstBatch = createBatch({
    batchNo: "FIRST",
    quantity: 2,
    expiryDate: new Date("2027-01-01T00:00:00.000Z")
  });
  const secondBatch = createBatch({
    batchNo: "SECOND",
    quantity: 4,
    expiryDate: new Date("2027-02-01T00:00:00.000Z")
  });

  await withAdjustmentStubs(
    {
      productStock: 6,
      batches: [firstBatch, secondBatch],
      transactionSupported: false,
      failMovement: true
    },
    async ({ product, batchState, productId }) => {
      await assert.rejects(
        adjustStock({
          productId,
          mode: "subtract",
          quantity: 4,
          reason: "Physical stock count",
          userId: new mongoose.Types.ObjectId()
        }),
        /Movement write failed/
      );
      assert.equal(product.totalStock, 6);
      assert.equal(
        batchState.reduce((total, batch) => total + batch.quantity, 0),
        6
      );
    }
  );
});
