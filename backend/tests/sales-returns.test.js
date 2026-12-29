import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { TAX_TYPES, SALE_STATUS } from "../src/constants/sales.js";
import { ROLES } from "../src/constants/roles.js";
import { InventoryBatch } from "../src/models/InventoryBatch.js";
import { Product } from "../src/models/Product.js";
import { Sale } from "../src/models/Sale.js";
import { SalesReturn } from "../src/models/SalesReturn.js";
import { Customer } from "../src/models/Customer.js";
import { LoyaltyTransaction } from "../src/models/LoyaltyTransaction.js";
import { StockMovement } from "../src/models/StockMovement.js";
import { Counter } from "../src/models/Counter.js";
import { requirePosAccess } from "../src/middleware/role.middleware.js";
import {
  calculateReturnLineAmounts,
  createSalesReturn
} from "../src/services/salesReturn.service.js";
import {
  createSalesReturnSchema,
  salesReturnsQuerySchema
} from "../src/validators/salesReturn.validator.js";

const userId = new mongoose.Types.ObjectId();
const saleId = new mongoose.Types.ObjectId();
const productId = new mongoose.Types.ObjectId();
const saleLine = {
  productId,
  productName: "Historical Coffee",
  sku: "COFFEE-01",
  unit: "pack",
  quantity: 3,
  returnedQuantity: 0,
  unitSellingPrice: 33.333,
  lineSubtotal: 100,
  lineDiscount: 10,
  taxableAmount: 90,
  taxRate: 18,
  taxBreakdown: {
    taxType: TAX_TYPES.UNCONFIGURED,
    cgstAmount: null,
    sgstAmount: null,
    igstAmount: null,
    totalTax: 16.2
  },
  lineTotal: 106.2
};

const makeSale = () => ({
  _id: saleId,
  saleNumber: "SALE-20261210-0001",
  status: SALE_STATUS.COMPLETED,
  items: [{ ...saleLine }]
});

const withReturnServiceStubs = async (
  {
    transactionSupported = true,
    movementError = null,
    saleOverrides = {},
    initialCustomer = null
  } = {},
  callback
) => {
  const originals = {
    saleFindById: Sale.findById,
    saleUpdateOne: Sale.updateOne,
    returnFindOne: SalesReturn.findOne,
    returnCreate: SalesReturn.create,
    productFind: Product.find,
    productFindOneAndUpdate: Product.findOneAndUpdate,
    inventoryBatchFind: InventoryBatch.find,
    inventoryBatchFindOne: InventoryBatch.findOne,
    inventoryBatchFindByIdAndUpdate: InventoryBatch.findByIdAndUpdate,
    inventoryBatchFindOneAndUpdate: InventoryBatch.findOneAndUpdate,
    inventoryBatchCreate: InventoryBatch.create,
    stockMovementFind: StockMovement.find,
    movementCreate: StockMovement.create,
    customerFindOneAndUpdate: Customer.findOneAndUpdate,
    loyaltyTransactionCreate: LoyaltyTransaction.create,
    counterFindOneAndUpdate: Counter.findOneAndUpdate,
    startSession: mongoose.startSession,
    readyState: Object.getOwnPropertyDescriptor(mongoose.connection, "readyState")
  };
  const sale = { ...makeSale(), ...saleOverrides };
  const customers = initialCustomer ? [{ ...initialCustomer }] : [];
  const loyaltyTransactions = [];
  const returns = [];
  const products = [{ _id: productId, name: "Historical Coffee", totalStock: 7 }];
  const batches = [
    {
      _id: new mongoose.Types.ObjectId(),
      productId,
      batchNo: "BATCH-ORIGINAL",
      quantity: 7,
      purchasePrice: 12.5,
      expiryDate: new Date("2030-05-01T00:00:00.000Z"),
      status: "active"
    }
  ];
  const saleMovements = [
    {
      _id: new mongoose.Types.ObjectId(),
      productId,
      batchId: batches[0]._id,
      batchNo: batches[0].batchNo,
      quantity: saleLine.quantity,
      movementType: "sale",
      referenceType: "Sale",
      referenceId: sale.saleNumber
    }
  ];
  const movements = [];
  const saleUpdateFilters = [];
  let sequence = 0;
  const session = {
    withTransaction: async (work) => {
      if (!transactionSupported) {
        const error = new Error(
          "Transaction numbers are only allowed on a replica set"
        );
        error.code = 20;
        throw error;
      }
      return work(session);
    },
    endSession: async () => {}
  };
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  mongoose.startSession = async () => session;
  Sale.findById = (id) => ({
    session: () => (id.toString() === saleId.toString() ? sale : null)
  });
  Sale.updateOne = async (filter, update) => {
    saleUpdateFilters.push(filter);
    const path = Object.keys(update.$inc)[0];
    if (path.startsWith("loyalty")) {
      for (const [field, value] of Object.entries(update.$inc)) {
        sale[field] = (Number(sale[field]) || 0) + value;
      }
      return { modifiedCount: 1 };
    }
    const index = Number(path.split(".")[1]);
    const item = sale.items[index];
    const currentReturnedQuantity = Number(item.returnedQuantity) || 0;
    const returnedQuantityFilter = filter[path];
    const returnCountMatches =
      returnedQuantityFilter && typeof returnedQuantityFilter === "object"
        ? returnedQuantityFilter.$in.some((value) =>
            value == null
              ? item.returnedQuantity == null || currentReturnedQuantity === 0
              : currentReturnedQuantity === value
          )
        : currentReturnedQuantity === returnedQuantityFilter;
    const quantityFilter = filter[`items.${index}.quantity`];
    if (
      sale.status !== SALE_STATUS.COMPLETED ||
      !item ||
      currentReturnedQuantity + update.$inc[path] > item.quantity ||
      !returnCountMatches ||
      item.quantity < quantityFilter.$gte
    ) {
      return { modifiedCount: 0 };
    }
    item.returnedQuantity = currentReturnedQuantity + update.$inc[path];
    return { modifiedCount: 1 };
  };
  SalesReturn.findOne = (filter) => {
    const found = returns.find(
      (entry) =>
        entry.createdBy.toString() === filter.createdBy.toString() &&
        entry.idempotencyKey === filter.idempotencyKey
    );
    return {
      session() {
        return this;
      },
      select() {
        return this;
      },
      lean: async () => found || null
    };
  };
  SalesReturn.create = async (entries) => {
    const created = entries.map((entry) => ({
      ...entry,
      toObject() {
        const { toObject, ...plain } = this;
        return plain;
      }
    }));
    returns.push(...created);
    return created;
  };
  Customer.findOneAndUpdate = async (filter, update, options = {}) => {
    const customer = customers.find(
      (entry) => entry._id.toString() === filter._id.toString()
    );
    if (!customer) return null;
    for (const [field, value] of Object.entries(update.$inc)) {
      customer[field] = (Number(customer[field]) || 0) + value;
    }
    return { ...customer };
  };
  LoyaltyTransaction.create = async (entries, options) => {
    const created = entries.map((entry) => ({
      ...entry,
      _id: new mongoose.Types.ObjectId()
    }));
    loyaltyTransactions.push(...created);
    return created;
  };
  Product.find = () => ({
    lean: async () => products
  });
  Product.findOneAndUpdate = async (filter, update) => {
    const product = products.find(
      (entry) =>
        entry._id.toString() === filter._id.toString() &&
        entry.totalStock === filter.totalStock
    );
    if (!product) return null;
    product.totalStock += update.$inc.totalStock;
    return { ...product };
  };
  InventoryBatch.find = () => ({
    lean: async () => batches
  });
  InventoryBatch.findOne = async (filter) =>
    batches.find(
      (batch) =>
        batch.productId.toString() === filter.productId.toString() &&
        batch.batchNo === filter.batchNo
    ) || null;
  InventoryBatch.findByIdAndUpdate = async (_id, update) => {
    const batch = batches.find((entry) => entry._id.toString() === _id.toString());
    if (!batch) return null;
    batch.quantity += update.$inc.quantity;
    batch.status = update.$set.status;
    return { ...batch };
  };
  InventoryBatch.findOneAndUpdate = async (filter, update) => {
    const batch = batches.find(
      (entry) =>
        entry._id.toString() === filter._id.toString() &&
        entry.productId.toString() === filter.productId.toString() &&
        entry.status !== "expired" &&
        (!entry.expiryDate || entry.expiryDate > new Date())
    );
    if (!batch) return null;
    batch.quantity += update.$inc.quantity;
    batch.status = update.$set.status;
    return { ...batch };
  };
  InventoryBatch.create = async (entries) => {
    const created = entries.map((entry) => ({
      ...entry,
      _id: new mongoose.Types.ObjectId()
    }));
    batches.push(...created);
    return created;
  };
  StockMovement.find = () => ({
    lean: async () => saleMovements
  });
  StockMovement.create = async (entries) => {
    if (movementError) throw movementError;
    movements.push(...entries);
    return entries;
  };
  Counter.findOneAndUpdate = async () => ({ seq: ++sequence });

  try {
    await callback({
      sale,
      returns,
      customers,
      loyaltyTransactions,
      products,
      batches,
      saleMovements,
      movements,
      saleUpdateFilters,
      session
    });
  } finally {
    Sale.findById = originals.saleFindById;
    Sale.updateOne = originals.saleUpdateOne;
    SalesReturn.findOne = originals.returnFindOne;
    SalesReturn.create = originals.returnCreate;
    Product.find = originals.productFind;
    Product.findOneAndUpdate = originals.productFindOneAndUpdate;
    InventoryBatch.find = originals.inventoryBatchFind;
    InventoryBatch.findOne = originals.inventoryBatchFindOne;
    InventoryBatch.findByIdAndUpdate = originals.inventoryBatchFindByIdAndUpdate;
    InventoryBatch.findOneAndUpdate = originals.inventoryBatchFindOneAndUpdate;
    InventoryBatch.create = originals.inventoryBatchCreate;
    StockMovement.find = originals.stockMovementFind;
    StockMovement.create = originals.movementCreate;
    Customer.findOneAndUpdate = originals.customerFindOneAndUpdate;
    LoyaltyTransaction.create = originals.loyaltyTransactionCreate;
    Counter.findOneAndUpdate = originals.counterFindOneAndUpdate;
    mongoose.startSession = originals.startSession;
    if (originals.readyState) {
      Object.defineProperty(mongoose.connection, "readyState", originals.readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
};

test("return amounts use saved sale snapshots and cumulative cent allocation", () => {
  const first = calculateReturnLineAmounts(saleLine, 0, 1);
  const second = calculateReturnLineAmounts(
    { ...saleLine, returnedQuantity: 1 },
    1,
    1
  );
  const final = calculateReturnLineAmounts(
    { ...saleLine, returnedQuantity: 2 },
    2,
    1
  );
  assert.equal(first.unitSellingPrice, 33.333);
  assert.equal(first.discountAmount + second.discountAmount + final.discountAmount, 10);
  assert.equal(
    Math.round(
      (first.taxBreakdown.totalTax +
        second.taxBreakdown.totalTax +
        final.taxBreakdown.totalTax) *
        100
    ) / 100,
    16.2
  );
  assert.equal(
    Math.round(
      (first.refundAmount + second.refundAmount + final.refundAmount) * 100
    ) / 100,
    106.2
  );
  assert.throws(
    () => calculateReturnLineAmounts(saleLine, 2, 2),
    (error) => error.statusCode === 400
  );
});

test("return API validators accept optional reasons and reject invalid quantities and batch IDs", () => {
  const id = new mongoose.Types.ObjectId().toString();
  const base = {
    saleId: id,
    items: [{ saleItemIndex: 0, quantity: 1 }],
    reason: "Damaged package"
  };
  assert.equal(createSalesReturnSchema.safeParse(base).success, true);
  assert.equal(
    createSalesReturnSchema.safeParse({ ...base, reason: undefined }).success,
    true
  );
  assert.equal(
    createSalesReturnSchema.safeParse({ ...base, reason: "" }).success,
    true
  );
  assert.equal(
    createSalesReturnSchema.safeParse({ ...base, reason: "Customer changed mind" }).success,
    true
  );
  assert.equal(
    createSalesReturnSchema.safeParse({
      ...base,
      items: [...base.items, { saleItemIndex: 0, quantity: 1 }]
    }).success,
    false
  );
  assert.equal(
    createSalesReturnSchema.safeParse({
      ...base,
      items: [{ saleItemIndex: 0, quantity: 0 }]
    }).success,
    false
  );
  for (const quantity of [-1, 1.5]) {
    assert.equal(
      createSalesReturnSchema.safeParse({
        ...base,
        items: [{ saleItemIndex: 0, quantity }]
      }).success,
      false,
      `quantity ${quantity} should be rejected`
    );
  }
  assert.equal(
    createSalesReturnSchema.safeParse({
      ...base,
      items: [{ saleItemIndex: 0, quantity: 1, batchId: "invalid" }]
    }).success,
    false
  );
});

test("return submission accepts both omitted and provided reasons", async () => {
  await withReturnServiceStubs({}, async ({ returns }) => {
    const baseRequest = {
      saleId,
      items: [{ saleItemIndex: 0, quantity: 1 }],
      createdBy: userId
    };
    const withoutReason = await createSalesReturn({
      ...baseRequest,
      idempotencyKey: "return-no-reason-001"
    });
    const withReason = await createSalesReturn({
      ...baseRequest,
      reason: "Customer changed mind",
      idempotencyKey: "return-with-reason-001"
    });

    assert.equal(withoutReason.reason, "");
    assert.equal(withReason.reason, "Customer changed mind");
    assert.equal(returns.length, 2);
  });
});

test("sales-return history accepts empty optional filters and all stock statuses", () => {
  const parsed = salesReturnsQuerySchema.safeParse({
    search: "",
    stockStatus: "all",
    dateFrom: "",
    dateTo: "",
    page: "1",
    limit: "15"
  });
  assert.equal(parsed.success, true);
  assert.deepEqual(parsed.data, {
    search: "",
    stockStatus: "all",
    dateFrom: undefined,
    dateTo: undefined,
    page: 1,
    limit: 15
  });
});

test("Admin, StoreManager, and Cashier remain authorized for returns", () => {
  for (const role of [ROLES.ADMIN, ROLES.STORE_MANAGER, ROLES.CASHIER]) {
    let receivedError;
    requirePosAccess({ user: { role } }, {}, (error) => {
      receivedError = error;
    });
    assert.equal(receivedError, undefined, `${role} should have POS access`);
  }

  let receivedError;
  requirePosAccess({ user: { role: "Customer" } }, {}, (error) => {
    receivedError = error;
  });
  assert.equal(receivedError.statusCode, 403);
});

test("partial returns are idempotent and immediately restock the recorded batch", async (t) => {
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date(2026, 11, 10, 12, 0, 0)
  });

  await withReturnServiceStubs({}, async ({ sale, returns, products, batches, movements }) => {
    const request = {
      saleId,
      items: [{ saleItemIndex: 0, quantity: 1 }],
      reason: "Damaged package",
      createdBy: userId,
      idempotencyKey: "return-test-001"
    };
    const first = await createSalesReturn(request);
    const replay = await createSalesReturn(request);

    assert.equal(first.returnNumber, "RETURN-20261210-0001");
    assert.equal(first.items[0].refundAmount, 35.4);
    assert.equal(first.refundStatus, "pending");
    assert.equal(first.items[0].stockStatus, "restocked");
    assert.equal(first.items[0].batchAllocations[0].batchNo, "BATCH-ORIGINAL");
    assert.equal(first.items[0].batchAllocations[0].quantity, 1);
    assert.equal(first.idempotencyKey, undefined);
    assert.equal(replay.returnNumber, first.returnNumber);
    assert.equal(returns.length, 1);
    assert.equal(batches[0].quantity, 8);
    assert.equal(products[0].totalStock, 8);
    assert.equal(movements[0].quantityDelta, 1);
    assert.equal(movements[0].batchNo, "BATCH-ORIGINAL");
    assert.equal(movements[0].referenceType, "Return");
    assert.equal(sale.items[0].returnedQuantity, 1);

    await assert.rejects(
      createSalesReturn({ ...request, reason: "Different reason" }),
      (error) => error.statusCode === 409
    );
    await assert.rejects(
      createSalesReturn({
        ...request,
        idempotencyKey: "return-test-002",
        items: [{ saleItemIndex: 0, quantity: 3 }]
      }),
      (error) => error.statusCode === 400
    );
  });
});

test("a fully returned sale line rejects another return without changing stock", async () => {
  await withReturnServiceStubs({}, async ({
    sale,
    saleMovements,
    returns,
    products,
    batches,
    movements
  }) => {
    sale.items[0].quantity = 1;
    sale.items[0].returnedQuantity = 1;
    saleMovements[0].quantity = 1;

    await assert.rejects(
      createSalesReturn({
        saleId,
        items: [{ saleItemIndex: 0, quantity: 1 }],
        createdBy: userId,
        idempotencyKey: "return-fully-returned-001"
      }),
      (error) => error.statusCode === 400
    );

    assert.equal(returns.length, 0);
    assert.equal(products[0].totalStock, 7);
    assert.equal(batches[0].quantity, 7);
    assert.equal(movements.length, 0);
    assert.equal(sale.items[0].returnedQuantity, 1);
  });
});

test("multiple returned sale lines restore stock atomically without creating new batches", async () => {
  await withReturnServiceStubs({}, async (context) => {
    const { sale, products, batches, movements } = context;
    sale.items.push({ ...saleLine, quantity: 2 });
    context.saleMovements[0].quantity = 5;

    await createSalesReturn({
      saleId,
      items: [
        { saleItemIndex: 0, quantity: 1 },
        { saleItemIndex: 1, quantity: 1 }
      ],
      reason: "Damaged package",
      createdBy: userId,
      idempotencyKey: "return-multiple-restock-001"
    });

    assert.equal(products[0].totalStock, 9);
    assert.equal(batches.length, 1);
    assert.equal(batches[0].quantity, 9);
    assert.deepEqual(
      movements.map((movement) => movement.quantityDelta),
      [1, 1]
    );
    assert.deepEqual(
      sale.items.map((item) => item.returnedQuantity),
      [1, 1]
    );
  });
});

test("partial and complete returns proportionally reverse earned points and restore redeemed points once", async () => {
  const customerId = new mongoose.Types.ObjectId();
  await withReturnServiceStubs(
    {
      saleOverrides: {
        customerId,
        taxableAmount: 90,
        totalAmount: 100.2,
        loyaltyTotalBeforeRedemption: 106.2,
        loyaltyEarnedPoints: 3,
        loyaltyRedeemedPoints: 6,
        loyaltyRedeemedAmount: 6
      },
      initialCustomer: {
        _id: customerId,
        loyaltyPointsBalance: 3,
        loyaltyPointsEarnedTotal: 3,
        loyaltyPointsRedeemedTotal: 6
      }
    },
    async ({ sale, returns, customers, loyaltyTransactions }) => {
      const firstReturn = await createSalesReturn({
        saleId: saleId.toString(),
        items: [{ saleItemIndex: 0, quantity: 1 }],
        createdBy: userId.toString(),
        idempotencyKey: "loyalty-return-001"
      });
      assert.equal(firstReturn.refundAmount, 33.4);
      assert.equal(firstReturn.loyaltyDeductionAmount, 2);
      assert.equal(firstReturn.loyaltyEarnedPointsReversed, 1);
      assert.equal(firstReturn.loyaltyRedeemedPointsRestored, 2);
      assert.equal(customers[0].loyaltyPointsBalance, 4);
      assert.equal(sale.loyaltyRedeemedPointsRestored, 2);

      const replay = await createSalesReturn({
        saleId: saleId.toString(),
        items: [{ saleItemIndex: 0, quantity: 1 }],
        createdBy: userId.toString(),
        idempotencyKey: "loyalty-return-001"
      });
      assert.equal(replay.returnNumber, firstReturn.returnNumber);
      assert.equal(returns.length, 1);
      assert.equal(loyaltyTransactions.length, 2);

      const finalReturn = await createSalesReturn({
        saleId: saleId.toString(),
        items: [{ saleItemIndex: 0, quantity: 2 }],
        createdBy: userId.toString(),
        idempotencyKey: "loyalty-return-002"
      });
      assert.equal(finalReturn.refundAmount, 66.8);
      assert.equal(finalReturn.loyaltyDeductionAmount, 4);
      assert.equal(finalReturn.loyaltyEarnedPointsReversed, 2);
      assert.equal(finalReturn.loyaltyRedeemedPointsRestored, 4);
      assert.equal(
        customers[0].loyaltyPointsBalance,
        6,
        JSON.stringify(loyaltyTransactions.map(({ points }) => points))
      );
      assert.equal(customers[0].loyaltyPointsEarnedTotal, 0);
      assert.equal(customers[0].loyaltyPointsRedeemedTotal, 0);
      assert.equal(
        Math.round(
          returns.reduce((total, entry) => total + entry.refundAmount, 0) * 100
        ) / 100,
        100.2
      );
      assert.equal(sale.loyaltyEarnedPointsReversed, 3);
      assert.equal(sale.loyaltyRedeemedPointsRestored, 6);
      assert.equal(loyaltyTransactions.length, 4);
    }
  );
});

test("legacy split-batch sale requires selection of an existing batch", async () => {
  await withReturnServiceStubs({}, async (context) => {
    context.saleMovements.length = 0;
    await assert.rejects(
      createSalesReturn({
        saleId,
        items: [{ saleItemIndex: 0, quantity: 1 }],
        reason: "Customer changed mind",
        createdBy: userId,
        idempotencyKey: "return-missing-batch-001"
      }),
      (error) => error.statusCode === 400
    );

    const created = await createSalesReturn({
      saleId,
      items: [{
        saleItemIndex: 0,
        quantity: 1,
        batchId: context.batches[0]._id.toString()
      }],
      reason: "Customer changed mind",
      createdBy: userId,
      idempotencyKey: "return-selected-batch-001"
    });
    assert.equal(created.items[0].batchAllocations[0].batchNo, "BATCH-ORIGINAL");
    assert.equal(context.products[0].totalStock, 8);
  });
});

test("expired source batches cannot be restocked", async () => {
  await withReturnServiceStubs({}, async (context) => {
    context.batches[0].expiryDate = new Date("2020-05-01T00:00:00.000Z");
    await assert.rejects(
      createSalesReturn({
        saleId,
        items: [{ saleItemIndex: 0, quantity: 1 }],
        reason: "Customer changed mind",
        createdBy: userId,
        idempotencyKey: "return-expired-batch-001"
      }),
      (error) =>
        error.statusCode === 400 &&
        error.message.includes("Expired products")
    );
    assert.equal(context.products[0].totalStock, 7);
    assert.equal(context.returns.length, 0);
    assert.equal(context.movements.length, 0);
    assert.equal(context.sale.items[0].returnedQuantity, 0);
  });
});

test("return creation uses an atomic direct-path quantity guard for legacy sale lines", async () => {
  await withReturnServiceStubs({}, async ({ sale, saleUpdateFilters }) => {
    sale.items[0].returnedQuantity = undefined;
    await createSalesReturn({
      saleId,
      items: [{ saleItemIndex: 0, quantity: 1 }],
      reason: "Damaged package",
      createdBy: userId,
      idempotencyKey: "return-array-guard-001"
    });
    assert.deepEqual(
      saleUpdateFilters[0]["items.0.returnedQuantity"],
      { $in: [null, 0] }
    );
    assert.deepEqual(saleUpdateFilters[0]["items.0.quantity"], { $gte: 1 });
    assert.equal("$expr" in saleUpdateFilters[0], false);
  });
});

test("return persistence validation failures are returned as client errors", async () => {
  const movementValidationError = {
    name: "ValidationError",
    errors: {
      quantity: { path: "quantity", message: "Movement quantity is invalid" }
    }
  };
  await withReturnServiceStubs(
    { movementError: movementValidationError },
    async () => {
      await assert.rejects(
        createSalesReturn({
          saleId,
          items: [{ saleItemIndex: 0, quantity: 1 }],
          reason: "Damaged package",
          createdBy: userId,
          idempotencyKey: "return-invalid-record-001"
        }),
        (error) =>
          error.statusCode === 400 &&
          error.errors[0].field === "quantity"
      );
    }
  );
});

test("returns fail safely when transactions are unavailable", async () => {
  await withReturnServiceStubs({ transactionSupported: false }, async () => {
    await assert.rejects(
      createSalesReturn({
        saleId,
        items: [{ saleItemIndex: 0, quantity: 1 }],
        reason: "Customer changed mind",
        createdBy: userId,
        idempotencyKey: "return-no-txn-001"
      }),
      (error) => error.statusCode === 503
    );
  });
});
