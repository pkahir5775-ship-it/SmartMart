import assert from "node:assert/strict";
import test from "node:test";
import { ROLES } from "../constants/roles.js";
import {
  getNotificationDestination,
  openNotification
} from "./notificationNavigation.js";

const recordId = "507f1f77bcf86cd799439011";

test("notification destinations use existing routes and record IDs", () => {
  assert.deepEqual(
    getNotificationDestination(
      { type: "sale", recordType: "Sale", recordId },
      ROLES.CASHIER
    ),
    { path: `/sales/${recordId}` }
  );
  assert.deepEqual(
    getNotificationDestination(
      { type: "expiry", recordType: "InventoryBatch", recordId },
      ROLES.STORE_MANAGER
    ),
    {
      path: "/inventory",
      state: {
        notificationTarget: { type: "expiry", recordId }
      }
    }
  );
  assert.deepEqual(
    getNotificationDestination(
      { type: "low_stock", recordType: "Product", recordId },
      ROLES.STORE_MANAGER
    ),
    {
      path: "/inventory",
      state: {
        notificationTarget: { type: "low_stock", recordId }
      }
    }
  );
  assert.deepEqual(
    getNotificationDestination(
      { type: "purchase_order", recordType: "PurchaseOrder", recordId },
      ROLES.ADMIN
    ),
    {
      path: "/purchases",
      state: {
        notificationTarget: { type: "purchase_order", recordId }
      }
    }
  );
  assert.deepEqual(
    getNotificationDestination(
      { type: "goods_receipt", recordType: "GoodsReceipt", recordId },
      ROLES.ADMIN
    ),
    {
      path: "/purchases",
      state: {
        notificationTarget: { type: "goods_receipt", recordId }
      }
    }
  );
  assert.deepEqual(
    getNotificationDestination(
      { type: "supplier_payment", recordType: "SupplierPayment", recordId },
      ROLES.ADMIN
    ),
    {
      path: "/supplier-payments",
      state: {
        notificationTarget: { type: "supplier_payment", recordId }
      }
    }
  );
});

test("notification destinations reject unauthorized, malformed, and mismatched records", () => {
  assert.equal(
    getNotificationDestination(
      { type: "low_stock", recordType: "Product", recordId },
      ROLES.CASHIER
    ),
    null
  );
  assert.equal(
    getNotificationDestination(
      { type: "sale", recordType: "Product", recordId },
      ROLES.ADMIN
    ),
    null
  );
  assert.equal(
    getNotificationDestination(
      { type: "sale", recordType: "Sale", recordId: "../../employees" },
      ROLES.ADMIN
    ),
    null
  );
});

test("opening an unread notification marks it read before navigating", async () => {
  const calls = [];
  const opened = await openNotification(
    {
      _id: "notification-1",
      isRead: false,
      type: "sale",
      recordType: "Sale",
      recordId
    },
    ROLES.ADMIN,
    {
      markRead: async (id, knownUnread) => calls.push(["read", id, knownUnread]),
      navigate: (...args) => calls.push(["navigate", ...args])
    }
  );

  assert.equal(opened, true);
  assert.deepEqual(calls, [
    ["read", "notification-1", true],
    ["navigate", `/sales/${recordId}`]
  ]);
});

test("opening an unauthorized destination does not navigate", async () => {
  let navigated = false;
  const opened = await openNotification(
    {
      _id: "notification-2",
      isRead: true,
      type: "low_stock",
      recordType: "Product",
      recordId
    },
    ROLES.CASHIER,
    {
      markRead: async () => assert.fail("Read notifications need no update"),
      navigate: () => {
        navigated = true;
      }
    }
  );

  assert.equal(opened, false);
  assert.equal(navigated, false);
});

test("a failed mark-as-read request prevents navigation", async () => {
  let navigated = false;
  await assert.rejects(
    openNotification(
      {
        _id: "notification-3",
        isRead: false,
        type: "sale",
        recordType: "Sale",
        recordId
      },
      ROLES.ADMIN,
      {
        markRead: async () => {
          throw new Error("Request failed");
        },
        navigate: () => {
          navigated = true;
        }
      }
    ),
    /Request failed/
  );
  assert.equal(navigated, false);
});
