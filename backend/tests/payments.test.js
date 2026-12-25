import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import mongoose from "mongoose";
import { Payment } from "../src/models/Payment.js";
import { PaymentRefund } from "../src/models/PaymentRefund.js";
import { PaymentWebhookEvent } from "../src/models/PaymentWebhookEvent.js";
import { Product } from "../src/models/Product.js";
import { Sale } from "../src/models/Sale.js";
import { SalesReturn } from "../src/models/SalesReturn.js";
import { ROLES } from "../src/constants/roles.js";
import { env } from "../src/config/env.js";
import {
  approveSalesReturnRefund,
  createRazorpayOrder,
  handleRazorpayWebhook,
  recoverRazorpayCheckout,
  runPaymentReconciliation,
  verifyRazorpayPayment,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature
} from "../src/services/payments.service.js";
import { getCheckoutQuote } from "../src/services/sales.service.js";
import { checkoutRequestSchema } from "../src/validators/sale.validator.js";

const query = (read) => {
  const result = {
    select: () => result,
    session: () => result,
    sort: () => result,
    limit: () => result,
    lean: async () => read()
  };
  return result;
};

const withPaymentModelStubs = async (
  { payment, payments = [], salesReturn, refunds = [] },
  callback
) => {
  const paymentRecords = payments.length ? payments : payment ? [payment] : [];
  const findPaymentById = (id) =>
    paymentRecords.find((record) => String(record._id) === String(id));
  const originalMethods = {
    paymentFind: Payment.find,
    paymentFindById: Payment.findById,
    paymentFindOne: Payment.findOne,
    paymentFindOneAndUpdate: Payment.findOneAndUpdate,
    paymentUpdateOne: Payment.updateOne,
    refundCreate: PaymentRefund.create,
    refundFind: PaymentRefund.find,
    refundFindById: PaymentRefund.findById,
    refundFindOne: PaymentRefund.findOne,
    refundFindOneAndUpdate: PaymentRefund.findOneAndUpdate,
    saleFindById: Sale.findById,
    returnFindById: SalesReturn.findById,
    returnUpdateOne: SalesReturn.updateOne,
    startSession: mongoose.startSession
  };
  const refundRecords = new Map(
    refunds.map((refund) => [refund.referenceKey, { ...refund }])
  );
  const findRefundById = (id) =>
    [...refundRecords.values()].find(
      (refund) => String(refund._id) === String(id)
    );
  const matchesStatus = (actual, expected) =>
    typeof expected === "string"
      ? actual === expected
      : expected?.$in
        ? expected.$in.includes(actual)
        : true;

  Payment.find = (filter = {}) =>
    query(() =>
      paymentRecords
        .filter((record) => matchesStatus(record.status, filter.status))
        .filter(
          (record) =>
            filter.paymentMethod === undefined ||
            record.paymentMethod === filter.paymentMethod
        )
        .filter(
          (record) =>
            filter.saleId === undefined ||
            String(record.saleId || "") === String(filter.saleId || "")
        )
        .filter((record) => {
          if (!filter.$or) return true;
          return filter.$or.some((condition) => {
            if (condition.nextReconciliationAt === null) {
              return !record.nextReconciliationAt;
            }
            return (
              condition.nextReconciliationAt?.$lte &&
              (!record.nextReconciliationAt ||
                record.nextReconciliationAt <=
                  condition.nextReconciliationAt.$lte)
            );
          });
        })
        .map((refund) => ({ ...refund }))
    );
  Payment.findById = (id) => query(() => {
    const record = findPaymentById(id);
    return record ? { ...record } : null;
  });
  Payment.findOne = (filter = {}) =>
    query(() => {
      const record = paymentRecords.find(
        (item) =>
          (!filter._id || String(item._id) === String(filter._id)) &&
          (!filter.createdBy ||
            String(item.createdBy) === String(filter.createdBy)) &&
          (!filter.idempotencyKey ||
            item.idempotencyKey === filter.idempotencyKey)
      );
      return record ? { ...record } : null;
    });
  Payment.findOneAndUpdate = (filter, update) =>
    query(() => {
      const record = findPaymentById(filter._id);
      if (!record || !matchesStatus(record.status, filter.status)) {
        return null;
      }
      if (
        filter.saleId === null &&
        record.saleId
      ) {
        return null;
      }
      Object.assign(record, update.$set || {});
      for (const key of Object.keys(update.$unset || {})) delete record[key];
      return { ...record };
    });
  Payment.updateOne = async (filter, update) => {
    const record = findPaymentById(filter._id);
    if (!record) {
      return { modifiedCount: 0 };
    }
    if (update.$inc?.refundsInFlightPaise) {
      record.refundsInFlightPaise =
        (record.refundsInFlightPaise || 0) +
        update.$inc.refundsInFlightPaise;
    }
    if (update.$inc?.refundedAmountPaise) {
      record.refundedAmountPaise =
        (record.refundedAmountPaise || 0) + update.$inc.refundedAmountPaise;
    }
    if (
      update.$push?.refunds &&
      !record.refunds?.some(
        (refund) =>
          refund.referenceKey === update.$push.refunds.referenceKey
      )
    ) {
      record.refunds ||= [];
      record.refunds.push(update.$push.refunds);
    }
    if (update.$set) {
      for (const [key, value] of Object.entries(update.$set)) {
        if (key.startsWith("refunds.$.")) {
          const current = record.refunds?.find(
            (refund) =>
              refund.referenceKey === filter["refunds.referenceKey"]
          );
          if (current) current[key.slice("refunds.$.".length)] = value;
        } else {
          record[key] = value;
        }
      }
    }
    if (update.$unset) {
      for (const key of Object.keys(update.$unset)) delete record[key];
    }
    return { modifiedCount: 1 };
  };

  PaymentRefund.findOne = (filter = {}) =>
    query(() => {
      const refund = [...refundRecords.values()].find(
        (item) =>
          (!filter.razorpayRefundId ||
            item.razorpayRefundId === filter.razorpayRefundId) &&
          (!filter.referenceKey ||
            (typeof filter.referenceKey === "string"
              ? item.referenceKey === filter.referenceKey
              : filter.referenceKey.$in?.includes(item.referenceKey))) &&
          (!filter.paymentId ||
            String(item.paymentId) === String(filter.paymentId))
      );
      return refund ? { ...refund } : null;
    });
  PaymentRefund.create = async (data) => {
    if (refundRecords.has(data.referenceKey)) {
      const error = new Error("duplicate refund");
      error.code = 11000;
      throw error;
    }
    const refund = {
      _id: new mongoose.Types.ObjectId(),
      providerAttempt: 0,
      providerState: "reserving",
      reservationActive: false,
      ...data
    };
    refundRecords.set(refund.referenceKey, refund);
    return { toObject: () => ({ ...refund }) };
  };
  PaymentRefund.findById = (id) => query(() => {
    const refund = findRefundById(id);
    return refund ? { ...refund } : null;
  });
  PaymentRefund.findOneAndUpdate = (filter, update) =>
    query(() => {
      const refund = filter._id
        ? findRefundById(filter._id)
        : refundRecords.get(filter.referenceKey);
      const dateConditions = filter.$and || [];
      const reconciliationDue = dateConditions.find((condition) =>
        condition.$or?.some((part) =>
          Object.prototype.hasOwnProperty.call(part, "nextReconcileAt")
        )
      );
      const leaseAvailable = dateConditions.find((condition) =>
        condition.$or?.some((part) =>
          Object.prototype.hasOwnProperty.call(part, "reconciliationLeaseUntil")
        )
      );
      const nextReconcileLimit = reconciliationDue?.$or?.find(
        (part) => part.nextReconcileAt?.$lte
      )?.nextReconcileAt?.$lte;
      const leaseLimit = leaseAvailable?.$or?.find(
        (part) => part.reconciliationLeaseUntil?.$lte
      )?.reconciliationLeaseUntil?.$lte;
      if (
        !refund ||
        !matchesStatus(refund.status, filter.status) ||
        (filter.reservationActive !== undefined &&
          refund.reservationActive !== filter.reservationActive) ||
        (reconciliationDue &&
          refund.nextReconcileAt &&
          nextReconcileLimit &&
          refund.nextReconcileAt > nextReconcileLimit) ||
        (leaseAvailable &&
          refund.reconciliationLeaseUntil &&
          leaseLimit &&
          refund.reconciliationLeaseUntil > leaseLimit) ||
        (filter.nextReconcileAt?.$lte &&
          refund.nextReconcileAt > filter.nextReconcileAt.$lte) ||
        (filter.reconciliationLeaseUntil?.$lte &&
          refund.reconciliationLeaseUntil > filter.reconciliationLeaseUntil.$lte)
      ) {
        return null;
      }
      Object.assign(refund, update.$set || {});
      for (const [key, amount] of Object.entries(update.$inc || {})) {
        refund[key] = (refund[key] || 0) + amount;
      }
      return { ...refund };
    });
  PaymentRefund.find = (filter) =>
    query(() =>
      [...refundRecords.values()]
        .filter((refund) => matchesStatus(refund.status, filter.status))
        .filter(
          (refund) =>
            !filter.referenceKey ||
            (filter.referenceKey instanceof RegExp &&
              filter.referenceKey.test(refund.referenceKey))
        )
        .filter(
          (refund) =>
            !filter.reservationActive ||
            refund.reservationActive === filter.reservationActive
        )
        .filter(
          (refund) =>
            !filter.$and ||
            refund.nextReconcileAt === null ||
            refund.nextReconcileAt <= new Date()
        )
        .filter(
          (refund) =>
            !filter.nextAutomaticRetryAt?.$lte ||
            !refund.nextAutomaticRetryAt ||
            refund.nextAutomaticRetryAt <= filter.nextAutomaticRetryAt.$lte
        )
        .filter(
          (refund) =>
            !filter.providerAttempt?.$lt ||
            refund.providerAttempt < filter.providerAttempt.$lt
        )
        .filter(
          (refund) =>
            !filter.$or ||
            filter.$or.some((condition) => {
              const [field, expected] = Object.entries(condition)[0] || [];
              if (!field) return false;
              if (expected === null) return !refund[field];
              return (
                expected?.$lte &&
                (!refund[field] || refund[field] <= expected.$lte)
              );
            })
        )
        .map((refund) => ({ ...refund }))
    );

  Sale.findById = () =>
    query(() => ({
      _id: payment?.saleId,
      payments: [{ mode: "razorpay" }]
    }));
  SalesReturn.findById = () =>
    query(() => (salesReturn ? { ...salesReturn } : null));
  SalesReturn.updateOne = async (_filter, update) => {
    if (!salesReturn) return { modifiedCount: 0 };
    Object.assign(salesReturn, update.$set || {});
    return { modifiedCount: 1 };
  };
  mongoose.startSession = async () => ({
    withTransaction: async (run) => run(),
    endSession: async () => {}
  });

  try {
    await callback({ refundRecords });
  } finally {
    Payment.find = originalMethods.paymentFind;
    Payment.findById = originalMethods.paymentFindById;
    Payment.findOne = originalMethods.paymentFindOne;
    Payment.findOneAndUpdate = originalMethods.paymentFindOneAndUpdate;
    Payment.updateOne = originalMethods.paymentUpdateOne;
    PaymentRefund.create = originalMethods.refundCreate;
    PaymentRefund.find = originalMethods.refundFind;
    PaymentRefund.findById = originalMethods.refundFindById;
    PaymentRefund.findOne = originalMethods.refundFindOne;
    PaymentRefund.findOneAndUpdate = originalMethods.refundFindOneAndUpdate;
    Sale.findById = originalMethods.saleFindById;
    SalesReturn.findById = originalMethods.returnFindById;
    SalesReturn.updateOne = originalMethods.returnUpdateOne;
    mongoose.startSession = originalMethods.startSession;
  }
};

test("Razorpay payment signatures require the exact order and payment IDs", () => {
  const secret = "test-key-secret";
  const orderId = "order_test_123";
  const paymentId = "pay_test_456";
  const signature = createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  assert.equal(
    verifyRazorpayPaymentSignature({ orderId, paymentId, signature, secret }),
    true
  );
  assert.equal(
    verifyRazorpayPaymentSignature({
      orderId,
      paymentId: "pay_test_other",
      signature,
      secret
    }),
    false
  );
  assert.equal(
    verifyRazorpayPaymentSignature({
      orderId,
      paymentId,
      signature: "not-a-signature",
      secret
    }),
    false
  );
});

test("Razorpay webhook signatures are tied to the exact raw request body", () => {
  const secret = "test-webhook-secret";
  const body = Buffer.from('{"event":"payment.captured"}');
  const signature = createHmac("sha256", secret).update(body).digest("hex");

  assert.equal(
    verifyRazorpayWebhookSignature({ rawBody: body, signature, secret }),
    true
  );
  assert.equal(
    verifyRazorpayWebhookSignature({
      rawBody: Buffer.from('{"event":"payment.failed"}'),
      signature,
      secret
    }),
    false
  );
  assert.equal(
    verifyRazorpayWebhookSignature({
      rawBody: JSON.parse(body.toString()),
      signature,
      secret
    }),
    false
  );
});

test("Payment records validate and omit the checkout snapshot from public JSON", async () => {
  const payment = new Payment({
    internalOrderId: "SMorder123456",
    createdBy: new mongoose.Types.ObjectId(),
    actorName: "Cashier",
    actorRole: ROLES.CASHIER,
    paymentMethod: "razorpay",
    amount: 125.5,
    amountPaise: 12550,
    currency: "INR",
    idempotencyKey: "checkout-test-key",
    requestFingerprint: "a".repeat(64),
    checkoutSnapshot: {
      items: [{ productId: "507f1f77bcf86cd799439011", quantity: 1 }],
      couponCode: "SAVE10",
      customerName: "Test customer"
    }
  });

  await payment.validate();
  const json = payment.toJSON();
  assert.equal(json.status, "pending");
  assert.equal("checkoutSnapshot" in json, false);
  assert.equal("idempotencyKey" in json, false);
  assert.equal("requestFingerprint" in json, false);
});

test("Razorpay checkout quotes use saved server product prices and reject client totals", async () => {
  const productId = new mongoose.Types.ObjectId();
  const product = {
    _id: productId,
    name: "Test Product",
    sellingPrice: 100,
    gstRate: 18,
    isActive: true
  };
  const originalFind = Product.find;
  const readyState = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  Product.find = () => ({ lean: async () => [product] });
  try {
    const quote = await getCheckoutQuote({
      items: [{ productId: productId.toString(), quantity: 2 }],
      role: ROLES.CASHIER
    });
    assert.equal(quote.amount, 236);
    assert.equal(quote.amountPaise, 23600);
    assert.equal(
      checkoutRequestSchema.safeParse({
        items: [{ productId: productId.toString(), quantity: 2 }],
        amount: 1
      }).success,
      false
    );
  } finally {
    Product.find = originalFind;
    if (readyState) {
      Object.defineProperty(mongoose.connection, "readyState", readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("atomic order claims prevent concurrent provider orders and recover create timeouts", async () => {
  const productId = new mongoose.Types.ObjectId();
  const actorId = new mongoose.Types.ObjectId();
  const product = {
    _id: productId,
    name: "Order Claim Product",
    sellingPrice: 100,
    gstRate: 0,
    isActive: true
  };
  const originalMethods = {
    productFind: Product.find,
    paymentCreate: Payment.create,
    paymentFindOne: Payment.findOne,
    paymentFindById: Payment.findById,
    paymentFindOneAndUpdate: Payment.findOneAndUpdate,
    paymentUpdateOne: Payment.updateOne
  };
  const readyState = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const records = new Map();
  const orders = [];
  let createCalls = 0;
  let signalCreateStarted;
  const createStarted = new Promise((resolve) => {
    signalCreateStarted = resolve;
  });
  let resolveFirstOrder;
  const firstOrderResult = new Promise((resolve) => {
    resolveFirstOrder = resolve;
  });

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  Product.find = () => ({ lean: async () => [product] });
  Payment.findOne = (filter) =>
    query(() =>
      [...records.values()].find(
        (record) =>
          String(record.createdBy) === String(filter.createdBy) &&
          record.idempotencyKey === filter.idempotencyKey
      ) || null
    );
  Payment.create = async (data) => {
    const key = `${data.createdBy}:${data.idempotencyKey}`;
    if (records.has(key)) {
      const error = new Error("duplicate payment attempt");
      error.code = 11000;
      throw error;
    }
    const record = {
      _id: new mongoose.Types.ObjectId(),
      ...data,
      toObject() {
        const { toObject, ...plain } = this;
        return plain;
      }
    };
    records.set(key, record);
    return record;
  };
  Payment.findById = (id) =>
    query(() =>
      [...records.values()].find(
        (record) => String(record._id) === String(id)
      ) || null
    );
  Payment.findOneAndUpdate = (filter, update) =>
    query(() => {
      const record = [...records.values()].find(
        (item) => String(item._id) === String(filter._id)
      );
      if (
        !record ||
        (filter.orderCreationClaimId &&
          record.orderCreationClaimId !== filter.orderCreationClaimId) ||
        (filter.razorpayOrderId?.$in &&
          record.razorpayOrderId &&
          !filter.razorpayOrderId.$in.includes(record.razorpayOrderId)) ||
        (filter.$and &&
          record.orderCreationLeaseUntil &&
          record.orderCreationLeaseUntil > new Date())
      ) {
        return null;
      }
      Object.assign(record, update.$set || {});
      for (const key of Object.keys(update.$unset || {})) delete record[key];
      return { ...record };
    });
  Payment.updateOne = async (filter, update) => {
    const record = [...records.values()].find(
      (item) => String(item._id) === String(filter._id)
    );
    if (!record) return { modifiedCount: 0 };
    Object.assign(record, update.$set || {});
    for (const key of Object.keys(update.$unset || {})) delete record[key];
    return { modifiedCount: 1 };
  };

  const gatewayFactory = () => ({
    orders: {
      all: async ({ receipt }) => ({
        items: orders.filter((order) => order.receipt === receipt)
      }),
      create: async (request) => {
        createCalls += 1;
        if (createCalls === 1) {
          signalCreateStarted();
          return firstOrderResult;
        }
        const order = {
          id: "order_test_timeout_recovered",
          ...request
        };
        orders.push(order);
        throw new Error("simulated lost create response");
      },
      fetch: async (id) => orders.find((order) => order.id === id)
    }
  });
  const checkout = {
    items: [{ productId: String(productId), quantity: 1 }]
  };
  const options = {
    checkout,
    createdBy: actorId,
    actorName: "Cashier",
    role: ROLES.CASHIER,
    gatewayFactory
  };

  try {
    const firstRequest = createRazorpayOrder({
      ...options,
      idempotencyKey: "order-claim-concurrency"
    });
    await createStarted;
    await assert.rejects(
      createRazorpayOrder({
        ...options,
        idempotencyKey: "order-claim-concurrency"
      }),
      (error) => error.statusCode === 409
    );
    const firstRecord = [...records.values()].find(
      (record) => record.idempotencyKey === "order-claim-concurrency"
    );
    const firstOrder = {
      id: "order_test_claimed_once",
      receipt: firstRecord.internalOrderId,
      amount: firstRecord.amountPaise,
      currency: firstRecord.currency
    };
    orders.push(firstOrder);
    resolveFirstOrder(firstOrder);
    const firstResult = await firstRequest;
    assert.equal(firstResult.orderId, firstOrder.id);
    assert.equal(createCalls, 1);

    const timeoutResult = await createRazorpayOrder({
      ...options,
      idempotencyKey: "order-claim-timeout"
    });
    assert.equal(timeoutResult.orderId, "order_test_timeout_recovered");
    assert.equal(createCalls, 2);
  } finally {
    Product.find = originalMethods.productFind;
    Payment.create = originalMethods.paymentCreate;
    Payment.findOne = originalMethods.paymentFindOne;
    Payment.findById = originalMethods.paymentFindById;
    Payment.findOneAndUpdate = originalMethods.paymentFindOneAndUpdate;
    Payment.updateOne = originalMethods.paymentUpdateOne;
    if (readyState) {
      Object.defineProperty(mongoose.connection, "readyState", readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("simultaneous refund retries make one provider request and reserve once", async () => {
  const paymentId = new mongoose.Types.ObjectId();
  const returnId = new mongoose.Types.ObjectId();
  const payment = {
    _id: paymentId,
    saleId: new mongoose.Types.ObjectId(),
    razorpayPaymentId: "pay_test_refund_race",
    amount: 100,
    amountPaise: 10000,
    currency: "INR",
    status: "captured",
    refundedAmountPaise: 0,
    refundsInFlightPaise: 0,
    refunds: []
  };
  const salesReturn = {
    _id: returnId,
    saleId: payment.saleId,
    returnNumber: "RETURN-TEST-1",
    refundAmount: 50,
    refundStatus: "processing",
    refundApprovedAt: new Date()
  };
  const referenceKey = `return:${returnId}`;
  const existingRefund = {
    _id: new mongoose.Types.ObjectId(),
    referenceKey,
    paymentId,
    saleId: payment.saleId,
    salesReturnId: returnId,
    returnNumber: salesReturn.returnNumber,
    amount: 50,
    amountPaise: 5000,
    currency: "INR",
    status: "failed",
    providerAttempt: 1,
    providerState: "confirmed",
    providerIdempotencyKey: "prior-refund-key",
    reservationActive: false
  };
  const capturedKeys = [];
  let providerCalls = 0;
  const gatewayFactory = () => ({
    api: { rq: { defaults: { headers: { common: {} } } } },
    payments: {
      refund: async (_paymentId, request) => {
        providerCalls += 1;
        capturedKeys.push(
          gatewayFactoryInstance.api.rq.defaults.headers.common[
            "X-Refund-Idempotency"
          ]
        );
        return {
          id: "rfnd_test_pending",
          payment_id: payment.razorpayPaymentId,
          amount: request.amount,
          currency: "INR",
          status: "pending",
          notes: request.notes
        };
      },
      fetchMultipleRefund: async () => ({ items: [] }),
      fetchRefund: async () => null
    }
  });
  let gatewayFactoryInstance;
  const factory = () => {
    gatewayFactoryInstance = gatewayFactory();
    return gatewayFactoryInstance;
  };

  await withPaymentModelStubs(
    { payment, salesReturn, refunds: [existingRefund] },
    async ({ refundRecords }) => {
      const actor = {
        _id: new mongoose.Types.ObjectId(),
        name: "Manager",
        role: ROLES.STORE_MANAGER
      };
      await Promise.all([
        approveSalesReturnRefund({
          returnId,
          actor,
          gatewayFactory: factory
        }),
        approveSalesReturnRefund({
          returnId,
          actor: { ...actor, _id: new mongoose.Types.ObjectId() },
          gatewayFactory: factory
        })
      ]);

      assert.equal(providerCalls, 1);
      assert.equal(payment.refundsInFlightPaise, 5000);
      const savedRefund = refundRecords.get(referenceKey);
      assert.equal(savedRefund.providerAttempt, 2);
      assert.notEqual(savedRefund.providerIdempotencyKey, "prior-refund-key");
      assert.match(capturedKeys[0], /^[A-Za-z0-9_-]{10,}$/);
      assert.equal(savedRefund.referenceKey, referenceKey);
    }
  );
});

test("refund timeouts reconcile through Razorpay idempotency without losing reservations", async () => {
  const paymentId = new mongoose.Types.ObjectId();
  const returnId = new mongoose.Types.ObjectId();
  const payment = {
    _id: paymentId,
    saleId: new mongoose.Types.ObjectId(),
    razorpayPaymentId: "pay_test_timeout",
    amount: 100,
    amountPaise: 10000,
    currency: "INR",
    status: "captured",
    refundedAmountPaise: 0,
    refundsInFlightPaise: 0,
    refunds: []
  };
  const salesReturn = {
    _id: returnId,
    saleId: payment.saleId,
    returnNumber: "RETURN-TEST-TIMEOUT",
    refundAmount: 40,
    refundStatus: "processing",
    refundApprovedAt: new Date()
  };
  let logicalRefund;
  let requestCount = 0;
  let listAvailable = false;
  const idempotencyKeys = [];
  const gatewayFactory = () => ({
    api: { rq: { defaults: { headers: { common: {} } } } },
    orders: {},
    payments: {
      refund: async (_paymentId, request) => {
        requestCount += 1;
        const key = gateway.api.rq.defaults.headers.common[
          "X-Refund-Idempotency"
        ];
        idempotencyKeys.push(key);
        if (!logicalRefund) {
          logicalRefund = {
            id: "rfnd_test_delayed",
            payment_id: payment.razorpayPaymentId,
            amount: request.amount,
            currency: "INR",
            status: "pending",
            notes: request.notes
          };
          throw new Error("simulated network timeout after provider acceptance");
        }
        return logicalRefund;
      },
      fetchMultipleRefund: async () => ({
        items: listAvailable && logicalRefund ? [logicalRefund] : []
      }),
      fetchRefund: async () => (listAvailable ? logicalRefund : null)
    }
  });
  let gateway;
  const factory = () => {
    gateway = gatewayFactory();
    return gateway;
  };

  await withPaymentModelStubs(
    { payment, salesReturn },
    async ({ refundRecords }) => {
      const actor = {
        _id: new mongoose.Types.ObjectId(),
        name: "Admin",
        role: ROLES.ADMIN
      };
      await assert.rejects(
        approveSalesReturnRefund({
          returnId,
          actor,
          gatewayFactory: factory
        }),
        (error) => error.statusCode === 503
      );
      const [refund] = refundRecords.values();
      assert.equal(refund.status, "processing");
      assert.equal(refund.reservationActive, true);
      assert.equal(payment.refundsInFlightPaise, 4000);

      const originalPaymentFind = Payment.find;
      const originalRefundFind = PaymentRefund.find;
      Payment.find = () => query(() => []);
      PaymentRefund.find = (filter) =>
        query(() =>
          filter.status === "processing"
            ? [{ _id: refund._id }]
            : []
        );
      try {
        const firstReconcileAt = new Date(Date.now() + 3 * 60 * 1000);
        const firstSweep = await runPaymentReconciliation({
          now: firstReconcileAt,
          gatewayFactory: factory
        });
        assert.equal(firstSweep.refundsChecked, 1);
        assert.equal(requestCount, 2);
        assert.equal(idempotencyKeys[0], idempotencyKeys[1]);
        assert.equal(refund.status, "processing");
        assert.equal(payment.refundsInFlightPaise, 4000);

        logicalRefund.status = "processed";
        listAvailable = true;
        const secondSweep = await runPaymentReconciliation({
          now: new Date(firstReconcileAt.getTime() + 2 * 60 * 1000),
          gatewayFactory: factory
        });
        assert.equal(secondSweep.refundsChecked, 1);
        assert.equal(refund.status, "processed");
        assert.equal(payment.refundedAmountPaise, 4000);
        assert.equal(payment.refundsInFlightPaise, 0);
        assert.equal(payment.status, "partially_refunded");
        assert.equal(requestCount, 2);
      } finally {
        Payment.find = originalPaymentFind;
        PaymentRefund.find = originalRefundFind;
      }
    }
  );
});

test("automatic refund failures stop after the configured bounded attempts", async () => {
  const payment = {
    _id: new mongoose.Types.ObjectId(),
    saleId: new mongoose.Types.ObjectId(),
    razorpayPaymentId: "pay_test_bounded_refund",
    amount: 25,
    amountPaise: 2500,
    currency: "INR",
    status: "captured",
    refundedAmountPaise: 0,
    refundsInFlightPaise: 0,
    refunds: []
  };
  const refund = {
    _id: new mongoose.Types.ObjectId(),
    referenceKey: `checkout:${payment._id}`,
    paymentId: payment._id,
    saleId: null,
    amount: 25,
    amountPaise: 2500,
    currency: "INR",
    status: "failed",
    providerAttempt: 4,
    providerState: "confirmed",
    reservationActive: false,
    nextAutomaticRetryAt: null
  };
  let providerCalls = 0;
  const gatewayFactory = () => ({
    api: { rq: { defaults: { headers: { common: {} } } } },
    payments: {
      refund: async () => {
        providerCalls += 1;
        const error = new Error("permanent provider rejection");
        error.response = { status: 400 };
        throw error;
      }
    }
  });

  await withPaymentModelStubs({ payment, refunds: [refund] }, async ({
    refundRecords
  }) => {
    const now = new Date();
    await runPaymentReconciliation({ now, gatewayFactory });
    const exhaustedRefund = refundRecords.get(refund.referenceKey);
    assert.equal(providerCalls, 1);
    assert.equal(exhaustedRefund.status, "failed");
    assert.equal(exhaustedRefund.providerAttempt, 5);
    assert.equal(exhaustedRefund.nextAutomaticRetryAt, null);

    await runPaymentReconciliation({
      now: new Date(now.getTime() + 60 * 60 * 1000),
      gatewayFactory
    });
    assert.equal(providerCalls, 1);
  });
});

test("payment reconciliation expires stale unpaid orders only after provider checks", async () => {
  const payment = {
    _id: new mongoose.Types.ObjectId(),
    paymentMethod: "razorpay",
    status: "pending",
    createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
    amount: 25,
    amountPaise: 2500,
    currency: "INR",
    razorpayOrderId: "order_test_expire",
    reconciliationLeaseUntil: null
  };
  let orderFetches = 0;
  let paymentFetches = 0;
  const gatewayFactory = () => ({
    orders: {
      fetch: async (id) => {
        orderFetches += 1;
        return {
          id,
          amount: payment.amountPaise,
          currency: payment.currency,
          status: "created"
        };
      },
      fetchPayments: async () => {
        paymentFetches += 1;
        return { items: [] };
      }
    },
    payments: {}
  });

  await withPaymentModelStubs({ payment }, async () => {
    Payment.find = (filter) =>
      query(() =>
        (typeof filter.status === "string"
          ? payment.status === filter.status
          : filter.status?.$in?.includes(payment.status)) &&
          (!filter.razorpayOrderId ||
            (typeof payment.razorpayOrderId === "string" &&
              payment.razorpayOrderId !== "")) &&
          (!filter.$or ||
            filter.$or.some((condition) =>
              condition.nextReconciliationAt === null
                ? !payment.nextReconciliationAt
                : condition.nextReconciliationAt?.$lte &&
                  (!payment.nextReconciliationAt ||
                    payment.nextReconciliationAt <=
                      condition.nextReconciliationAt.$lte)
            ))
          ? [{ _id: payment._id }]
          : []
      );
    PaymentRefund.find = () => query(() => []);
    const now = new Date();
    const summary = await runPaymentReconciliation({
      now,
      gatewayFactory
    });
    assert.equal(summary.paymentsExpired, 1);
    assert.equal(payment.status, "expired");
    assert.ok(payment.expiredAt instanceof Date);
    assert.equal(orderFetches, 1);
    assert.equal(paymentFetches, 1);
  });
});

test("captured stale orders finalize once and are never expired", async () => {
  const sale = {
    _id: new mongoose.Types.ObjectId(),
    saleNumber: "SALE-RECOVERED-1",
    totalAmount: 12
  };
  const payment = {
    _id: new mongoose.Types.ObjectId(),
    createdBy: new mongoose.Types.ObjectId(),
    actorName: "Cashier",
    actorRole: ROLES.CASHIER,
    paymentMethod: "razorpay",
    status: "pending",
    createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
    amount: 12,
    amountPaise: 1200,
    currency: "INR",
    razorpayOrderId: "order_test_captured",
    checkoutSnapshot: {
      items: [{ productId: "507f1f77bcf86cd799439011", quantity: 1 }]
    },
    idempotencyKey: "test-checkout-key",
    refunds: []
  };
  const gatewayPayment = {
    id: "pay_test_captured",
    order_id: payment.razorpayOrderId,
    amount: payment.amountPaise,
    currency: payment.currency,
    status: "captured",
    method: "upi"
  };
  let saleCreationCount = 0;
  const gatewayFactory = () => ({
    orders: {
      fetch: async (id) => ({
        id,
        amount: payment.amountPaise,
        currency: payment.currency,
        status: "paid"
      }),
      fetchPayments: async () => ({ items: [gatewayPayment] })
    },
    payments: { fetch: async () => gatewayPayment }
  });

  await withPaymentModelStubs({ payment }, async () => {
    Payment.find = () => query(() => [{ _id: payment._id }]);
    PaymentRefund.find = () => query(() => []);
    const summary = await runPaymentReconciliation({
      now: new Date(),
      gatewayFactory,
      checkoutSaleFn: async () => {
        saleCreationCount += 1;
        payment.saleId = sale._id;
        return { sale, idempotentReplay: false };
      }
    });
    assert.equal(summary.paymentsCaptured, 1);
    assert.equal(payment.status, "captured");
    assert.equal(payment.saleId.toString(), sale._id.toString());
    assert.equal(payment.expiredAt, undefined);
    assert.equal(saleCreationCount, 1);
  });
});

test("a capture arriving after local expiry cannot create a sale and is refunded", async () => {
  const actorId = new mongoose.Types.ObjectId();
  const payment = {
    _id: new mongoose.Types.ObjectId(),
    internalOrderId: "SM-expired-checkout",
    createdBy: actorId,
    actorName: "Cashier",
    actorRole: ROLES.CASHIER,
    paymentMethod: "razorpay",
    status: "expired",
    expiredAt: new Date(),
    amount: 25,
    amountPaise: 2500,
    currency: "INR",
    razorpayOrderId: "order_test_expired",
    checkoutSnapshot: { items: [] },
    refunds: [],
    refundedAmountPaise: 0,
    refundsInFlightPaise: 0
  };
  const gatewayPayment = {
    id: "pay_test_late_capture",
    order_id: payment.razorpayOrderId,
    amount: payment.amountPaise,
    currency: payment.currency,
    status: "captured",
    method: "upi"
  };
  const secret = "test-payment-secret";
  const signature = createHmac("sha256", secret)
    .update(`${payment.razorpayOrderId}|${gatewayPayment.id}`)
    .digest("hex");
  const originalSecret = env.razorpayKeySecret;
  env.razorpayKeySecret = secret;
  let saleCreationCount = 0;
  let refundCalls = 0;
  const gatewayFactory = () => ({
    orders: {
      fetch: async (id) => ({
        id,
        amount: payment.amountPaise,
        currency: payment.currency
      })
    },
    api: { rq: { defaults: { headers: { common: {} } } } },
    payments: {
      fetch: async () => gatewayPayment,
      refund: async (_paymentId, request) => {
        refundCalls += 1;
        return {
          id: "rfnd_test_late_capture",
          payment_id: gatewayPayment.id,
          amount: request.amount,
          currency: "INR",
          status: "processed",
          notes: request.notes
        };
      },
      fetchMultipleRefund: async () => ({ items: [] }),
      fetchRefund: async () => null
    }
  });

  try {
    await withPaymentModelStubs({ payment }, async () => {
      await assert.rejects(
        verifyRazorpayPayment({
          internalOrderId: payment.internalOrderId,
          razorpayOrderId: payment.razorpayOrderId,
          razorpayPaymentId: gatewayPayment.id,
          razorpaySignature: signature,
          actor: { _id: actorId, role: ROLES.CASHIER },
          gatewayFactory,
          checkoutSaleFn: async () => {
            saleCreationCount += 1;
          }
        }),
        (error) => error.statusCode === 409
      );
      assert.equal(saleCreationCount, 0);
      assert.equal(refundCalls, 1);
      assert.equal(payment.status, "refunded");
      assert.equal(payment.refundedAmountPaise, payment.amountPaise);
    });
  } finally {
    env.razorpayKeySecret = originalSecret;
  }
});

test("browser recovery finalizes a captured payment once across refresh retries", async () => {
  const sale = {
    _id: new mongoose.Types.ObjectId(),
    saleNumber: "SALE-REFRESH-1",
    totalAmount: 118
  };
  const payment = {
    _id: new mongoose.Types.ObjectId(),
    createdBy: new mongoose.Types.ObjectId(),
    actorName: "Cashier",
    actorRole: ROLES.CASHIER,
    paymentMethod: "razorpay",
    status: "pending",
    amount: 118,
    amountPaise: 11800,
    currency: "INR",
    internalOrderId: "SMorder_refresh",
    razorpayOrderId: "order_test_refresh",
    checkoutSnapshot: {
      items: [{ productId: "507f1f77bcf86cd799439011", quantity: 1 }]
    },
    idempotencyKey: "refresh-test-key",
    refunds: []
  };
  const gatewayPayment = {
    id: "pay_test_refresh",
    order_id: payment.razorpayOrderId,
    amount: payment.amountPaise,
    currency: payment.currency,
    status: "captured",
    method: "upi"
  };
  let saleCreationCount = 0;
  let gatewayCalls = 0;
  const gatewayFactory = () => {
    gatewayCalls += 1;
    return {
      orders: {
        fetch: async (id) => ({
          id,
          amount: payment.amountPaise,
          currency: payment.currency,
          status: "paid"
        }),
        fetchPayments: async () => ({ items: [gatewayPayment] })
      },
      payments: { fetch: async () => gatewayPayment }
    };
  };

  await withPaymentModelStubs({ payment }, async () => {
    Sale.findById = () => query(() => sale);
    const options = {
      createdBy: payment.createdBy,
      idempotencyKey: "refresh-test-key",
      gatewayFactory,
      checkoutSaleFn: async () => {
        saleCreationCount += 1;
        payment.saleId = sale._id;
        return { sale, idempotentReplay: false };
      }
    };
    const recovered = await recoverRazorpayCheckout(options);
    const refreshed = await recoverRazorpayCheckout(options);
    assert.equal(recovered.sale.saleNumber, sale.saleNumber);
    assert.equal(refreshed.sale.saleNumber, sale.saleNumber);
    assert.equal(saleCreationCount, 1);
    assert.equal(gatewayCalls, 2);
  });
});

test("reconciliation recovers a captured payment left without a sale after restart", async () => {
  const sale = {
    _id: new mongoose.Types.ObjectId(),
    saleNumber: "SALE-RECONCILED-1",
    totalAmount: 50
  };
  const payment = {
    _id: new mongoose.Types.ObjectId(),
    createdBy: new mongoose.Types.ObjectId(),
    actorName: "Store Manager",
    actorRole: ROLES.STORE_MANAGER,
    paymentMethod: "razorpay",
    status: "captured",
    saleId: null,
    amount: 50,
    amountPaise: 5000,
    currency: "INR",
    razorpayOrderId: "order_test_orphan_capture",
    razorpayPaymentId: "pay_test_orphan_capture",
    gatewayMethod: "upi",
    checkoutSnapshot: { items: [{ productId: "product-1", quantity: 1 }] },
    idempotencyKey: "orphan-capture-recovery",
    nextReconciliationAt: null,
    reconciliationLeaseUntil: null
  };
  const gatewayPayment = {
    id: payment.razorpayPaymentId,
    order_id: payment.razorpayOrderId,
    amount: payment.amountPaise,
    currency: payment.currency,
    status: "captured",
    method: "upi"
  };
  let saleFinalizations = 0;
  const gatewayFactory = () => ({
    orders: {
      fetch: async (id) => ({
        id,
        amount: payment.amountPaise,
        currency: payment.currency
      }),
      fetchPayments: async () => ({ items: [gatewayPayment] })
    },
    payments: { fetch: async () => gatewayPayment }
  });

  await withPaymentModelStubs({ payment }, async () => {
    const options = {
      now: new Date(),
      gatewayFactory,
      checkoutSaleFn: async () => {
        saleFinalizations += 1;
        payment.saleId = sale._id;
        return { sale, idempotentReplay: false };
      }
    };
    const recovered = await runPaymentReconciliation(options);
    const repeated = await runPaymentReconciliation(options);

    assert.equal(recovered.paymentsCaptured, 1);
    assert.equal(repeated.paymentsCaptured, 0);
    assert.equal(saleFinalizations, 1);
    assert.equal(String(payment.saleId), String(sale._id));
  });
});

test("duplicate Razorpay webhook delivery is acknowledged without reprocessing", async () => {
  const previousSecret = env.razorpayWebhookSecret;
  env.razorpayWebhookSecret = "test-webhook-lifecycle-secret";
  const events = new Map();
  const originalMethods = {
    findOneAndUpdate: PaymentWebhookEvent.findOneAndUpdate,
    create: PaymentWebhookEvent.create,
    findOne: PaymentWebhookEvent.findOne,
    updateOne: PaymentWebhookEvent.updateOne
  };
  let processedWrites = 0;
  PaymentWebhookEvent.findOneAndUpdate = () => query(() => null);
  PaymentWebhookEvent.create = async (data) => {
    if (events.has(data.eventId)) {
      const error = new Error("duplicate webhook event");
      error.code = 11000;
      throw error;
    }
    const event = { _id: new mongoose.Types.ObjectId(), ...data };
    events.set(data.eventId, event);
    return { toObject: () => ({ ...event }) };
  };
  PaymentWebhookEvent.findOne = ({ eventId }) => query(() => events.get(eventId));
  PaymentWebhookEvent.updateOne = async (filter, update) => {
    const event = [...events.values()].find(
      (item) => String(item._id) === String(filter._id)
    );
    if (!event || event.status !== filter.status) return { modifiedCount: 0 };
    Object.assign(event, update.$set);
    if (event.status === "processed") processedWrites += 1;
    return { modifiedCount: 1 };
  };
  try {
    const rawBody = Buffer.from(JSON.stringify({ event: "subscription.activated" }));
    const signature = createHmac("sha256", env.razorpayWebhookSecret)
      .update(rawBody)
      .digest("hex");
    const first = await handleRazorpayWebhook({
      rawBody,
      signature,
      eventId: "evt_test_duplicate_1"
    });
    const second = await handleRazorpayWebhook({
      rawBody,
      signature,
      eventId: "evt_test_duplicate_1"
    });
    assert.equal(first.duplicate, false);
    assert.equal(second.duplicate, true);
    assert.equal(processedWrites, 1);
  } finally {
    env.razorpayWebhookSecret = previousSecret;
    PaymentWebhookEvent.findOneAndUpdate = originalMethods.findOneAndUpdate;
    PaymentWebhookEvent.create = originalMethods.create;
    PaymentWebhookEvent.findOne = originalMethods.findOne;
    PaymentWebhookEvent.updateOne = originalMethods.updateOne;
  }
});

test("refund webhooks reject mismatched provider payment associations", async () => {
  const previousSecret = env.razorpayWebhookSecret;
  env.razorpayWebhookSecret = "test-refund-webhook-validation";
  const payment = {
    _id: new mongoose.Types.ObjectId(),
    razorpayPaymentId: "pay_test_refund_expected",
    amountPaise: 10000,
    currency: "INR",
    status: "captured",
    refundedAmountPaise: 0,
    refundsInFlightPaise: 5000
  };
  const refund = {
    _id: new mongoose.Types.ObjectId(),
    referenceKey: `return:${new mongoose.Types.ObjectId()}`,
    paymentId: payment._id,
    amountPaise: 5000,
    currency: "INR",
    status: "processing",
    reservationActive: true,
    razorpayRefundId: "rfnd_test_validation"
  };
  const events = new Map();
  const originalMethods = {
    findOneAndUpdate: PaymentWebhookEvent.findOneAndUpdate,
    create: PaymentWebhookEvent.create,
    findOne: PaymentWebhookEvent.findOne,
    updateOne: PaymentWebhookEvent.updateOne
  };
  PaymentWebhookEvent.findOneAndUpdate = () => query(() => null);
  PaymentWebhookEvent.create = async (data) => {
    const event = { _id: new mongoose.Types.ObjectId(), ...data };
    events.set(data.eventId, event);
    return { toObject: () => ({ ...event }) };
  };
  PaymentWebhookEvent.findOne = ({ eventId }) => query(() => events.get(eventId));
  PaymentWebhookEvent.updateOne = async (filter, update) => {
    const event = [...events.values()].find(
      (item) => String(item._id) === String(filter._id)
    );
    if (!event || event.status !== filter.status) return { modifiedCount: 0 };
    Object.assign(event, update.$set || {});
    return { modifiedCount: 1 };
  };
  try {
    await withPaymentModelStubs(
      { payment, refunds: [refund] },
      async ({ refundRecords }) => {
        const invalidEntities = [
          { id: "rfnd_test_unassociated" },
          { payment_id: "pay_test_another_payment" },
          { amount: refund.amountPaise + 1 },
          { currency: "USD" }
        ];
        for (const [index, mismatch] of invalidEntities.entries()) {
          const eventId = `evt_test_refund_mismatch_${index}`;
          const event = {
            event: "refund.processed",
            payload: {
              refund: {
                entity: {
                  id: refund.razorpayRefundId,
                  payment_id: payment.razorpayPaymentId,
                  amount: refund.amountPaise,
                  currency: "INR",
                  status: "processed",
                  notes: { smartmart_reference: refund.referenceKey },
                  ...mismatch
                }
              }
            }
          };
          const rawBody = Buffer.from(JSON.stringify(event));
          const signature = createHmac("sha256", env.razorpayWebhookSecret)
            .update(rawBody)
            .digest("hex");
          await assert.rejects(
            handleRazorpayWebhook({ rawBody, signature, eventId }),
            (error) => error.statusCode === 409,
            `Mismatch variant ${index} should be rejected`
          );
          assert.equal(events.get(eventId).status, "failed");
        }
        assert.equal(
          refundRecords.get(refund.referenceKey).status,
          "processing"
        );
        assert.equal(payment.refundedAmountPaise, 0);
      }
    );
  } finally {
    env.razorpayWebhookSecret = previousSecret;
    PaymentWebhookEvent.findOneAndUpdate = originalMethods.findOneAndUpdate;
    PaymentWebhookEvent.create = originalMethods.create;
    PaymentWebhookEvent.findOne = originalMethods.findOne;
    PaymentWebhookEvent.updateOne = originalMethods.updateOne;
  }
});

test("Cashier cannot approve a Razorpay sales-return refund", async () => {
  await assert.rejects(
    approveSalesReturnRefund({
      returnId: new mongoose.Types.ObjectId(),
      actor: { _id: new mongoose.Types.ObjectId(), role: ROLES.CASHIER }
    }),
    (error) => error.statusCode === 403
  );
});
