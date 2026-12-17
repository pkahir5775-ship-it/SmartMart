import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import app from "../src/app.js";
import { AuditLog } from "../src/models/AuditLog.js";
import { requireAdmin } from "../src/middleware/role.middleware.js";
import {
  auditLogQuerySchema
} from "../src/validators/auditLog.validator.js";
import {
  buildAuditChanges,
  recordAuditLog
} from "../src/services/auditLog.service.js";

test("audit query validation accepts filters and rejects invalid range or enum values", () => {
  const parsed = auditLogQuerySchema.safeParse({
    search: "stock",
    userId: "507f1f77bcf86cd799439011",
    role: "Admin",
    module: "inventory",
    action: "adjust",
    dateFrom: "2026-01-01",
    dateTo: "2026-01-31",
    page: "2",
    limit: "50"
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.page, 2);
  assert.equal(parsed.data.limit, 50);

  assert.equal(
    auditLogQuerySchema.safeParse({
      dateFrom: "2026-02-01",
      dateTo: "2026-01-01"
    }).success,
    false
  );
  assert.equal(auditLogQuerySchema.safeParse({ module: "not-a-module" }).success, false);
});

test("audit model requires safe actor and event details", async () => {
  const validLog = new AuditLog({
    actor: {
      userId: new mongoose.Types.ObjectId(),
      name: "Store Admin",
      role: "Admin"
    },
    action: "update",
    module: "products",
    recordId: "product-1",
    recordReference: "SKU-1",
    summary: "Product details updated"
  });
  await validLog.validate();

  const invalidLog = new AuditLog({
    actor: { userId: new mongoose.Types.ObjectId(), name: "Cashier", role: "Cashier" },
    action: "delete",
    module: "products",
    recordId: "product-1",
    summary: "Product deleted",
    changes: [{ field: "password", before: "secret", after: "new-secret" }]
  });
  await assert.rejects(invalidLog.validate());
});

test("audit event writes join the business session and exclude non-allowlisted PII", async () => {
  const originalCreate = AuditLog.create;
  const readyStateDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const session = { transactionId: "existing-business-transaction" };
  const captured = [];
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  AuditLog.create = async (documents, options) => {
    captured.push({ documents, options });
    return [documents[0]];
  };

  try {
    const actor = {
      _id: new mongoose.Types.ObjectId(),
      name: "Store Manager",
      role: "StoreManager"
    };
    const changes = buildAuditChanges(
      "customers",
      { name: "Customer A", mobile: "9999999999", email: "private@example.test", isActive: true },
      { name: "Customer A", mobile: "8888888888", email: "new@example.test", isActive: false }
    );
    changes.push({ field: "mobile", before: "9999999999", after: "8888888888" });

    await recordAuditLog({
      actor,
      action: "update",
      module: "customers",
      recordId: "customer-1",
      recordReference: "Customer customer-1",
      summary: "Customer profile updated",
      changes,
      session
    });

    assert.equal(captured.length, 1);
    assert.equal(captured[0].options.session, session);
    assert.equal(captured[0].options.ordered, true);
    assert.deepEqual(
      captured[0].documents[0].changes.map(({ field }) => field),
      ["isActive", "mobileChanged", "emailChanged"]
    );
    assert.equal(JSON.stringify(captured[0].documents).includes("9999999999"), false);
    assert.equal(JSON.stringify(captured[0].documents).includes("private@example.test"), false);
  } finally {
    AuditLog.create = originalCreate;
    if (readyStateDescriptor) {
      Object.defineProperty(mongoose.connection, "readyState", readyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("audit log model rejects document updates and delete query operations", async () => {
  const log = new AuditLog({
    actor: {
      userId: new mongoose.Types.ObjectId(),
      name: "Admin",
      role: "Admin"
    },
    action: "login",
    module: "auth",
    recordId: "user-1",
    summary: "User logged in"
  });
  log.isNew = false;
  await assert.rejects(log.save(), /append-only/i);
  await assert.rejects(
    AuditLog.deleteMany({}),
    /append-only/i
  );
});

test("audit routes reject unauthenticated requests and the admin guard blocks staff roles", async () => {
  const server = app.listen(0);
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/v1/audit-logs`
    );
    assert.equal(response.status, 401);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
  }

  let authorizationError;
  requireAdmin(
    { user: { role: "Cashier" } },
    {},
    (error) => {
      authorizationError = error;
    }
  );
  assert.equal(authorizationError.statusCode, 403);
});
