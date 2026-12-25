import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env.js";
import app from "../src/app.js";
import { Sale } from "../src/models/Sale.js";
import { User } from "../src/models/User.js";

const withHttpServer = async (callback) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await callback(`http://127.0.0.1:${server.address().port}/api/v1/sales`);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
};

const withReadStubs = async (callback) => {
  const originals = {
    find: Sale.find,
    findById: Sale.findById,
    countDocuments: Sale.countDocuments,
    userFindById: User.findById,
    readyState: Object.getOwnPropertyDescriptor(
      mongoose.connection,
      "readyState",
    ),
    jwtSecret: env.jwtSecret,
  };
  const calls = { list: [], detail: [] };
  const cashier = {
    _id: new mongoose.Types.ObjectId(),
    name: "Test Cashier",
    role: "Cashier",
  };
  const auditorId = new mongoose.Types.ObjectId();
  const sale = {
    _id: new mongoose.Types.ObjectId(),
    saleNumber: "SALE-20260415-0001",
    saleDate: new Date("2026-04-15T10:30:00.000Z"),
    soldBy: cashier,
    customerName: "Walk-in Customer",
    items: [{ productName: "Snapshot item", quantity: 2 }],
    subtotal: 100,
    discount: { type: "none", value: 0, amount: 0 },
    totalDiscount: 0,
    taxableAmount: 100,
    taxBreakdown: [],
    taxTotal: 18,
    totalAmount: 118,
    status: "completed",
    paymentStatus: "unpaid",
    payments: [],
  };
  const listSale = {
    _id: sale._id,
    saleNumber: sale.saleNumber,
    saleDate: sale.saleDate,
    soldBy: cashier,
    customerName: sale.customerName,
    items: sale.items,
    subtotal: sale.subtotal,
    totalDiscount: sale.totalDiscount,
    taxTotal: sale.taxTotal,
    totalAmount: sale.totalAmount,
  };

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1,
  });
  env.jwtSecret = "test_only_jwt_secret_for_sales_history";
  User.findById = async (id) => ({
    _id: id,
    name:
      id.toString() === auditorId.toString() ? "Test Auditor" : cashier.name,
    role: id.toString() === auditorId.toString() ? "Auditor" : "Cashier",
    isActive: true,
  });
  Sale.find = (filter) => {
    const call = { filter };
    calls.list.push(call);
    const query = {
      select(value) {
        call.select = value;
        return this;
      },
      populate(path, selection) {
        call.populate = { path, selection };
        return this;
      },
      sort(value) {
        call.sort = value;
        return this;
      },
      skip(value) {
        call.skip = value;
        return this;
      },
      limit(value) {
        call.limit = value;
        return this;
      },
      lean: async () => [listSale],
    };
    return query;
  };
  Sale.countDocuments = async () => 21;
  Sale.findById = (id) => {
    calls.detail.push({ id });
    const call = calls.detail[calls.detail.length - 1];
    return {
      select(value) {
        call.select = value;
        return this;
      },
      populate(path, selection) {
        call.populate = { path, selection };
        return this;
      },
      lean: async () => sale,
    };
  };

  const tokenForRole = (role = "Cashier") =>
    jwt.sign(
      {
        sub: role === "Auditor" ? auditorId.toString() : cashier._id.toString(),
      },
      env.jwtSecret,
      {
        expiresIn: "1h",
      },
    );

  try {
    await callback({ calls, tokenForRole, sale });
  } finally {
    Sale.find = originals.find;
    Sale.findById = originals.findById;
    Sale.countDocuments = originals.countDocuments;
    User.findById = originals.userFindById;
    env.jwtSecret = originals.jwtSecret;
    if (originals.readyState) {
      Object.defineProperty(
        mongoose.connection,
        "readyState",
        originals.readyState,
      );
    } else {
      delete mongoose.connection.readyState;
    }
  }
};

test("sales history validates filters and returns paginated snapshot summaries", async () => {
  await withReadStubs(async ({ calls, tokenForRole }) => {
    await withHttpServer(async (baseUrl) => {
      const response = await fetch(
        `${baseUrl}?search=SALE.+&dateFrom=2026-04-01&dateTo=2026-04-15&page=2&limit=10`,
        { headers: { Authorization: `Bearer ${tokenForRole()}` } },
      );
      const body = await response.json();
      assert.equal(response.status, 200, JSON.stringify(body));
      assert.equal(body.data.sales[0].saleNumber, "SALE-20260415-0001");
      assert.equal(body.data.pagination.page, 2);
      assert.equal(body.data.pagination.total, 21);
      assert.equal(body.data.pagination.totalPages, 3);

      const call = calls.list[0];
      assert.equal(call.filter.saleNumber.test("SALE.20260415"), true);
      assert.equal(call.filter.saleNumber.test("SALE-20260415"), false);
      assert.equal(
        call.filter.saleDate.$gte.toISOString(),
        "2026-04-01T00:00:00.000Z",
      );
      assert.equal(
        call.filter.saleDate.$lt.toISOString(),
        "2026-04-16T00:00:00.000Z",
      );
      assert.deepEqual(call.sort, { saleDate: -1, _id: -1 });
      assert.equal(call.skip, 10);
      assert.equal(call.limit, 10);
      assert.deepEqual(call.populate, {
        path: "soldBy",
        selection: "name role",
      });
      assert.match(call.select, /items\.quantity/);
      assert.doesNotMatch(
        call.select,
        /payments|idempotencyKey|requestFingerprint/,
      );
    });
  });
});

test("sale details include public payment state without internal checkout data", async () => {
  await withReadStubs(async ({ calls, tokenForRole, sale }) => {
    await withHttpServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/${sale._id}`, {
        headers: { Authorization: `Bearer ${tokenForRole()}` },
      });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.data.sale.items[0].productName, "Snapshot item");
      assert.equal(body.data.sale.totalAmount, 118);
      assert.equal(body.data.sale.soldBy.name, "Test Cashier");
      assert.equal(body.data.sale.paymentStatus, "unpaid");
      assert.deepEqual(body.data.sale.payments, []);
      assert.equal("idempotencyKey" in body.data.sale, false);
      assert.equal("requestFingerprint" in body.data.sale, false);

      assert.equal(calls.detail[0].id, sale._id.toString());
      assert.doesNotMatch(
        calls.detail[0].select,
        /idempotencyKey|requestFingerprint/,
      );
      assert.match(calls.detail[0].select, /paymentStatus payments/);
      assert.deepEqual(calls.detail[0].populate, {
        path: "soldBy",
        selection: "name role",
      });
    });
  });
});

test("sales routes require authentication and reject users outside POS roles", async () => {
  await withReadStubs(async ({ tokenForRole }) => {
    await withHttpServer(async (baseUrl) => {
      assert.equal((await fetch(baseUrl)).status, 401);
      const response = await fetch(baseUrl, {
        headers: { Authorization: `Bearer ${tokenForRole("Auditor")}` },
      });
      assert.equal(response.status, 403);
    });
  });
});

test("sales endpoints reject invalid date ranges and sale identifiers", async () => {
  await withReadStubs(async ({ tokenForRole }) => {
    await withHttpServer(async (baseUrl) => {
      const headers = { Authorization: `Bearer ${tokenForRole()}` };
      assert.equal(
        (
          await fetch(`${baseUrl}?dateFrom=2026-04-16&dateTo=2026-04-01`, {
            headers,
          })
        ).status,
        400,
      );
      assert.equal(
        (await fetch(`${baseUrl}?page=1000001`, { headers })).status,
        400,
      );
      assert.equal(
        (await fetch(`${baseUrl}/not-an-object-id`, { headers })).status,
        400,
      );
    });
  });
});
