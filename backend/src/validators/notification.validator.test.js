import assert from "node:assert/strict";
import test from "node:test";
import {
  notificationIdParamsSchema,
  notificationQuerySchema
} from "./notification.validator.js";

test("notification query defaults to the first page and a bounded page size", () => {
  assert.deepEqual(notificationQuerySchema.parse({}), { page: 1, limit: 20 });
  assert.deepEqual(
    notificationQuerySchema.parse({ page: "3", limit: "50" }),
    { page: 3, limit: 50 }
  );
  assert.equal(notificationQuerySchema.safeParse({ limit: "51" }).success, false);
  assert.equal(notificationQuerySchema.safeParse({ page: "0" }).success, false);
});

test("notification IDs require a 24-character hexadecimal ObjectId", () => {
  assert.equal(
    notificationIdParamsSchema.safeParse({ id: "0123456789abcdef01234567" }).success,
    true
  );
  assert.equal(notificationIdParamsSchema.safeParse({ id: "invalid" }).success, false);
});
