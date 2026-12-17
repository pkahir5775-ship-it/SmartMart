import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { env } from "../src/config/env.js";
import { PAYMENT_STATUS, PO_STATUS } from "../src/constants/orderStatus.js";
import { PurchaseOrder } from "../src/models/PurchaseOrder.js";
import { Supplier } from "../src/models/Supplier.js";
import { SupplierPayment } from "../src/models/SupplierPayment.js";
import { User } from "../src/models/User.js";
import {
  createSupplierPaymentSchema,
  supplierPaymentHistoryQuerySchema,
  supplierPaymentOverviewQuerySchema
} from "../src/validators/supplierPayment.validator.js";
import {
  createSupplierPayment,
  getSupplierPaymentHistory,
  getSupplierPaymentOverview
} from "../src/services/supplierPayment.service.js";
import app from "../src/app.js";

const makePaymentInput = ({
  purchaseOrderId,
  recordedBy,
  amount,
  idempotencyKey,
  ...overrides
}) => ({
  purchaseOrderId: purchaseOrderId.toString(),
  amount,
  paymentDate: "2026-04-04",
  reference: "",
  notes: "",
  recordedBy: recordedBy.toString(),
  recordedByName: "Store Manager",
  idempotencyKey,
  ...overrides
});

const withPaymentTransactionStubs = async (callback, { failCreate = false } = {}) => {
  const originals = {
    purchaseOrderFindById: PurchaseOrder.findById,
    supplierFindById: Supplier.findById,
    paymentFindOne: SupplierPayment.findOne,
    paymentCreate: SupplierPayment.create,
    userFind: User.find,
    startSession: mongoose.startSession,
    readyState: Object.getOwnPropertyDescriptor(mongoose.connection, "readyState")
  };
  const purchaseOrderId = new mongoose.Types.ObjectId();
  const supplierId = new mongoose.Types.ObjectId();
  const recordedBy = new mongoose.Types.ObjectId();
  const sessionCalls = { transactions: 0, ended: 0, creates: [] };
  const purchaseOrder = {
    _id: purchaseOrderId,
    supplierId,
    poNumber: "PO-20260401-0001",
    status: PO_STATUS.RECEIVED,
    totalAmount: 125,
    paidAmount: 0,
    paymentStatus: PAYMENT_STATUS.UNPAID,
    async save(options) {
      assert.ok(options.session);
    }
  };
  const supplier = { _id: supplierId, name: "Fresh Produce Ltd", isActive: true };
  const ledger = [];
  const session = {
    async withTransaction(work) {
      sessionCalls.transactions += 1;
      const previousPaidAmount = purchaseOrder.paidAmount;
      const previousPaymentStatus = purchaseOrder.paymentStatus;
      const previousLedgerLength = ledger.length;
      try {
        await work();
      } catch (error) {
        purchaseOrder.paidAmount = previousPaidAmount;
        purchaseOrder.paymentStatus = previousPaymentStatus;
        ledger.length = previousLedgerLength;
        throw error;
      }
    },
    async endSession() {
      sessionCalls.ended += 1;
    }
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
  PurchaseOrder.findById = () => ({
    session: async (currentSession) => {
      assert.equal(currentSession, session);
      return purchaseOrder;
    }
  });
  Supplier.findById = () => ({
    session(currentSession) {
      assert.equal(currentSession, session);
      return this;
    },
    lean: async () => supplier
  });
  SupplierPayment.findOne = (filter) => ({
    session(currentSession) {
      assert.equal(currentSession, session);
      return this;
    },
    select() {
      return this;
    },
    lean: async () =>
      ledger.find(
        (payment) =>
          payment.recordedBy.toString() === filter.recordedBy.toString() &&
          payment.idempotencyKey === filter.idempotencyKey
      ) || null
  });
  SupplierPayment.create = async (documents, options) => {
    sessionCalls.creates.push({ documents, options });
    assert.equal(options.session, session);
    assert.equal(options.ordered, true);
    if (failCreate) throw new Error("Payment ledger insert failed");
    const created = {
      ...documents[0],
      _id: new mongoose.Types.ObjectId(),
      toObject() {
        return { ...this };
      }
    };
    ledger.push(created);
    return [created];
  };

  try {
    await callback({
      purchaseOrder,
      purchaseOrderId,
      supplier,
      supplierId,
      recordedBy,
      ledger,
      session,
      sessionCalls
    });
  } finally {
    PurchaseOrder.findById = originals.purchaseOrderFindById;
    Supplier.findById = originals.supplierFindById;
    SupplierPayment.findOne = originals.paymentFindOne;
    SupplierPayment.create = originals.paymentCreate;
    User.find = originals.userFind;
    mongoose.startSession = originals.startSession;
    if (originals.readyState) {
      Object.defineProperty(mongoose.connection, "readyState", originals.readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
};

test("supplier payments validate positive cent amounts and date/supplier filters", () => {
  const purchaseOrderId = "507f1f77bcf86cd799439011";
  assert.equal(
    createSupplierPaymentSchema.safeParse({
      purchaseOrderId,
      amount: "12.34",
      paymentDate: "2026-04-04"
    }).success,
    true
  );
  for (const amount of [0, -1, "1.001", "not-a-number"]) {
    assert.equal(
      createSupplierPaymentSchema.safeParse({ purchaseOrderId, amount }).success,
      false
    );
  }
  assert.equal(
    supplierPaymentOverviewQuerySchema.safeParse({
      dateFrom: "2026-04-30",
      dateTo: "2026-04-01"
    }).success,
    false
  );
  assert.equal(
    supplierPaymentOverviewQuerySchema.safeParse({ supplierId: "invalid" })
      .success,
    false
  );
  assert.equal(
    supplierPaymentHistoryQuerySchema.safeParse({
      paymentId: "507f1f77bcf86cd799439011"
    }).success,
    true
  );
  assert.equal(
    supplierPaymentHistoryQuerySchema.safeParse({ paymentId: "invalid" }).success,
    false
  );
});

test("supplier payment model and purchase order payment fields validate", async () => {
  const purchaseOrder = new PurchaseOrder({
    poNumber: "PO-20260401-0001",
    supplierId: new mongoose.Types.ObjectId(),
    items: [
      {
        productId: new mongoose.Types.ObjectId(),
        productName: "Rice",
        sku: "RICE-001",
        quantityOrdered: 1,
        unitCost: 10,
        taxRate: 0,
        lineSubtotal: 10,
        lineTax: 0,
        lineTotal: 10
      }
    ],
    subtotal: 10,
    taxAmount: 0,
    totalAmount: 10,
    createdBy: new mongoose.Types.ObjectId()
  });
  assert.equal(purchaseOrder.paidAmount, 0);
  assert.equal(purchaseOrder.paymentStatus, PAYMENT_STATUS.UNPAID);
  await purchaseOrder.validate();

  const payment = new SupplierPayment({
    purchaseOrderId: purchaseOrder._id,
    supplierId: purchaseOrder.supplierId,
    supplierName: "Fresh Produce Ltd",
    purchaseInvoiceNumber: purchaseOrder.poNumber,
    amount: 10,
    recordedBy: new mongoose.Types.ObjectId(),
    recordedByName: "Store Manager",
    idempotencyKey: "payment-key-0001",
    requestFingerprint: "a".repeat(64)
  });
  await payment.validate();
  payment.amount = 0;
  await assert.rejects(payment.validate(), (error) =>
    Boolean(error.errors.amount)
  );
});

test("partial and full payments update balances once and reject overpayment", async () => {
  await withPaymentTransactionStubs(async (state) => {
    const firstInput = makePaymentInput({
      purchaseOrderId: state.purchaseOrderId,
      recordedBy: state.recordedBy,
      amount: 40.25,
      idempotencyKey: "payment-key-0001"
    });
    const first = await createSupplierPayment(firstInput);
    assert.equal(first.payment.amount, 40.25);
    assert.equal(first.idempotentReplay, false);
    assert.equal(state.purchaseOrder.paidAmount, 40.25);
    assert.equal(state.purchaseOrder.paymentStatus, PAYMENT_STATUS.PARTIAL);

    const replay = await createSupplierPayment(firstInput);
    assert.equal(replay.idempotentReplay, true);
    assert.equal(state.purchaseOrder.paidAmount, 40.25);
    assert.equal(state.ledger.length, 1);

    await assert.rejects(
      createSupplierPayment({
        ...firstInput,
        amount: 41,
        idempotencyKey: "payment-key-0001"
      }),
      (error) => error.statusCode === 409
    );

    const fullPayment = await createSupplierPayment(
      makePaymentInput({
        purchaseOrderId: state.purchaseOrderId,
        recordedBy: state.recordedBy,
        amount: 84.75,
        idempotencyKey: "payment-key-0002"
      })
    );
    assert.equal(fullPayment.payment.amount, 84.75);
    assert.equal(state.purchaseOrder.paidAmount, 125);
    assert.equal(state.purchaseOrder.paymentStatus, PAYMENT_STATUS.PAID);
    await assert.rejects(
      createSupplierPayment(
        makePaymentInput({
          purchaseOrderId: state.purchaseOrderId,
          recordedBy: state.recordedBy,
          amount: 0.01,
          idempotencyKey: "payment-key-0003"
        })
      ),
      (error) => error.statusCode === 400
    );
    assert.equal(state.ledger.length, 2);
    assert.equal(state.sessionCalls.transactions, 5);
    assert.equal(state.sessionCalls.ended, 5);
  });
});

test("payment ledger failures roll back balance changes and transactions never fall back", async () => {
  await withPaymentTransactionStubs(
    async (state) => {
      await assert.rejects(
        createSupplierPayment(
          makePaymentInput({
            purchaseOrderId: state.purchaseOrderId,
            recordedBy: state.recordedBy,
            amount: 25,
            idempotencyKey: "payment-key-rollback"
          })
        ),
        /Payment ledger insert failed/
      );
      assert.equal(state.purchaseOrder.paidAmount, 0);
      assert.equal(state.purchaseOrder.paymentStatus, PAYMENT_STATUS.UNPAID);
      assert.equal(state.ledger.length, 0);
      assert.equal(state.sessionCalls.ended, 1);
    },
    { failCreate: true }
  );

  await withPaymentTransactionStubs(async (state) => {
    state.session.withTransaction = async () => {
      const error = new Error(
        "Transaction numbers are only allowed on a replica set member"
      );
      error.code = 20;
      throw error;
    };
    await assert.rejects(
      createSupplierPayment(
        makePaymentInput({
          purchaseOrderId: state.purchaseOrderId,
          recordedBy: state.recordedBy,
          amount: 25,
          idempotencyKey: "payment-key-no-tx"
        })
      ),
      (error) => error.statusCode === 503
    );
    assert.equal(state.purchaseOrder.paidAmount, 0);
    assert.equal(state.ledger.length, 0);
    assert.equal(state.sessionCalls.ended, 1);
  });
});

test("supplier payment overview and history apply supplier/date filters and pagination", async () => {
  const originals = {
    purchaseAggregate: PurchaseOrder.aggregate,
    purchaseFind: PurchaseOrder.find,
    purchaseCount: PurchaseOrder.countDocuments,
    paymentFind: SupplierPayment.find,
    paymentCount: SupplierPayment.countDocuments,
    readyState: Object.getOwnPropertyDescriptor(mongoose.connection, "readyState")
  };
  const supplierId = new mongoose.Types.ObjectId();
  const pipelineCalls = [];
  let billFilter;
  let paymentFilter;
  let billQuery;
  let paymentQuery;
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  PurchaseOrder.aggregate = async (pipeline) => {
    pipelineCalls.push(pipeline);
    return [
      {
        supplierId,
        supplierName: "Fresh Produce Ltd",
        companyName: "Fresh Produce",
        totalPurchaseAmount: 125,
        totalPaidAmount: 40,
        outstandingBalance: 85
      }
    ];
  };
  PurchaseOrder.find = (filter) => {
    billFilter = filter;
    billQuery = {
      skipValue: null,
      limitValue: null,
      populate() {
        return this;
      },
      sort() {
        return this;
      },
      skip(value) {
        this.skipValue = value;
        return this;
      },
      limit(value) {
        this.limitValue = value;
        return this;
      },
      lean: async () => [
        {
          _id: new mongoose.Types.ObjectId(),
          poNumber: "PO-20260401-0001",
          supplierId: { _id: supplierId, name: "Fresh Produce Ltd" },
          status: PO_STATUS.RECEIVED,
          totalAmount: 125,
          paidAmount: 40
        }
      ]
    };
    return billQuery;
  };
  PurchaseOrder.countDocuments = async () => 1;
  SupplierPayment.find = (filter) => {
    paymentFilter = filter;
    paymentQuery = {
      skipValue: null,
      limitValue: null,
      populate() {
        return this;
      },
      sort() {
        return this;
      },
      skip(value) {
        this.skipValue = value;
        return this;
      },
      limit(value) {
        this.limitValue = value;
        return this;
      },
      lean: async () => [
        {
          _id: new mongoose.Types.ObjectId(),
          supplierId: { name: "Fresh Produce Ltd" },
          purchaseOrderId: { poNumber: "PO-20260401-0001" },
          recordedBy: { name: "Store Manager" },
          supplierName: "Supplier snapshot",
          purchaseInvoiceNumber: "PO-SNAPSHOT",
          recordedByName: "Staff snapshot",
          amount: 40,
          paymentDate: new Date("2026-04-04T00:00:00.000Z")
        }
      ]
    };
    return paymentQuery;
  };
  SupplierPayment.countDocuments = async () => 1;

  try {
    const overview = await getSupplierPaymentOverview({
      dateFrom: "2026-04-01",
      dateTo: "2026-04-30",
      supplierId: supplierId.toString(),
      page: 2,
      limit: 10
    });
    assert.equal(overview.supplierSummaries[0].totalPurchaseAmount, 125);
    assert.equal(overview.supplierSummaries[0].totalPaidAmount, 40);
    assert.equal(overview.supplierSummaries[0].outstandingBalance, 85);
    assert.equal(overview.bills[0].paymentStatus, PAYMENT_STATUS.PARTIAL);
    assert.equal(overview.bills[0].outstandingBalance, 85);
    assert.equal(billQuery.skipValue, 10);
    assert.equal(billQuery.limitValue, 10);
    assert.equal(billFilter.supplierId.toString(), supplierId.toString());
    assert.ok(billFilter.$expr);
    assert.deepEqual(pipelineCalls[0][0].$match.status.$in, [
      PO_STATUS.APPROVED,
      PO_STATUS.PARTIALLY_RECEIVED,
      PO_STATUS.RECEIVED
    ]);

    const history = await getSupplierPaymentHistory({
      dateFrom: "2026-04-01",
      dateTo: "2026-04-30",
      supplierId: supplierId.toString(),
      page: 2,
      limit: 10
    });
    assert.equal(history.payments[0].supplierName, "Fresh Produce Ltd");
    assert.equal(history.payments[0].purchaseInvoiceNumber, "PO-20260401-0001");
    assert.equal(history.payments[0].recordedByName, "Store Manager");
    assert.deepEqual(paymentFilter.paymentDate, {
      $gte: new Date("2026-04-01T00:00:00.000Z"),
      $lt: new Date("2026-05-01T00:00:00.000Z")
    });
    assert.equal(paymentFilter.supplierId, supplierId.toString());
    assert.equal(paymentQuery.skipValue, 10);
    assert.equal(paymentQuery.limitValue, 10);

    const paymentId = new mongoose.Types.ObjectId();
    await getSupplierPaymentHistory({
      paymentId: paymentId.toString(),
      page: 1,
      limit: 12
    });
    assert.deepEqual(paymentFilter, { _id: paymentId.toString() });
  } finally {
    PurchaseOrder.aggregate = originals.purchaseAggregate;
    PurchaseOrder.find = originals.purchaseFind;
    PurchaseOrder.countDocuments = originals.purchaseCount;
    SupplierPayment.find = originals.paymentFind;
    SupplierPayment.countDocuments = originals.paymentCount;
    if (originals.readyState) {
      Object.defineProperty(mongoose.connection, "readyState", originals.readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("supplier payment APIs require store-management roles and validate inputs", async () => {
  const originalJwtSecret = env.jwtSecret;
  const originalFindById = User.findById;
  const originalReadyState = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  env.jwtSecret = "test_only_supplier_payment_jwt_secret";
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  User.findById = async (id) => {
    if (id === "507f1f77bcf86cd799439012") {
      return {
        _id: id,
        name: "Store Manager",
        role: "StoreManager",
        isActive: true
      };
    }
    if (id === "507f1f77bcf86cd799439013") {
      return { _id: id, name: "Cashier", role: "Cashier", isActive: true };
    }
    return null;
  };
  const managerToken = jwt.sign(
    { sub: "507f1f77bcf86cd799439012" },
    env.jwtSecret,
    { expiresIn: "1h" }
  );
  const cashierToken = jwt.sign(
    { sub: "507f1f77bcf86cd799439013" },
    env.jwtSecret,
    { expiresIn: "1h" }
  );
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/supplier-payments`;

  try {
    assert.equal((await fetch(`${baseUrl}/overview`)).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/overview`, {
          headers: { Authorization: `Bearer ${cashierToken}` }
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${managerToken}`
          },
          body: JSON.stringify({ amount: -1 })
        })
      ).status,
      400
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/overview?dateFrom=2026-02-30`, {
          headers: { Authorization: `Bearer ${managerToken}` }
        })
      ).status,
      400
    );
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
    env.jwtSecret = originalJwtSecret;
    User.findById = originalFindById;
    if (originalReadyState) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});
