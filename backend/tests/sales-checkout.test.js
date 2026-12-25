import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env.js";
import { BATCH_STATUS } from "../src/constants/orderStatus.js";
import { ROLES } from "../src/constants/roles.js";
import { PAYMENT_STATUS } from "../src/constants/orderStatus.js";
import { TAX_TYPES } from "../src/constants/sales.js";
import { InventoryBatch } from "../src/models/InventoryBatch.js";
import { Product } from "../src/models/Product.js";
import { Sale } from "../src/models/Sale.js";
import { Payment } from "../src/models/Payment.js";
import { Coupon } from "../src/models/Coupon.js";
import { CouponRedemption } from "../src/models/CouponRedemption.js";
import { Customer } from "../src/models/Customer.js";
import { LoyaltySettings } from "../src/models/LoyaltySettings.js";
import { LoyaltyTransaction } from "../src/models/LoyaltyTransaction.js";
import { StockMovement } from "../src/models/StockMovement.js";
import { User } from "../src/models/User.js";
import { Counter } from "../src/models/Counter.js";
import { initSocket } from "../src/config/socket.js";
import { checkoutSale, calculateSaleAmounts, calculateTaxBreakdown } from "../src/services/sales.service.js";
import {
  getAvailableCouponsForAmounts,
  validateCouponForAmounts
} from "../src/services/coupon.service.js";
import { checkoutRequestSchema } from "../src/validators/sale.validator.js";
import {
  createCouponSchema,
  validateCouponSchema
} from "../src/validators/coupon.validator.js";
import app from "../src/app.js";

const makeProduct = ({
  _id = new mongoose.Types.ObjectId(),
  name = "Test Product",
  totalStock = 5,
  sellingPrice = 100,
  gstRate = 18,
  isActive = true
} = {}) => ({
  _id,
  name,
  sku: "TEST-001",
  barcode: "1234567890123",
  unit: "pcs",
  sellingPrice,
  gstRate,
  totalStock,
  isActive
});

test("checkout redeems and earns points atomically and an idempotent replay does not repeat either", async () => {
  const product = makeProduct({ totalStock: 4, sellingPrice: 100, gstRate: 18 });
  const customer = {
    _id: new mongoose.Types.ObjectId(),
    name: "Asha Saved",
    mobile: "9876543210",
    isActive: true,
    loyaltyPointsBalance: 10,
    loyaltyPointsEarnedTotal: 4,
    loyaltyPointsRedeemedTotal: 2
  };
  const request = {
    items: [{ productId: product._id.toString(), quantity: 1 }],
    customerId: customer._id.toString(),
    redeemPoints: 5,
    soldBy: new mongoose.Types.ObjectId(),
    role: ROLES.CASHIER,
    idempotencyKey: "loyalty-sale-001"
  };

  await withCheckoutStubs(
    {
      products: [product],
      batches: [makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 4 })],
      customers: [customer]
    },
    async ({ sales, customers, loyaltyTransactions, operationSessions, session }) => {
      const result = await checkoutSale(request);
      assert.equal(result.sale.loyaltyTotalBeforeRedemption, 118);
      assert.equal(result.sale.loyaltyRedeemedPoints, 5);
      assert.equal(result.sale.loyaltyRedeemedAmount, 5);
      assert.equal(result.sale.loyaltyEarnedPoints, 1);
      assert.equal(result.sale.totalAmount, 113);
      assert.equal(customers[0].loyaltyPointsBalance, 6);
      assert.equal(customers[0].loyaltyPointsEarnedTotal, 5);
      assert.equal(customers[0].loyaltyPointsRedeemedTotal, 7);
      assert.deepEqual(
        loyaltyTransactions.map(({ type, points }) => [type, points]),
        [["redeemed", -5], ["earned", 1]]
      );
      assert.ok(operationSessions.every((usedSession) => usedSession === session));

      const replay = await checkoutSale(request);
      assert.equal(replay.idempotentReplay, true);
      assert.equal(sales.length, 1);
      assert.equal(loyaltyTransactions.length, 2);
      assert.equal(customers[0].loyaltyPointsBalance, 6);
    }
  );
});

test("checkout snapshots COGS from every allocated batch without exposing it in the sale response", async () => {
  const product = makeProduct({ totalStock: 2 });
  const request = {
    items: [{ productId: product._id.toString(), quantity: 2 }],
    soldBy: new mongoose.Types.ObjectId(),
    role: ROLES.CASHIER,
    idempotencyKey: "cost-snapshot-001"
  };

  await withCheckoutStubs(
    {
      products: [product],
      batches: [
        makeBatch({
          productId: product._id,
          batchNo: "COST-A",
          quantity: 1,
          purchasePrice: 18.5
        }),
        makeBatch({
          productId: product._id,
          batchNo: "COST-B",
          quantity: 1,
          purchasePrice: 20.25
        })
      ]
    },
    async ({ sales, batches }) => {
      const result = await checkoutSale(request);

      assert.equal(sales[0].items[0].costOfGoodsSold, 38.75);
      assert.equal(result.sale.items[0].costOfGoodsSold, undefined);
      assert.equal(batches[0].quantity, 0);
      assert.equal(batches[1].quantity, 0);

      const replay = await checkoutSale(request);
      assert.equal(replay.idempotentReplay, true);
      assert.equal(sales.length, 1);
      assert.equal(sales[0].items[0].costOfGoodsSold, 38.75);
      assert.equal(replay.sale.items[0].costOfGoodsSold, undefined);
      assert.equal(batches[0].quantity, 0);
      assert.equal(batches[1].quantity, 0);
    }
  );
});

test("checkout leaves COGS unknown when an allocated batch has no reliable cost", async () => {
  const product = { ...makeProduct({ totalStock: 1 }), costPrice: 12 };
  const request = {
    items: [{ productId: product._id.toString(), quantity: 1 }],
    soldBy: new mongoose.Types.ObjectId(),
    role: ROLES.CASHIER,
    idempotencyKey: "cost-snapshot-002"
  };

  await withCheckoutStubs(
    {
      products: [product],
      batches: [
        makeBatch({
          productId: product._id,
          batchNo: "COST-UNKNOWN",
          quantity: 1,
          purchasePrice: 0
        })
      ]
    },
    async ({ sales }) => {
      await checkoutSale(request);
      assert.equal(sales[0].items[0].costOfGoodsSold, null);
    }
  );
});

test("checkout emits dashboard changes after commit and does not repeat them on replay", async () => {
  const product = makeProduct({ totalStock: 4 });
  const coupon = makeCoupon({ code: "LIVE10" });
  const soldBy = new mongoose.Types.ObjectId();
  const request = {
    items: [{ productId: product._id.toString(), quantity: 1 }],
    couponCode: coupon.code,
    soldBy,
    role: ROLES.CASHIER,
    idempotencyKey: "dashboard-sale-001"
  };
  const io = initSocket(http.createServer());
  const emissions = [];
  const originalTo = io.to.bind(io);
  io.to = (rooms) => ({
    emit: (eventName, payload) => emissions.push({ rooms, eventName, payload })
  });

  try {
    await withCheckoutStubs(
      {
        products: [product],
        batches: [makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 4 })],
        coupons: [coupon]
      },
      async ({ session }) => {
        const result = await checkoutSale(request);
        assert.ok(session);
        assert.deepEqual(
          emissions.map(({ eventName }) => eventName),
          [
            "dashboard:sales:changed",
            "dashboard:inventory:changed",
            "dashboard:coupons:changed",
            "dashboard:coupon-redemptions:changed"
          ]
        );
        assert.ok(
          emissions.every(
            (event) => event.payload.recordId === result.sale._id.toString()
          )
        );

        const replay = await checkoutSale(request);
        assert.equal(replay.idempotentReplay, true);
        assert.equal(emissions.length, 4);
      }
    );
  } finally {
    io.to = originalTo;
    await new Promise((resolve) => io.close(resolve));
  }
});

test("checkout rejects redemption beyond the saved balance or payable total", async () => {
  const product = makeProduct({ totalStock: 4, sellingPrice: 100, gstRate: 18 });
  const customerId = new mongoose.Types.ObjectId();
  const baseRequest = {
    items: [{ productId: product._id.toString(), quantity: 1 }],
    customerId: customerId.toString(),
    soldBy: new mongoose.Types.ObjectId(),
    role: ROLES.CASHIER,
    idempotencyKey: "loyalty-sale-002"
  };

  for (const { balance, points, statusCode } of [
    { balance: 2, points: 3, statusCode: 409 },
    { balance: 200, points: 119, statusCode: 400 }
  ]) {
    const customer = {
      _id: customerId,
      name: "Asha Saved",
      mobile: "9876543210",
      isActive: true,
      loyaltyPointsBalance: balance
    };
    await withCheckoutStubs(
      {
        products: [product],
        batches: [makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 4 })],
        customers: [customer]
      },
      async ({ sales, loyaltyTransactions }) => {
        await assert.rejects(
          checkoutSale({ ...baseRequest, redeemPoints: points }),
          (error) => error.statusCode === statusCode
        );
        assert.equal(sales.length, 0);
        assert.equal(loyaltyTransactions.length, 0);
      }
    );
  }
});

test("loyalty points roll back with sale and stock writes when checkout fails", async () => {
  const product = makeProduct({ totalStock: 4, sellingPrice: 100, gstRate: 18 });
  const customer = {
    _id: new mongoose.Types.ObjectId(),
    name: "Asha Saved",
    mobile: "9876543210",
    isActive: true,
    loyaltyPointsBalance: 10,
    loyaltyPointsEarnedTotal: 10,
    loyaltyPointsRedeemedTotal: 0
  };
  await withCheckoutStubs(
    {
      products: [product],
      batches: [makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 4 })],
      customers: [customer],
      failMovement: true
    },
    async ({ customers, sales, loyaltyTransactions, movements }) => {
      await assert.rejects(
        checkoutSale({
          items: [{ productId: product._id.toString(), quantity: 1 }],
          customerId: customer._id.toString(),
          redeemPoints: 5,
          soldBy: new mongoose.Types.ObjectId(),
          role: ROLES.CASHIER,
          idempotencyKey: "loyalty-rollback-001"
        }),
        /Stock movement write failed/
      );
      assert.equal(customers[0].loyaltyPointsBalance, 10);
      assert.equal(sales.length, 0);
      assert.equal(loyaltyTransactions.length, 0);
      assert.equal(movements.length, 0);
    }
  );
});

test("checkout links an active customer and saves profile snapshots authoritatively", async () => {
  const product = makeProduct({ totalStock: 4 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 4 });
  const customer = {
    _id: new mongoose.Types.ObjectId(),
    name: "Asha Saved",
    mobile: "9876543210",
    isActive: true
  };
  const soldBy = new mongoose.Types.ObjectId();
  const request = {
    items: [{ productId: product._id.toString(), quantity: 1 }],
    customerId: customer._id.toString(),
    customerName: "Untrusted Name",
    customerMobile: "1234567890",
    soldBy,
    role: ROLES.CASHIER,
    idempotencyKey: "saved-customer-01"
  };

  assert.equal(checkoutRequestSchema.safeParse({
    items: request.items,
    customerId: request.customerId,
    customerName: request.customerName,
    customerMobile: request.customerMobile
  }).success, true);
  assert.equal(checkoutRequestSchema.safeParse({
    items: request.items,
    customerId: "invalid-customer-id"
  }).success, false);

  await withCheckoutStubs(
    { products: [product], batches: [batch], customers: [customer] },
    async ({ sales, operationSessions, session }) => {
      const result = await checkoutSale(request);
      assert.equal(result.sale.customerId.toString(), customer._id.toString());
      assert.equal(result.sale.customerName, customer.name);
      assert.equal(result.sale.customerMobile, customer.mobile);
      assert.ok(sales.length === 1);
      assert.ok(operationSessions.includes(session));

      const replay = await checkoutSale(request);
      assert.equal(replay.idempotentReplay, true);
      assert.equal(replay.sale.customerId.toString(), customer._id.toString());
    }
  );
});

test("checkout creates a customer within its transaction and replays without duplicating it", async () => {
  const product = makeProduct({ totalStock: 4 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 4 });
  const request = {
    items: [{ productId: product._id.toString(), quantity: 1 }],
    customerName: "Asha Sharma",
    customerMobile: "9876543210",
    soldBy: new mongoose.Types.ObjectId(),
    role: ROLES.CASHIER,
    idempotencyKey: "new-customer-001"
  };
  const io = initSocket(http.createServer());
  const emissions = [];
  const originalTo = io.to.bind(io);
  let session;
  io.to = (rooms) => ({
    emit: (eventName, payload) => {
      if (eventName === "dashboard:customers:changed") {
        assert.equal(session.commits, 1);
      }
      emissions.push({ rooms, eventName, payload });
    }
  });

  try {
    await withCheckoutStubs(
      { products: [product], batches: [batch] },
      async ({ customers, sales, session: checkoutSession, operationSessions }) => {
        session = checkoutSession;
        const result = await checkoutSale(request);

        assert.equal(customers.length, 1);
        assert.equal(customers[0].name, "Asha Sharma");
        assert.equal(customers[0].mobile, "9876543210");
        assert.equal(customers[0].createdBy.toString(), request.soldBy.toString());
        assert.equal(
          result.sale.customerId.toString(),
          customers[0]._id.toString()
        );
        assert.equal(result.sale.customerName, customers[0].name);
        assert.equal(result.sale.customerMobile, customers[0].mobile);
        assert.equal(sales.length, 1);
        assert.ok(operationSessions.includes(session));
        assert.equal(
          emissions.filter(
            ({ eventName }) => eventName === "dashboard:customers:changed"
          ).length,
          1
        );

        const replay = await checkoutSale(request);
        assert.equal(replay.idempotentReplay, true);
        assert.equal(customers.length, 1);
        assert.equal(sales.length, 1);
        assert.equal(
          emissions.filter(
            ({ eventName }) => eventName === "dashboard:customers:changed"
          ).length,
          1
        );
      }
    );
  } finally {
    io.to = originalTo;
    await new Promise((resolve) => io.close(resolve));
  }
});

test("checkout reuses an active customer with the entered mobile number", async () => {
  const product = makeProduct({ totalStock: 4 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 4 });
  const existingCustomer = {
    _id: new mongoose.Types.ObjectId(),
    name: "Saved Customer",
    mobile: "9876543210",
    isActive: true
  };

  await withCheckoutStubs(
    {
      products: [product],
      batches: [batch],
      customers: [existingCustomer]
    },
    async ({ customers, sales }) => {
      const result = await checkoutSale({
        items: [{ productId: product._id.toString(), quantity: 1 }],
        customerName: "Different Typed Name",
        customerMobile: "9876543210",
        soldBy: new mongoose.Types.ObjectId(),
        role: ROLES.CASHIER,
        idempotencyKey: "reuse-customer-001"
      });

      assert.equal(customers.length, 1);
      assert.equal(
        result.sale.customerId.toString(),
        existingCustomer._id.toString()
      );
      assert.equal(result.sale.customerName, existingCustomer.name);
      assert.equal(result.sale.customerMobile, existingCustomer.mobile);
      assert.equal(sales.length, 1);
    }
  );
});

test("failed checkout rolls back a newly created customer", async () => {
  const product = makeProduct({ totalStock: 4 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 4 });

  await withCheckoutStubs(
    {
      products: [product],
      batches: [batch],
      failMovement: true
    },
    async ({ customers, sales, movements }) => {
      await assert.rejects(
        checkoutSale({
          items: [{ productId: product._id.toString(), quantity: 1 }],
          customerName: "Asha Sharma",
          customerMobile: "9876543210",
          soldBy: new mongoose.Types.ObjectId(),
          role: ROLES.CASHIER,
          idempotencyKey: "customer-rollback-001"
        }),
        /Stock movement write failed/
      );
      assert.equal(customers.length, 0);
      assert.equal(sales.length, 0);
      assert.equal(movements.length, 0);
    }
  );
});

test("checkout rejects a selected customer that is no longer active", async () => {
  const product = makeProduct({ totalStock: 4 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 4 });
  const customerId = new mongoose.Types.ObjectId();

  await withCheckoutStubs(
    { products: [product], batches: [batch], customers: [] },
    async ({ sales, movements, products }) => {
      await assert.rejects(
        checkoutSale({
          items: [{ productId: product._id.toString(), quantity: 1 }],
          customerId: customerId.toString(),
          soldBy: new mongoose.Types.ObjectId(),
          role: ROLES.CASHIER,
          idempotencyKey: "inactive-customer-01"
        }),
        (error) => error.statusCode === 409
      );
      assert.equal(sales.length, 0);
      assert.equal(movements.length, 0);
      assert.equal(products[0].totalStock, 4);
    }
  );
});

const makeBatch = ({
  productId,
  batchNo,
  quantity,
  purchasePrice = 0,
  expiryDate = null,
  status = BATCH_STATUS.ACTIVE,
  createdAt = new Date("2026-01-01T00:00:00.000Z")
}) => ({
  _id: new mongoose.Types.ObjectId(),
  productId,
  batchNo,
  quantity,
  purchasePrice,
  expiryDate,
  createdAt,
  status
});

const makeCoupon = ({
  _id = new mongoose.Types.ObjectId(),
  code = "SAVE10",
  discountType = "percentage",
  discountValue = 10,
  minPurchaseAmount = null,
  maxDiscount = null,
  startDate = new Date("2026-01-01T00:00:00.000Z"),
  expiryDate = new Date("2027-12-31T23:59:59.999Z"),
  usageLimit = null,
  usageCount = 0,
  isActive = true
} = {}) => ({
  _id,
  code,
  description: "Test coupon",
  discountType,
  discountValue,
  minPurchaseAmount,
  maxDiscount,
  startDate,
  expiryDate,
  usageLimit,
  usageCount,
  isActive
});

const withCheckoutStubs = async (
  {
    products: initialProducts,
    batches: initialBatches,
    coupons: initialCoupons = [],
    customers: initialCustomers = [],
    loyaltySettings = {
      earningSpendAmount: 100,
      earningPoints: 1,
      redemptionValuePerPoint: 1
    },
    transactionSupported = true,
    failMovement = false
  },
  callback
) => {
  const originals = {
    productFind: Product.find,
    productFindOneAndUpdate: Product.findOneAndUpdate,
    batchFind: InventoryBatch.find,
    batchFindOneAndUpdate: InventoryBatch.findOneAndUpdate,
    saleFindOne: Sale.findOne,
    paymentCreate: Payment.create,
    customerFindOne: Customer.findOne,
    customerCreate: Customer.create,
    customerFindOneAndUpdate: Customer.findOneAndUpdate,
    loyaltySettingsFindOne: LoyaltySettings.findOne,
    loyaltyTransactionCreate: LoyaltyTransaction.create,
    couponRedemptionCreate: CouponRedemption.create,
    couponFind: Coupon.find,
    couponFindOne: Coupon.findOne,
    couponFindOneAndUpdate: Coupon.findOneAndUpdate,
    saleCreate: Sale.create,
    movementCreate: StockMovement.create,
    counterFindOneAndUpdate: Counter.findOneAndUpdate,
    userFind: User.find,
    startSession: mongoose.startSession,
    readyState: Object.getOwnPropertyDescriptor(mongoose.connection, "readyState")
  };
  Customer.findOne = (filter, _projection, options) => {
    operationSessions.push(options?.session || null);
    const customer = customers.find(
      (item) =>
        (!filter._id || item._id.toString() === filter._id.toString()) &&
        (!filter.mobile || item.mobile === filter.mobile) &&
        (filter.isActive === undefined || item.isActive === filter.isActive)
    );
    return { lean: async () => (customer ? { ...customer } : null) };
  };
  const products = initialProducts.map((product) => ({ ...product }));
  const batches = initialBatches.map((batch) => ({ ...batch }));
  const coupons = initialCoupons.map((coupon) => ({ ...coupon }));
  const couponRedemptions = [];
  const customers = initialCustomers.map((customer) => ({ ...customer }));
  const sales = [];
  const payments = [];
  const loyaltyTransactions = [];
  const movements = [];
  const operationSessions = [];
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
      if (!failMovement) {
        const result = await work(session);
        session.commits += 1;
        return result;
      }

      const snapshot = {
        products: products.map((product) => ({ ...product })),
        batches: batches.map((batch) => ({ ...batch })),
        coupons: coupons.map((coupon) => ({ ...coupon })),
        couponRedemptions: couponRedemptions.map((redemption) => ({ ...redemption })),
        customers: customers.map((customer) => ({ ...customer })),
        sales: [...sales],
        payments: [...payments],
        loyaltyTransactions: [...loyaltyTransactions],
        movements: [...movements],
        sequence
      };
      try {
        const result = await work(session);
        session.commits += 1;
        return result;
      } catch (error) {
        products.splice(0, products.length, ...snapshot.products);
        batches.splice(0, batches.length, ...snapshot.batches);
        coupons.splice(0, coupons.length, ...snapshot.coupons);
        couponRedemptions.splice(
          0,
          couponRedemptions.length,
          ...snapshot.couponRedemptions
        );
        customers.splice(0, customers.length, ...snapshot.customers);
        sales.splice(0, sales.length, ...snapshot.sales);
        payments.splice(0, payments.length, ...snapshot.payments);
        loyaltyTransactions.splice(
          0,
          loyaltyTransactions.length,
          ...snapshot.loyaltyTransactions
        );
        movements.splice(0, movements.length, ...snapshot.movements);
        sequence = snapshot.sequence;
        throw error;
      }
    },
    commits: 0,
    endSession: async () => {}
  };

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
  mongoose.startSession = async () => session;
  Customer.create = async (entries, options = {}) => {
    operationSessions.push(options.session || null);
    const records = Array.isArray(entries) ? entries : [entries];
    for (const entry of records) {
      if (customers.some((customer) => customer.mobile === entry.mobile)) {
        const error = new Error("Duplicate customer mobile");
        error.code = 11000;
        throw error;
      }
    }
    const created = records.map((entry) => ({
      ...entry,
      isActive: entry.isActive ?? true,
      loyaltyPointsBalance: entry.loyaltyPointsBalance ?? 0,
      _id: new mongoose.Types.ObjectId()
    }));
    customers.push(...created);
    return Array.isArray(entries) ? created : created[0];
  };
  Customer.findOneAndUpdate = async (filter, update, options = {}) => {
    operationSessions.push(options.session || null);
    const customer = customers.find(
      (item) => item._id.toString() === filter._id.toString()
    );
    if (!customer) return null;
    const minimum = filter.loyaltyPointsBalance?.$gte;
    if (
      minimum !== undefined &&
      (Number(customer.loyaltyPointsBalance) || 0) < minimum
    ) {
      return null;
    }
    for (const [field, value] of Object.entries(update.$inc)) {
      customer[field] = (Number(customer[field]) || 0) + value;
    }
    return { ...customer };
  };
  LoyaltySettings.findOne = () => ({
    session(sessionValue) {
      operationSessions.push(sessionValue || null);
      return this;
    },
    lean: async () => ({ ...loyaltySettings })
  });
  LoyaltyTransaction.create = async (entries, options) => {
    operationSessions.push(options?.session || null);
    const created = entries.map((entry) => ({
      ...entry,
      _id: new mongoose.Types.ObjectId()
    }));
    loyaltyTransactions.push(...created);
    return created;
  };

  Product.find = (filter, _projection, options) => {
    operationSessions.push(options?.session || null);
    return {
      lean: async () =>
        products.filter((product) =>
          filter._id.$in.some((id) => id.toString() === product._id.toString())
        )
    };
  };
  Product.findOneAndUpdate = async (filter, update, options = {}) => {
    operationSessions.push(options.session || null);
    const product = products.find((item) => item._id.toString() === filter._id.toString());
    if (
      !product ||
      !product.isActive ||
      product.totalStock < filter.totalStock.$gte
    ) {
      return null;
    }
    product.totalStock += update.$inc.totalStock;
    return { ...product };
  };
  InventoryBatch.find = (filter, _projection, options) => {
    operationSessions.push(options?.session || null);
    return {
      lean: async () =>
        batches.filter((batch) => {
          const matchesProduct = Array.isArray(filter.productId?.$in)
            ? filter.productId.$in.some(
                (id) => id.toString() === batch.productId.toString()
              )
            : filter.productId?.toString() === batch.productId.toString();
          return matchesProduct && batch.quantity > 0;
        })
    };
  };
  InventoryBatch.findOneAndUpdate = async (filter, update, options = {}) => {
    operationSessions.push(options.session || null);
    const batch = batches.find((item) => item._id.toString() === filter._id.toString());
    if (!batch) return null;
    if (filter.quantity?.$gte !== undefined && batch.quantity < filter.quantity.$gte) {
      return null;
    }
    if (filter.quantity === 0 && batch.quantity !== 0) return null;
    if (update.$inc?.quantity !== undefined) {
      batch.quantity += update.$inc.quantity;
    }
    if (update.$set) Object.assign(batch, update.$set);
    return { ...batch };
  };
  Sale.findOne = (filter, _projection, options) => {
    operationSessions.push(options?.session || null);
    const existing = sales.find(
      (sale) =>
        sale.soldBy.toString() === filter.soldBy.toString() &&
        sale.idempotencyKey === filter.idempotencyKey
    );
    return {
      select() {
        return this;
      },
      lean: async () => existing || null
    };
  };
  Coupon.findOne = (filter) => {
    const coupon = coupons.find((item) => item.code === filter.code);
    return {
      session(sessionValue) {
        operationSessions.push(sessionValue || null);
        return this;
      },
      lean: async () => (coupon ? { ...coupon } : null)
    };
  };
  Coupon.find = (filter) => ({
    sort() {
      return this;
    },
    lean: async () =>
      coupons.filter((coupon) => {
        if (filter.isActive !== undefined && coupon.isActive !== filter.isActive) {
          return false;
        }
        if (coupon.startDate > filter.startDate.$lte) return false;
        if (coupon.expiryDate < filter.expiryDate.$gte) return false;
        return (
          coupon.usageLimit == null ||
          coupon.usageCount < coupon.usageLimit
        );
      })
  });
  Coupon.findOneAndUpdate = (filter, update, options = {}) => {
    operationSessions.push(options.session || null);
    const coupon = coupons.find((item) => {
      const usageLimitAvailable =
        item.usageLimit == null || item.usageLimit > filter.usageCount;
      return (
        item._id.toString() === filter._id.toString() &&
        item.code === filter.code &&
        item.isActive === filter.isActive &&
        item.usageCount === filter.usageCount &&
        item.startDate <= filter.startDate.$lte &&
        item.expiryDate >= filter.expiryDate.$gte &&
        usageLimitAvailable &&
        (filter.minPurchaseAmount == null ||
          item.minPurchaseAmount <= filter.minPurchaseAmount.$lte)
      );
    });
    if (coupon) coupon.usageCount += update.$inc.usageCount;
    return { lean: async () => (coupon ? { ...coupon } : null) };
  };
  CouponRedemption.create = async (entries, options) => {
    operationSessions.push(options?.session || null);
    const created = entries.map((entry) => ({
      ...entry,
      _id: new mongoose.Types.ObjectId()
    }));
    couponRedemptions.push(...created);
    return created;
  };
  Sale.create = async (entries, options) => {
    operationSessions.push(options?.session || null);
    if (
      entries.some((entry) =>
        sales.some(
          (existing) =>
            existing.soldBy.toString() === entry.soldBy.toString() &&
            existing.idempotencyKey === entry.idempotencyKey
        )
      )
    ) {
      const error = new Error("Duplicate idempotency key");
      error.code = 11000;
      throw error;
    }
    const created = entries.map((entry) => ({
      ...entry,
      _id: new mongoose.Types.ObjectId(),
      toObject() {
        const { toObject, ...plain } = this;
        return plain;
      }
    }));
    sales.push(...created);
    return created;
  };
  Payment.create = async (entries, options) => {
    operationSessions.push(options?.session || null);
    const created = entries.map((entry) => ({
      ...entry,
      _id: new mongoose.Types.ObjectId()
    }));
    payments.push(...created);
    return created;
  };
  StockMovement.create = async (entries, options) => {
    operationSessions.push(options?.session || null);
    if (failMovement) throw new Error("Stock movement write failed");
    movements.push(...entries.map((entry) => ({ ...entry })));
    return entries;
  };
  Counter.findOneAndUpdate = async (_filter, _update, options) => {
    operationSessions.push(options?.session || null);
    sequence += 1;
    return { seq: sequence };
  };

  try {
    await callback({
      products,
      batches,
      coupons,
      couponRedemptions,
      customers,
      loyaltyTransactions,
      sales,
      payments,
      movements,
      operationSessions,
      session
    });
  } finally {
    Product.find = originals.productFind;
    Product.findOneAndUpdate = originals.productFindOneAndUpdate;
    InventoryBatch.find = originals.batchFind;
    InventoryBatch.findOneAndUpdate = originals.batchFindOneAndUpdate;
    Sale.findOne = originals.saleFindOne;
    Customer.findOne = originals.customerFindOne;
    Customer.create = originals.customerCreate;
    Customer.findOneAndUpdate = originals.customerFindOneAndUpdate;
    LoyaltySettings.findOne = originals.loyaltySettingsFindOne;
    LoyaltyTransaction.create = originals.loyaltyTransactionCreate;
    CouponRedemption.create = originals.couponRedemptionCreate;
    Coupon.find = originals.couponFind;
    Coupon.findOne = originals.couponFindOne;
    Coupon.findOneAndUpdate = originals.couponFindOneAndUpdate;
    Sale.create = originals.saleCreate;
    Payment.create = originals.paymentCreate;
    StockMovement.create = originals.movementCreate;
    Counter.findOneAndUpdate = originals.counterFindOneAndUpdate;
    User.find = originals.userFind;
    mongoose.startSession = originals.startSession;
    if (originals.readyState) {
      Object.defineProperty(mongoose.connection, "readyState", originals.readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
};

test("Sale schema validates snapshots and rejects invalid quantities", async () => {
  const sale = new Sale({
    saleNumber: "SALE-20261201-0001",
    soldBy: new mongoose.Types.ObjectId(),
    items: [
      {
        productId: new mongoose.Types.ObjectId(),
        productName: "Test Product",
        sku: "TEST-001",
        barcode: "1234567890123",
        unit: "pcs",
        quantity: 2,
        unitSellingPrice: 100,
        taxRate: 18,
        lineSubtotal: 200,
        lineDiscount: 0,
        taxableAmount: 200,
        taxBreakdown: {
          taxType: TAX_TYPES.UNCONFIGURED,
          totalTax: 36
        },
        lineTotal: 236
      }
    ],
    subtotal: 200,
    discount: { type: "none", value: 0, amount: 0 },
    totalDiscount: 0,
    taxableAmount: 200,
    taxTotal: 36,
    totalAmount: 236,
    idempotencyKey: "test-key-0001",
    requestFingerprint: "a".repeat(64)
  });
  await sale.validate();
  assert.equal(sale.paymentStatus, PAYMENT_STATUS.UNPAID);
  assert.equal(sale.payments.length, 0);
  assert.equal("idempotencyKey" in sale.toJSON(), false);
  assert.ok(
    Sale.schema
      .indexes()
      .some(([fields, options]) => fields.soldBy === 1 && fields.idempotencyKey === 1 && options.unique)
  );

  sale.items[0].quantity = 1.5;
  await assert.rejects(sale.validate(), (error) =>
    Boolean(error.errors["items.0.quantity"])
  );
});

test("cash checkout records a paid sale and an idempotent separate payment once", async () => {
  const product = makeProduct({ totalStock: 2, sellingPrice: 100, gstRate: 18 });
  const request = {
    items: [{ productId: product._id.toString(), quantity: 1 }],
    soldBy: new mongoose.Types.ObjectId(),
    role: ROLES.CASHIER,
    paymentMethod: "cash",
    idempotencyKey: "cash-checkout-0001"
  };

  await withCheckoutStubs(
    {
      products: [product],
      batches: [makeBatch({ productId: product._id, batchNo: "CASH", quantity: 2 })]
    },
    async ({ sales, payments, operationSessions, session }) => {
      const result = await checkoutSale(request);
      assert.equal(result.sale.paymentStatus, PAYMENT_STATUS.PAID);
      assert.equal(result.sale.payments[0].mode, "cash");
      assert.equal(result.sale.payments[0].amount, 118);
      assert.equal(payments.length, 1);
      assert.equal(payments[0].paymentMethod, "cash");
      assert.equal(payments[0].status, "captured");
      assert.ok(operationSessions.every((usedSession) => usedSession === session));

      const replay = await checkoutSale(request);
      assert.equal(replay.idempotentReplay, true);
      assert.equal(sales.length, 1);
      assert.equal(payments.length, 1);
    }
  );
});

test("checkout validator rejects client totals, invalid quantities, and duplicate items", () => {
  const productId = new mongoose.Types.ObjectId().toString();
  assert.equal(
    checkoutRequestSchema.safeParse({
      items: [{ productId, quantity: 2 }]
    }).success,
    true
  );
  assert.equal(
    checkoutRequestSchema.safeParse({
      items: [{ productId, quantity: 2, price: 0.01 }]
    }).success,
    false
  );
  assert.equal(
    checkoutRequestSchema.safeParse({
      items: [{ productId, quantity: 0 }]
    }).success,
    false
  );
  assert.equal(
    checkoutRequestSchema.safeParse({
      items: [
        { productId, quantity: 1 },
        { productId, quantity: 2 }
      ]
    }).success,
    false
  );
});

test("coupon validators normalize codes and reject invalid discounts and client totals", () => {
  const validCoupon = {
    code: " save_10 ",
    description: "Save ten percent",
    discountType: "percentage",
    discountValue: 10,
    minPurchaseAmount: null,
    maxDiscount: 50,
    startDate: "2026-12-01",
    expiryDate: "2026-12-31",
    usageLimit: 100,
    isActive: true
  };
  const parsed = createCouponSchema.safeParse(validCoupon);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.code, "SAVE_10");

  assert.equal(
    createCouponSchema.safeParse({ ...validCoupon, discountValue: 101 }).success,
    false
  );
  assert.equal(
    createCouponSchema.safeParse({
      ...validCoupon,
      startDate: "2026-12-31",
      expiryDate: "2026-12-01"
    }).success,
    false
  );
  const productId = new mongoose.Types.ObjectId().toString();
  assert.equal(
    validateCouponSchema.safeParse({
      code: "SAVE_10",
      items: [{ productId, quantity: 1 }],
      discount: { type: "percentage", value: 10 }
    }).success,
    true
  );
  assert.equal(
    validateCouponSchema.safeParse({
      code: "SAVE_10",
      items: [{ productId, quantity: 1 }],
      total: 0
    }).success,
    false
  );
});

test("tax calculations keep total GST while leaving jurisdiction components unconfigured", () => {
  assert.deepEqual(
    calculateTaxBreakdown({ taxableAmount: 100, gstRate: 18 }),
    {
      taxType: TAX_TYPES.UNCONFIGURED,
      cgstAmount: null,
      sgstAmount: null,
      igstAmount: null,
      totalTax: 18
    }
  );
  assert.deepEqual(
    calculateTaxBreakdown({
      taxableAmount: 100,
      gstRate: 18,
      taxType: TAX_TYPES.INTRASTATE
    }),
    {
      taxType: TAX_TYPES.INTRASTATE,
      cgstAmount: 9,
      sgstAmount: 9,
      igstAmount: null,
      totalTax: 18
    }
  );
});

test("sale discounts reduce the taxable amount before GST", () => {
  const product = makeProduct({ _id: new mongoose.Types.ObjectId() });
  const percentage = calculateSaleAmounts(
    [product],
    [{ productId: product._id.toString(), quantity: 2 }],
    { type: "percentage", value: 10 }
  );
  assert.equal(percentage.subtotal, 200);
  assert.equal(percentage.totalDiscount, 20);
  assert.equal(percentage.taxableAmount, 180);
  assert.equal(percentage.taxTotal, 32.4);
  assert.equal(percentage.totalAmount, 212.4);

  const fixed = calculateSaleAmounts(
    [product],
    [{ productId: product._id.toString(), quantity: 2 }],
    { type: "fixed", value: 30 }
  );
  assert.equal(fixed.totalDiscount, 30);
  assert.equal(fixed.taxTotal, 30.6);
  assert.equal(fixed.totalAmount, 200.6);
  assert.throws(
    () =>
      calculateSaleAmounts(
        [product],
        [{ productId: product._id.toString(), quantity: 1 }],
        { type: "fixed", value: 101 }
      ),
    (error) => error.statusCode === 400
  );
});

test("manual and coupon discounts stack on the remaining subtotal before tax", () => {
  const product = makeProduct({ _id: new mongoose.Types.ObjectId() });
  const result = calculateSaleAmounts(
    [product],
    [{ productId: product._id.toString(), quantity: 2 }],
    { type: "fixed", value: 20 },
    TAX_TYPES.UNCONFIGURED,
    {
      code: "SAVE10",
      description: "Test coupon",
      discountType: "percentage",
      discountValue: 10,
      discountAmount: 18
    }
  );

  assert.equal(result.subtotal, 200);
  assert.equal(result.discount.amount, 20);
  assert.equal(result.coupon.discountAmount, 18);
  assert.equal(result.couponDiscountAmount, 18);
  assert.equal(result.totalDiscount, 38);
  assert.equal(result.taxableAmount, 162);
  assert.equal(result.taxTotal, 29.16);
  assert.equal(result.totalAmount, 191.16);
  assert.equal(result.items[0].lineDiscount, 38);
});

test("coupon preview enforces code, active dates, usage and minimum purchase", async () => {
  const now = new Date("2026-12-10T12:00:00.000Z");
  const coupon = makeCoupon({
    startDate: new Date("2026-12-01T00:00:00.000Z"),
    expiryDate: new Date("2026-12-20T23:59:59.999Z"),
    usageLimit: 2,
    usageCount: 1,
    minPurchaseAmount: 100
  });

  await withCheckoutStubs({ products: [], batches: [], coupons: [coupon] }, async () => {
    const result = await validateCouponForAmounts({
      code: coupon.code,
      subtotal: 150,
      eligibleAmount: 150,
      now
    });
    assert.equal(result.discountAmount, 15);

    await assert.rejects(
      validateCouponForAmounts({
        code: "UNKNOWN",
        subtotal: 150,
        eligibleAmount: 150,
        now
      }),
      (error) => error.statusCode === 400 && /invalid/.test(error.message)
    );
    await assert.rejects(
      validateCouponForAmounts({
        code: coupon.code,
        subtotal: 99,
        eligibleAmount: 99,
        now
      }),
      (error) => error.statusCode === 400 && /minimum purchase/.test(error.message)
    );
  });

  for (const invalidCoupon of [
    makeCoupon({ isActive: false }),
    makeCoupon({ expiryDate: new Date("2026-12-09T23:59:59.999Z") }),
    makeCoupon({ startDate: new Date("2026-12-11T00:00:00.000Z") }),
    makeCoupon({ usageLimit: 1, usageCount: 1 })
  ]) {
    await withCheckoutStubs(
      { products: [], batches: [], coupons: [invalidCoupon] },
      async () => {
        await assert.rejects(
          validateCouponForAmounts({
            code: invalidCoupon.code,
            subtotal: 150,
            eligibleAmount: 150,
            now
          }),
          (error) => error.statusCode === 400
        );
      }
    );
  }
});

test("available coupons include only valid, eligible promotions", async () => {
  const now = new Date("2026-12-10T12:00:00.000Z");
  const validCoupon = makeCoupon({
    code: "VALID",
    minPurchaseAmount: 100,
    maxDiscount: 15,
    usageLimit: 3,
    usageCount: 1
  });
  const coupons = [
    validCoupon,
    makeCoupon({ code: "INACTIVE", isActive: false }),
    makeCoupon({
      code: "EXPIRED",
      expiryDate: new Date("2026-12-09T23:59:59.999Z")
    }),
    makeCoupon({
      code: "UPCOMING",
      startDate: new Date("2026-12-11T00:00:00.000Z")
    }),
    makeCoupon({ code: "EXHAUSTED", usageLimit: 1, usageCount: 1 }),
    makeCoupon({ code: "MINIMUM", minPurchaseAmount: 200 }),
    makeCoupon({ code: "INVALID_VALUE", discountValue: 101 })
  ];

  await withCheckoutStubs(
    { products: [], batches: [], coupons },
    async () => {
      const available = await getAvailableCouponsForAmounts({
        subtotal: 150,
        eligibleAmount: 150,
        now
      });

      assert.deepEqual(
        available.map((coupon) => coupon.code),
        ["VALID"]
      );
      assert.equal(available[0].couponDiscountAmount, 15);
      assert.equal(available[0].minPurchaseAmount, 100);
      assert.equal(available[0].maxDiscount, 15);
    }
  );
});

test("fixed coupons cap discount at eligible subtotal and honor maximum discount", async () => {
  const coupon = makeCoupon({
    code: "FIXED50",
    discountType: "fixed",
    discountValue: 50,
    maxDiscount: 12
  });
  await withCheckoutStubs({ products: [], batches: [], coupons: [coupon] }, async () => {
    const result = await validateCouponForAmounts({
      code: coupon.code,
      subtotal: 100,
      eligibleAmount: 8,
      now: new Date("2026-12-10T12:00:00.000Z")
    });
    assert.equal(result.discountAmount, 8);

    const capped = await validateCouponForAmounts({
      code: coupon.code,
      subtotal: 100,
      eligibleAmount: 30,
      now: new Date("2026-12-10T12:00:00.000Z")
    });
    assert.equal(capped.discountAmount, 12);
  });
});

test("multi-line discount and mixed-rate tax totals reconcile to saved line amounts", () => {
  const firstProduct = makeProduct({
    _id: new mongoose.Types.ObjectId(),
    name: "Rice",
    sellingPrice: 19.99,
    gstRate: 5
  });
  const secondProduct = makeProduct({
    _id: new mongoose.Types.ObjectId(),
    name: "Cleaning liquid",
    sellingPrice: 7.25,
    gstRate: 18
  });
  const result = calculateSaleAmounts(
    [firstProduct, secondProduct],
    [
      { productId: firstProduct._id.toString(), quantity: 3 },
      { productId: secondProduct._id.toString(), quantity: 2 }
    ],
    { type: "fixed", value: 3.17 },
    TAX_TYPES.INTRASTATE
  );
  const sumCurrency = (values) =>
    Math.round((values.reduce((sum, value) => sum + value, 0) + Number.EPSILON) * 100) /
    100;

  assert.equal(sumCurrency(result.items.map((item) => item.lineSubtotal)), result.subtotal);
  assert.equal(sumCurrency(result.items.map((item) => item.lineDiscount)), result.totalDiscount);
  assert.equal(sumCurrency(result.items.map((item) => item.taxableAmount)), result.taxableAmount);
  assert.equal(
    sumCurrency(result.items.map((item) => item.taxBreakdown.totalTax)),
    result.taxTotal
  );
  assert.equal(sumCurrency(result.items.map((item) => item.lineTotal)), result.totalAmount);
  assert.deepEqual(
    result.taxBreakdown.map(({ taxRate, taxBreakdown }) => ({
      taxRate,
      tax: taxBreakdown.totalTax
    })),
    [
      { taxRate: 5, tax: result.items[0].taxBreakdown.totalTax },
      { taxRate: 18, tax: result.items[1].taxBreakdown.totalTax }
    ]
  );
  assert.equal(result.totalAmount, result.taxableAmount + result.taxTotal);
});

test("checkout deducts batches without expiry ordering and records the same-session movement", async () => {
  const product = makeProduct({ totalStock: 5 });
  const earlyBatch = makeBatch({
    productId: product._id,
    batchNo: "EARLY",
    quantity: 2,
    expiryDate: new Date("2027-01-01T00:00:00.000Z"),
    createdAt: new Date("2026-01-02T00:00:00.000Z")
  });
  const laterBatch = makeBatch({
    productId: product._id,
    batchNo: "LATE",
    quantity: 3,
    expiryDate: new Date("2027-02-01T00:00:00.000Z"),
    createdAt: new Date("2026-01-01T00:00:00.000Z")
  });
  const soldBy = new mongoose.Types.ObjectId();

  await withCheckoutStubs(
    { products: [product], batches: [laterBatch, earlyBatch] },
    async ({
      products,
      batches,
      customers,
      sales,
      movements,
      operationSessions,
      session
    }) => {
      const result = await checkoutSale({
        items: [{ productId: product._id.toString(), quantity: 3 }],
        soldBy,
        role: ROLES.CASHIER,
        idempotencyKey: "checkout-test-001"
      });

      assert.equal(result.idempotentReplay, false);
      assert.match(result.sale.saleNumber, /^SALE-\d{8}-0001$/);
      assert.equal(result.sale.customerName, "Walk-in Customer");
      assert.equal(result.sale.customerId, null);
      assert.equal(customers.length, 0);
      assert.equal(result.sale.totalAmount, 354);
      assert.equal(result.sale.paymentStatus, PAYMENT_STATUS.UNPAID);
      assert.equal(result.sale.payments.length, 0);
      assert.equal(sales.length, 1);
      assert.equal(products[0].totalStock, 2);
      assert.equal(batches.find((batch) => batch.batchNo === "EARLY").quantity, 2);
      assert.equal(batches.find((batch) => batch.batchNo === "LATE").quantity, 0);
      assert.equal(movements.length, 1);
      assert.equal(movements[0].movementType, "sale");
      assert.equal(movements[0].quantity, 3);
      assert.equal(movements[0].quantityDelta, -3);
      assert.equal(movements[0].previousStock, 5);
      assert.equal(movements[0].updatedStock, 2);
      assert.equal(movements[0].batchId.toString(), laterBatch._id.toString());
      assert.equal(movements[0].batchNo, "LATE");
      assert.equal(movements[0].referenceType, "Sale");
      assert.equal(movements[0].referenceId, result.sale.saleNumber);
      assert.ok(operationSessions.every((usedSession) => usedSession === session));
    }
  );
});

test("checkout rejects inactive products and insufficient stock without creating a sale", async () => {
  const product = makeProduct({ totalStock: 2 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 2 });
  const soldBy = new mongoose.Types.ObjectId();

  await withCheckoutStubs(
    { products: [{ ...product, isActive: false }], batches: [batch] },
    async ({ sales, movements }) => {
      await assert.rejects(
        checkoutSale({
          items: [{ productId: product._id.toString(), quantity: 1 }],
          soldBy,
          role: ROLES.CASHIER,
          idempotencyKey: "inactive-test-01"
        }),
        (error) => error.statusCode === 400 && /inactive/.test(error.message)
      );
      assert.equal(sales.length, 0);
      assert.equal(movements.length, 0);
    }
  );

  await withCheckoutStubs(
    { products: [product], batches: [batch] },
    async ({ sales, movements, products, batches }) => {
      await assert.rejects(
        checkoutSale({
          items: [{ productId: product._id.toString(), quantity: 3 }],
          soldBy,
          role: ROLES.CASHIER,
          idempotencyKey: "stock-test-0001"
        }),
        (error) => error.statusCode === 400 && /Insufficient stock/.test(error.message)
      );
      assert.equal(sales.length, 0);
      assert.equal(movements.length, 0);
      assert.equal(products[0].totalStock, 2);
      assert.equal(batches[0].quantity, 2);
    }
  );
});

test("checkout rejects expired batches even when product total stock includes them", async () => {
  const product = makeProduct({ totalStock: 3 });
  const expiredBatch = makeBatch({
    productId: product._id,
    batchNo: "EXPIRED",
    quantity: 3,
    expiryDate: new Date("2020-01-01T00:00:00.000Z")
  });

  await withCheckoutStubs(
    { products: [product], batches: [expiredBatch] },
    async ({ sales, movements, products, batches }) => {
      await assert.rejects(
        checkoutSale({
          items: [{ productId: product._id.toString(), quantity: 1 }],
          soldBy: new mongoose.Types.ObjectId(),
          role: ROLES.CASHIER,
          idempotencyKey: "expired-stock-01"
        }),
        (error) =>
          error.statusCode === 400 &&
          /Insufficient unexpired batch stock/.test(error.message)
      );
      assert.equal(sales.length, 0);
      assert.equal(movements.length, 0);
      assert.equal(products[0].totalStock, 3);
      assert.equal(batches[0].quantity, 3);
    }
  );
});

test("checkout rejects product and batch stock mismatches before creating a sale", async () => {
  const product = makeProduct({ totalStock: 5 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 4 });

  await withCheckoutStubs(
    { products: [product], batches: [batch] },
    async ({ sales, movements, products, batches }) => {
      await assert.rejects(
        checkoutSale({
          items: [{ productId: product._id.toString(), quantity: 1 }],
          soldBy: new mongoose.Types.ObjectId(),
          role: ROLES.CASHIER,
          idempotencyKey: "stock-mismatch-01"
        }),
        (error) => error.statusCode === 409 && /do not match product stock/.test(error.message)
      );
      assert.equal(sales.length, 0);
      assert.equal(movements.length, 0);
      assert.equal(products[0].totalStock, 5);
      assert.equal(batches[0].quantity, 4);
    }
  );
});

test("checkout rejects an unknown product before creating sale or movement records", async () => {
  const productId = new mongoose.Types.ObjectId();
  await withCheckoutStubs(
    { products: [], batches: [] },
    async ({ sales, movements }) => {
      await assert.rejects(
        checkoutSale({
          items: [{ productId: productId.toString(), quantity: 1 }],
          soldBy: new mongoose.Types.ObjectId(),
          role: ROLES.CASHIER,
          idempotencyKey: "unknown-product-01"
        }),
        (error) => error.statusCode === 400 && /does not exist/.test(error.message)
      );
      assert.equal(sales.length, 0);
      assert.equal(movements.length, 0);
    }
  );
});

test("repeated checkout identifiers return the original sale without deducting twice", async () => {
  const product = makeProduct({ totalStock: 2 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 2 });
  const soldBy = new mongoose.Types.ObjectId();

  await withCheckoutStubs(
    { products: [product], batches: [batch] },
    async ({ products, sales, movements }) => {
      const request = {
        items: [{ productId: product._id.toString(), quantity: 1 }],
        soldBy,
        role: ROLES.CASHIER,
        idempotencyKey: "repeat-test-0001"
      };
      const first = await checkoutSale(request);
      const replay = await checkoutSale(request);
      assert.equal(first.idempotentReplay, false);
      assert.equal(replay.idempotentReplay, true);
      assert.equal(replay.sale.saleNumber, first.sale.saleNumber);
      assert.equal(sales.length, 1);
      assert.equal(movements.length, 1);
      assert.equal(products[0].totalStock, 1);
      await assert.rejects(
        checkoutSale({
          ...request,
          items: [{ productId: product._id.toString(), quantity: 2 }]
        }),
        (error) => error.statusCode === 409
      );
      assert.equal(sales.length, 1);
      assert.equal(movements.length, 1);
      assert.equal(products[0].totalStock, 1);
    }
  );
});

test("coupon checkout snapshots the promotion and counts usage once across idempotent retry", async () => {
  const product = makeProduct({ totalStock: 3 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 3 });
  const coupon = makeCoupon({
    minPurchaseAmount: 200,
    maxDiscount: 15,
    usageLimit: 1
  });
  const soldBy = new mongoose.Types.ObjectId();

  await withCheckoutStubs(
    { products: [product], batches: [batch], coupons: [coupon] },
    async ({
      coupons,
      couponRedemptions,
      sales,
      operationSessions,
      session
    }) => {
      const request = {
        items: [{ productId: product._id.toString(), quantity: 2 }],
        discount: { type: "fixed", value: 20 },
        couponCode: coupon.code,
        soldBy,
        role: ROLES.ADMIN,
        idempotencyKey: "coupon-checkout-01"
      };
      const first = await checkoutSale(request);
      const replay = await checkoutSale(request);

      assert.equal(first.idempotentReplay, false);
      assert.equal(replay.idempotentReplay, true);
      assert.equal(first.sale.coupon.code, "SAVE10");
      assert.equal(first.sale.coupon.discountAmount, 15);
      assert.equal(first.sale.discount.amount, 20);
      assert.equal(first.sale.totalDiscount, 35);
      assert.equal(first.sale.totalAmount, 194.7);
      assert.equal(coupons[0].usageCount, 1);
      assert.equal(couponRedemptions.length, 1);
      assert.equal(couponRedemptions[0].couponCode, coupon.code);
      assert.equal(couponRedemptions[0].saleNumber, first.sale.saleNumber);
      assert.equal(couponRedemptions[0].discountAmount, 15);
      assert.equal(couponRedemptions[0].subtotal, 200);
      assert.equal(couponRedemptions[0].cashierName, "Cashier");
      assert.equal(sales.length, 1);
      assert.ok(operationSessions.every((usedSession) => usedSession === session));
      await assert.rejects(
        checkoutSale({ ...request, couponCode: "OTHER" }),
        (error) => error.statusCode === 409
      );

      await assert.rejects(
        checkoutSale({
          ...request,
          items: [{ productId: product._id.toString(), quantity: 1 }],
          idempotencyKey: "coupon-checkout-02"
        }),
        (error) => error.statusCode === 400 && /usage limit/.test(error.message)
      );
      assert.equal(coupons[0].usageCount, 1);
      assert.equal(couponRedemptions.length, 1);
      assert.equal(sales.length, 1);
    }
  );
});

test("concurrent checkout attempts cannot exceed a coupon usage limit", async () => {
  const product = makeProduct({ totalStock: 2 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 2 });
  const coupon = makeCoupon({ usageLimit: 1 });

  await withCheckoutStubs(
    { products: [product], batches: [batch], coupons: [coupon] },
    async ({ coupons, couponRedemptions, sales }) => {
      const request = (idempotencyKey) =>
        checkoutSale({
          items: [{ productId: product._id.toString(), quantity: 1 }],
          couponCode: coupon.code,
          soldBy: new mongoose.Types.ObjectId(),
          role: ROLES.CASHIER,
          idempotencyKey
        });
      const outcomes = await Promise.allSettled([
        request("coupon-race-0001"),
        request("coupon-race-0002")
      ]);
      assert.equal(outcomes.filter((outcome) => outcome.status === "fulfilled").length, 1);
      assert.equal(outcomes.filter((outcome) => outcome.status === "rejected").length, 1);
      assert.equal(coupons[0].usageCount, 1);
      assert.equal(couponRedemptions.length, 1);
      assert.equal(sales.length, 1);
    }
  );
});

test("coupon usage increment rolls back when checkout fails before commit", async () => {
  const product = makeProduct({ totalStock: 1 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 1 });
  const coupon = makeCoupon();

  await withCheckoutStubs(
    {
      products: [product],
      batches: [batch],
      coupons: [coupon],
      failMovement: true
    },
    async ({ coupons, couponRedemptions, sales, products, batches }) => {
      await assert.rejects(
        checkoutSale({
          items: [{ productId: product._id.toString(), quantity: 1 }],
          couponCode: coupon.code,
          soldBy: new mongoose.Types.ObjectId(),
          role: ROLES.CASHIER,
          idempotencyKey: "coupon-rollback-01"
        }),
        /Stock movement write failed/
      );
      assert.equal(coupons[0].usageCount, 0);
      assert.equal(couponRedemptions.length, 0);
      assert.equal(sales.length, 0);
      assert.equal(products[0].totalStock, 1);
      assert.equal(batches[0].quantity, 1);
    }
  );
});

test("concurrent checkout requests with the same key create one sale and deduct once", async () => {
  const product = makeProduct({ totalStock: 2 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 2 });
  const soldBy = new mongoose.Types.ObjectId();

  await withCheckoutStubs(
    { products: [product], batches: [batch] },
    async ({ products, sales, movements }) => {
      const request = {
        items: [{ productId: product._id.toString(), quantity: 1 }],
        soldBy,
        role: ROLES.CASHIER,
        idempotencyKey: "concurrent-test-01"
      };
      const results = await Promise.all([
        checkoutSale(request),
        checkoutSale(request)
      ]);
      assert.equal(results.filter((result) => !result.idempotentReplay).length, 1);
      assert.equal(results.filter((result) => result.idempotentReplay).length, 1);
      assert.equal(sales.length, 1);
      assert.equal(movements.length, 1);
      assert.equal(products[0].totalStock, 1);
    }
  );
});

test("cashiers cannot apply discounts", async () => {
  const product = makeProduct({ totalStock: 2 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 2 });

  await withCheckoutStubs(
    { products: [product], batches: [batch] },
    async ({ sales, movements }) => {
      await assert.rejects(
        checkoutSale({
          items: [{ productId: product._id.toString(), quantity: 1 }],
          discount: { type: "percentage", value: 10 },
          soldBy: new mongoose.Types.ObjectId(),
          role: ROLES.CASHIER,
          idempotencyKey: "discount-test-01"
        }),
        (error) => error.statusCode === 403
      );
      assert.equal(sales.length, 0);
      assert.equal(movements.length, 0);
    }
  );
});

test("checkout fails safely when MongoDB transactions are unavailable", async () => {
  const product = makeProduct({ totalStock: 2 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 2 });

  await withCheckoutStubs(
    { products: [product], batches: [batch], transactionSupported: false },
    async ({ sales, movements, products, batches }) => {
      await assert.rejects(
        checkoutSale({
          items: [{ productId: product._id.toString(), quantity: 1 }],
          soldBy: new mongoose.Types.ObjectId(),
          role: ROLES.CASHIER,
          idempotencyKey: "transaction-test-01"
        }),
        (error) =>
          error.statusCode === 503 &&
          /transaction-capable MongoDB deployment/.test(error.message)
      );
      assert.equal(sales.length, 0);
      assert.equal(movements.length, 0);
      assert.equal(products[0].totalStock, 2);
      assert.equal(batches[0].quantity, 2);
    }
  );
});

test("transaction rollback keeps sale, batch, product, and movement data unchanged after a write failure", async () => {
  const product = makeProduct({ totalStock: 2 });
  const coupon = makeCoupon({ code: "ROLLBACK10" });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 2 });
  const io = initSocket(http.createServer());
  const dashboardEmissions = [];
  const originalTo = io.to.bind(io);
  io.to = (rooms) => ({
    emit: (eventName, payload) => {
      dashboardEmissions.push({ rooms, eventName, payload });
    }
  });

  try {
    await withCheckoutStubs(
      {
        products: [product],
        batches: [batch],
        coupons: [coupon],
        failMovement: true
      },
      async ({ sales, movements, products, batches, coupons, couponRedemptions }) => {
        await assert.rejects(
          checkoutSale({
            items: [{ productId: product._id.toString(), quantity: 1 }],
            couponCode: coupon.code,
            soldBy: new mongoose.Types.ObjectId(),
            role: ROLES.CASHIER,
            idempotencyKey: "movement-failure-01"
          }),
          /Stock movement write failed/
        );
        assert.equal(sales.length, 0);
        assert.equal(movements.length, 0);
        assert.equal(products[0].totalStock, 2);
        assert.equal(batches[0].quantity, 2);
        assert.equal(coupons[0].usageCount, 0);
        assert.equal(couponRedemptions.length, 0);
      }
    );
    assert.deepEqual(dashboardEmissions, []);
  } finally {
    io.to = originalTo;
    await new Promise((resolve) => io.close(resolve));
  }
});

test("sales checkout route requires authentication and POS role authorization", async () => {
  env.jwtSecret = "test_only_jwt_secret_for_sales_tests";
  const unauthorizedToken = jwt.sign(
    { sub: "507f1f77bcf86cd799439041" },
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
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/sales/checkout`;

  try {
    assert.equal((await fetch(baseUrl, { method: "POST" })).status, 401);
    assert.equal(
      (
        await fetch(baseUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${unauthorizedToken}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ items: [] })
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
      Object.defineProperty(mongoose.connection, "readyState", readyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("cashiers cannot manage coupons", async () => {
  env.jwtSecret = "test_only_jwt_secret_for_coupon_tests";
  const cashierToken = jwt.sign(
    { sub: "507f1f77bcf86cd799439041" },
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
    role: ROLES.CASHIER,
    isActive: true
  });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/coupons`;

  try {
    const response = await fetch(baseUrl, {
      headers: { Authorization: `Bearer ${cashierToken}` }
    });
    assert.equal(response.status, 403);

    const availableResponse = await fetch(`${baseUrl}/available`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cashierToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({})
    });
    assert.equal(availableResponse.status, 400);

    const historyResponse = await fetch(`${baseUrl}/redemptions`, {
      headers: { Authorization: `Bearer ${cashierToken}` }
    });
    assert.equal(historyResponse.status, 403);

    const analyticsResponse = await fetch(`${baseUrl}/redemptions/analytics`, {
      headers: { Authorization: `Bearer ${cashierToken}` }
    });
    assert.equal(analyticsResponse.status, 403);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
    User.findById = originalFindById;
    if (readyStateDescriptor) {
      Object.defineProperty(mongoose.connection, "readyState", readyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("checkout accepts optional walk-in customer name, 10-digit mobile, and order notes", async () => {
  const product = makeProduct({ totalStock: 4 });
  const batch = makeBatch({ productId: product._id, batchNo: "ONLY", quantity: 4 });
  const soldBy = new mongoose.Types.ObjectId();

  assert.equal(
    checkoutRequestSchema.safeParse({
      items: [{ productId: product._id.toString(), quantity: 1 }],
      customerName: "Asha",
      customerMobile: "9876543210",
      notes: "Pack separately"
    }).success,
    true
  );
  assert.equal(
    checkoutRequestSchema.safeParse({
      items: [{ productId: product._id.toString(), quantity: 1 }],
      customerMobile: "12345"
    }).success,
    false
  );

  await withCheckoutStubs(
    { products: [product], batches: [batch] },
    async () => {
      const first = await checkoutSale({
        items: [{ productId: product._id.toString(), quantity: 1 }],
        customerName: "Asha",
        customerMobile: "9876543210",
        notes: "Pack separately",
        soldBy,
        role: ROLES.CASHIER,
        idempotencyKey: "customer-meta-01"
      });

      assert.equal(first.sale.customerName, "Asha");
      assert.equal(first.sale.customerMobile, "9876543210");
      assert.equal(first.sale.notes, "Pack separately");
      assert.equal(first.sale.paymentStatus, PAYMENT_STATUS.UNPAID);

      const replay = await checkoutSale({
        items: [{ productId: product._id.toString(), quantity: 1 }],
        customerName: "Asha",
        customerMobile: "9876543210",
        notes: "Pack separately",
        soldBy,
        role: ROLES.CASHIER,
        idempotencyKey: "customer-meta-01"
      });
      assert.equal(replay.idempotentReplay, true);

      await assert.rejects(
        checkoutSale({
          items: [{ productId: product._id.toString(), quantity: 1 }],
          customerName: "Different Customer",
          soldBy,
          role: ROLES.CASHIER,
          idempotencyKey: "customer-meta-01"
        }),
        (error) => error.statusCode === 409
      );
    }
  );
});
