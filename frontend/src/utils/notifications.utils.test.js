import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_NOTIFICATIONS,
  mergeNotificationList
} from "./notifications.utils.js";

test("notification list merge deduplicates socket events by persisted ID", () => {
  const first = { _id: "n1", title: "First" };
  const current = [first];

  assert.equal(mergeNotificationList(current, { _id: "n1", title: "Duplicate" }), current);
});

test("notification list merge retains newest items within the display limit", () => {
  const current = Array.from({ length: MAX_NOTIFICATIONS }, (_, index) => ({
    _id: `n${index + 1}`
  }));
  const merged = mergeNotificationList(current, { _id: "new" });

  assert.equal(merged.length, MAX_NOTIFICATIONS);
  assert.equal(merged[0]._id, "new");
  assert.equal(merged.at(-1)._id, `n${MAX_NOTIFICATIONS - 1}`);
});

test("notification list merge ignores events without a persisted ID", () => {
  const current = [{ _id: "n1" }];
  assert.equal(mergeNotificationList(current, { title: "Invalid" }), current);
});
