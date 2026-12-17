import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAuditLogQuery,
  formatAuditLogDate,
  formatAuditLogValue
} from "./auditLogs.utils.js";

test("audit log query includes all selected server-side filters and pagination", () => {
  const filters = {
    search: "return",
    userId: "507f1f77bcf86cd799439011",
    role: "Cashier",
    module: "sales-returns",
    action: "return",
    dateFrom: "2026-01-01",
    dateTo: "2026-01-31"
  };

  assert.deepEqual(buildAuditLogQuery(filters, 3, 10), {
    ...filters,
    page: 3,
    limit: 10
  });
});

test("audit detail formatting safely renders empty values and invalid dates", () => {
  assert.equal(formatAuditLogValue(null), "—");
  assert.equal(formatAuditLogValue(false), "No");
  assert.equal(formatAuditLogValue(12), "12");
  assert.equal(formatAuditLogDate("invalid"), "—");
});
