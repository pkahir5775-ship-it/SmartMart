import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { env } from "../src/config/env.js";
import { EXPENSE_CATEGORIES } from "../src/constants/expenses.js";
import { ROLES, USER_STATUSES } from "../src/constants/roles.js";
import { AuditLog } from "../src/models/AuditLog.js";
import { Expense } from "../src/models/Expense.js";
import { Sale } from "../src/models/Sale.js";
import { SalesReturn } from "../src/models/SalesReturn.js";
import { User } from "../src/models/User.js";
import {
  calculateProfitLossReport,
  getProfitLossReport
} from "../src/services/profitLoss.service.js";
import {
  createExpense,
  deleteExpense,
  updateExpense
} from "../src/services/expense.service.js";
import { generateProfitLossPdf } from "../src/services/profitLossPdf.service.js";
import {
  createExpenseSchema,
  expensesQuerySchema,
  updateExpenseSchema
} from "../src/validators/expense.validator.js";
import app from "../src/app.js";

test("P&L reconciles revenue, discounts, returns and original sale costs", () => {
  const report = calculateProfitLossReport({
    dateFrom: "2026-04-01",
    dateTo: "2026-04-30",
    sales: [
      {
        _id: "sale-1",
        saleDate: new Date("2026-04-12T10:00:00.000Z"),
        subtotal: 100,
        totalDiscount: 10,
        items: [{ quantity: 2, costOfGoodsSold: 30 }]
      }
    ],
    returns: [
      {
        saleId: "sale-1",
        returnDate: new Date("2026-04-20T10:00:00.000Z"),
        subtotalAmount: 50,
        discountAmount: 5,
        items: [{ saleItemIndex: 0, quantity: 1 }]
      }
    ],
    linkedSales: [],
    expenses: [
      {
        expenseDate: new Date("2026-04-05T00:00:00.000Z"),
        amount: 100,
        category: "Shop Rent"
      }
    ]
  });

  assert.deepEqual(report.summary, {
    totalRevenue: 100,
    salesReturns: 45,
    totalDiscounts: 10,
    netRevenue: 45,
    costOfGoodsSold: 15,
    grossProfit: 30,
    operatingExpenses: 100,
    netProfit: -70,
    costCoverage: { complete: true, knownLines: 2, unknownLines: 0 }
  });
  assert.equal(report.monthly[0].revenue, 45);
  assert.equal(report.monthly[0].cogs, 15);
  assert.equal(report.monthly[0].netProfit, -70);
  assert.deepEqual(report.expensesByCategory, [
    { category: "Shop Rent", value: 100 }
  ]);
});

test("multiple accepted partial returns reverse the original sale cost only once", () => {
  const report = calculateProfitLossReport({
    dateFrom: "2026-04-01",
    dateTo: "2026-04-30",
    sales: [
      {
        _id: "sale-returned-in-parts",
        saleDate: new Date("2026-04-12T10:00:00.000Z"),
        subtotal: 100,
        totalDiscount: 10,
        items: [{ quantity: 2, costOfGoodsSold: 30 }]
      }
    ],
    returns: [
      {
        saleId: "sale-returned-in-parts",
        returnDate: new Date("2026-04-20T10:00:00.000Z"),
        subtotalAmount: 50,
        discountAmount: 5,
        items: [{ saleItemIndex: 0, quantity: 1 }]
      },
      {
        saleId: "sale-returned-in-parts",
        returnDate: new Date("2026-04-21T10:00:00.000Z"),
        subtotalAmount: 50,
        discountAmount: 5,
        items: [{ saleItemIndex: 0, quantity: 1 }]
      }
    ]
  });

  assert.equal(report.summary.salesReturns, 90);
  assert.equal(report.summary.netRevenue, 0);
  assert.equal(report.summary.costOfGoodsSold, 0);
  assert.equal(report.summary.grossProfit, 0);
  assert.equal(report.summary.netProfit, 0);
  assert.equal(report.summary.costCoverage.unknownLines, 0);
});

test("P&L never estimates missing historical COGS from other product fields", () => {
  const report = calculateProfitLossReport({
    dateFrom: "2025-01-01",
    dateTo: "2025-01-31",
    sales: [
      {
        _id: "legacy-sale",
        saleDate: new Date("2025-01-15T00:00:00.000Z"),
        subtotal: 200,
        totalDiscount: 0,
        productCostPrice: 42,
        items: [{ quantity: 2, costOfGoodsSold: null }]
      }
    ]
  });

  assert.equal(report.summary.netRevenue, 200);
  assert.equal(report.summary.costOfGoodsSold, null);
  assert.equal(report.summary.grossProfit, null);
  assert.equal(report.summary.netProfit, null);
  assert.equal(report.summary.costCoverage.complete, false);
  assert.equal(report.monthly[0].cogs, null);
  assert.equal(report.monthly[0].netProfit, null);
});

test("empty P&L ranges return zero totals and a complete zero-cost report", () => {
  const report = calculateProfitLossReport({
    dateFrom: "2026-04-01",
    dateTo: "2026-04-30"
  });
  assert.equal(report.monthly.length, 1);
  assert.equal(report.summary.costOfGoodsSold, 0);
  assert.equal(report.summary.netProfit, 0);
  assert.equal(report.summary.costCoverage.complete, true);
});

test("P&L date filters use India calendar boundaries and date-only expense boundaries", async () => {
  const originals = {
    saleFind: Sale.find,
    returnFind: SalesReturn.find,
    expenseFind: Expense.find,
    readyState: Object.getOwnPropertyDescriptor(mongoose.connection, "readyState")
  };
  const filters = {};
  const emptyQuery = () => ({
    select() {
      return this;
    },
    lean: async () => []
  });

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  Sale.find = (filter) => {
    filters.sale = filter;
    return emptyQuery();
  };
  SalesReturn.find = (filter) => {
    filters.return = filter;
    return emptyQuery();
  };
  Expense.find = (filter) => {
    filters.expense = filter;
    return emptyQuery();
  };

  try {
    await getProfitLossReport({
      dateFrom: "2026-04-01",
      dateTo: "2026-04-01"
    });
    const indiaStart = new Date("2026-03-31T18:30:00.000Z");
    const indiaEnd = new Date("2026-04-01T18:30:00.000Z");
    assert.equal(filters.sale.saleDate.$gte.getTime(), indiaStart.getTime());
    assert.equal(filters.sale.saleDate.$lt.getTime(), indiaEnd.getTime());
    assert.equal(filters.return.returnDate.$gte.getTime(), indiaStart.getTime());
    assert.equal(filters.return.returnDate.$lt.getTime(), indiaEnd.getTime());
    assert.equal(
      filters.expense.expenseDate.$gte.toISOString(),
      "2026-04-01T00:00:00.000Z"
    );
    assert.equal(
      filters.expense.expenseDate.$lt.toISOString(),
      "2026-04-02T00:00:00.000Z"
    );
  } finally {
    Sale.find = originals.saleFind;
    SalesReturn.find = originals.returnFind;
    Expense.find = originals.expenseFind;
    if (originals.readyState) {
      Object.defineProperty(mongoose.connection, "readyState", originals.readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("month summaries use India calendar months for sales and returns", () => {
  const report = calculateProfitLossReport({
    dateFrom: "2026-04-01",
    dateTo: "2026-04-30",
    sales: [
      {
        _id: "india-boundary-sale",
        saleDate: new Date("2026-03-31T18:45:00.000Z"),
        subtotal: 100,
        totalDiscount: 0,
        items: [{ quantity: 1, costOfGoodsSold: 25 }]
      }
    ]
  });
  assert.equal(report.monthly.length, 1);
  assert.equal(report.monthly[0].month, "2026-04-01");
  assert.equal(report.monthly[0].revenue, 100);
});

test("expense validators enforce amounts, categories, dates and non-empty updates", () => {
  const valid = {
    title: "Shop rent",
    category: EXPENSE_CATEGORIES[0],
    amount: "1250.50",
    expenseDate: "2026-04-01"
  };
  assert.equal(createExpenseSchema.safeParse(valid).success, true);
  assert.equal(
    createExpenseSchema.safeParse({ ...valid, amount: 0 }).success,
    false
  );
  assert.equal(
    createExpenseSchema.safeParse({ ...valid, expenseDate: "2026-02-30" })
      .success,
    false
  );
  assert.equal(updateExpenseSchema.safeParse({}).success, false);
  assert.equal(
    expensesQuerySchema.safeParse({
      dateFrom: "2026-05-01",
      dateTo: "2026-04-30"
    }).success,
    false
  );
});

test("expense create, edit and delete persist audit records", async () => {
  const originals = {
    expenseCreate: Expense.create,
    expenseFindById: Expense.findById,
    expenseFindByIdAndDelete: Expense.findByIdAndDelete,
    auditCreate: AuditLog.create,
    readyState: Object.getOwnPropertyDescriptor(mongoose.connection, "readyState")
  };
  const records = [];
  const auditRecords = [];
  const id = new mongoose.Types.ObjectId();
  const actor = {
    _id: new mongoose.Types.ObjectId(),
    name: "Admin",
    role: ROLES.ADMIN
  };

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  Expense.create = async ([payload]) => {
    const record = {
      ...payload,
      _id: id,
      save: async () => record,
      toObject: () => {
        const { save: _save, toObject: _toObject, ...plain } = record;
        return { ...plain };
      }
    };
    records.push(record);
    return [record];
  };
  Expense.findById = async (expenseId) =>
    records.find((record) => record._id.toString() === expenseId.toString()) ||
    null;
  Expense.findByIdAndDelete = async (expenseId) => {
    const index = records.findIndex(
      (record) => record._id.toString() === expenseId.toString()
    );
    if (index < 0) return null;
    return records.splice(index, 1)[0];
  };
  AuditLog.create = async ([entry]) => {
    const audit = { ...entry, _id: new mongoose.Types.ObjectId() };
    auditRecords.push(audit);
    return [audit];
  };

  try {
    const created = await createExpense({
      payload: {
        title: "Shop rent",
        category: "Shop Rent",
        amount: 1250,
        expenseDate: "2026-04-01",
        paymentMethod: "cash",
        paidTo: "Property owner",
        referenceNumber: "",
        description: ""
      },
      actor
    });
    assert.equal(created.amount, 1250);
    assert.equal(auditRecords[0].action, "create");

    const updated = await updateExpense({
      expenseId: id.toString(),
      payload: { amount: 1300 },
      actor
    });
    assert.equal(updated.amount, 1300);
    assert.equal(auditRecords[1].action, "update");

    const deleted = await deleteExpense({ expenseId: id.toString(), actor });
    assert.equal(deleted.title, "Shop rent");
    assert.equal(auditRecords[2].action, "delete");
    assert.equal(records.length, 0);
  } finally {
    Expense.create = originals.expenseCreate;
    Expense.findById = originals.expenseFindById;
    Expense.findByIdAndDelete = originals.expenseFindByIdAndDelete;
    AuditLog.create = originals.auditCreate;
    if (originals.readyState) {
      Object.defineProperty(mongoose.connection, "readyState", originals.readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("expense and P&L APIs reject Cashier and Store Manager access", async () => {
  const originalSecret = env.jwtSecret;
  const originalFindById = User.findById;
  const readyState = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  env.jwtSecret = "test_only_profit_loss_secret";
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  const users = new Map([
    ["507f1f77bcf86cd799439041", ROLES.ADMIN],
    ["507f1f77bcf86cd799439042", ROLES.STORE_MANAGER],
    ["507f1f77bcf86cd799439043", ROLES.CASHIER]
  ]);
  User.findById = async (id) => ({
    _id: id,
    name: "Test User",
    role: users.get(id.toString()),
    isActive: true,
    status: USER_STATUSES.ACTIVE,
    statusHistory: []
  });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    for (const [subject, role] of [...users.entries()].slice(1)) {
      const token = jwt.sign({ sub: subject }, env.jwtSecret, {
        expiresIn: "1h"
      });
      for (const endpoint of ["/expenses", "/profit-loss/report"]) {
        const response = await fetch(`${baseUrl}${endpoint}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        assert.equal(response.status, 403, `${role} ${endpoint}`);
      }
    }

    const adminToken = jwt.sign(
      { sub: "507f1f77bcf86cd799439041" },
      env.jwtSecret,
      { expiresIn: "1h" }
    );
    const invalidAdminRequest = await fetch(
      `${baseUrl}/expenses`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ title: "invalid" })
      }
    );
    assert.equal(invalidAdminRequest.status, 400);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
    User.findById = originalFindById;
    env.jwtSecret = originalSecret;
    if (readyState) {
      Object.defineProperty(mongoose.connection, "readyState", readyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("P&L PDF exports render the selected period and unavailable historical costs", async () => {
  const report = calculateProfitLossReport({
    dateFrom: "2026-04-01",
    dateTo: "2026-04-30",
    sales: [
      {
        _id: "sale-unknown",
        saleDate: new Date("2026-04-10T00:00:00.000Z"),
        subtotal: 100,
        totalDiscount: 0,
        items: [{ quantity: 1, costOfGoodsSold: null }]
      }
    ]
  });
  const pdf = await generateProfitLossPdf(report, {
    generatedAt: new Date("2026-05-01T04:30:00.000Z")
  });
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  assert.match(pdf.toString("latin1"), /\/Type\s*\/Page\b/);
});

test("P&L PDF paginates large expense category reports", async () => {
  const expenses = Array.from({ length: 60 }, (_, index) => ({
    expenseDate: new Date(`2026-04-${String((index % 28) + 1).padStart(2, "0")}T00:00:00.000Z`),
    amount: index + 1,
    category: `Operating category ${String(index + 1).padStart(2, "0")} with a detailed report label`
  }));
  const report = calculateProfitLossReport({
    dateFrom: "2026-04-01",
    dateTo: "2026-04-30",
    expenses
  });

  const pdf = await generateProfitLossPdf(report);
  const pageCount = (pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) || []).length;
  assert.ok(pageCount > 1, `expected multiple PDF pages, received ${pageCount}`);
  assert.match(pdf.toString("latin1"), /\/Count\s+[2-9]\d*/);
});
