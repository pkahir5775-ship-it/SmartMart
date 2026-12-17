import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import test from "node:test";
import { env } from "../src/config/env.js";
import { DASHBOARD_EVENTS } from "../src/constants/dashboardEvents.js";
import { ROLES, USER_STATUSES } from "../src/constants/roles.js";
import { initSocket } from "../src/config/socket.js";
import { Category } from "../src/models/Category.js";
import { Coupon } from "../src/models/Coupon.js";
import { Customer } from "../src/models/Customer.js";
import { Supplier } from "../src/models/Supplier.js";
import { User } from "../src/models/User.js";
import { emitNotifications } from "../src/services/notification.service.js";
import { emitDashboardEvent } from "../src/services/dashboardEvent.service.js";
import { createCategory } from "../src/services/category.service.js";
import { createCustomer } from "../src/services/customer.service.js";
import { createCoupon } from "../src/services/coupon.service.js";
import { createSupplier } from "../src/services/supplier.service.js";

const USER_IDS = Object.freeze({
  [ROLES.ADMIN]: "507f1f77bcf86cd799439011",
  [ROLES.STORE_MANAGER]: "507f1f77bcf86cd799439012",
  [ROLES.CASHIER]: "507f1f77bcf86cd799439013"
});

const waitForSocketEvent = (socket, eventName, timeoutMs = 1000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener("message", onMessage);
      reject(new Error(`Timed out waiting for ${eventName}.`));
    }, timeoutMs);
    const onMessage = ({ data }) => {
      const packet = String(data);
      if (!packet.startsWith("42")) return;
      const [receivedName, payload] = JSON.parse(packet.slice(2));
      if (receivedName !== eventName) return;
      clearTimeout(timer);
      socket.removeEventListener("message", onMessage);
      resolve(payload);
    };
    socket.addEventListener("message", onMessage);
  });

const assertNoSocketEvent = async (socket, eventName, durationMs = 100) => {
  const event = waitForSocketEvent(socket, eventName, durationMs);
  await assert.rejects(event, new RegExp(`Timed out waiting for ${eventName}`));
};

const connectSocket = (url, token) =>
  new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error("Socket.IO connection timed out."));
    }, 3000);
    let authenticated = false;

    socket.addEventListener("message", ({ data }) => {
      const packet = String(data);
      if (packet.startsWith("0{") && !authenticated) {
        authenticated = true;
        socket.send(`40${JSON.stringify({ token })}`);
      } else if (packet.startsWith("40{")) {
        clearTimeout(timeout);
        resolve(socket);
      } else if (packet.startsWith("44")) {
        clearTimeout(timeout);
        reject(new Error(`Socket.IO rejected the connection: ${packet}`));
      } else if (packet === "2") {
        socket.send("3");
      }
    });

    socket.addEventListener("error", () => {
      clearTimeout(timeout);
      reject(new Error("Socket.IO transport connection failed."));
    });
  });

test("dashboard events use role rooms, minimal payloads, and preserve notifications", async () => {
  const previousSecret = env.jwtSecret;
  const originalCategoryFindOne = Category.findOne;
  const originalCategoryCreate = Category.create;
  const originalCustomerFindOne = Customer.findOne;
  const originalCustomerCreate = Customer.create;
  const originalCouponCreate = Coupon.create;
  const originalSupplierFindOne = Supplier.findOne;
  const originalSupplierCreate = Supplier.create;
  const originalUserFindById = User.findById;
  const readyStateDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const usersById = new Map(
    Object.entries(USER_IDS).map(([role, id]) => [
      id,
      {
        _id: new mongoose.Types.ObjectId(id),
        role,
        isActive: true,
        status: USER_STATUSES.ACTIVE
      }
    ])
  );
  const server = http.createServer();
  const clients = [];
  let io;

  env.jwtSecret = "test_only_dashboard_event_secret";
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  User.findById = (id) => ({
    select: async () => usersById.get(id.toString())
  });

  try {
    io = initSocket(server);
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const port = server.address().port;

    for (const [role, id] of Object.entries(USER_IDS)) {
      const token = jwt.sign({ sub: id }, env.jwtSecret, { expiresIn: "1h" });
      clients.push({
        role,
        socket: await connectSocket(
          `ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`,
          token
        )
      });
    }

    const byRole = (role) => clients.find((client) => client.role === role).socket;
    const purchaseEvent = DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED;
    const adminPurchase = waitForSocketEvent(byRole(ROLES.ADMIN), purchaseEvent);
    const managerPurchase = waitForSocketEvent(
      byRole(ROLES.STORE_MANAGER),
      purchaseEvent
    );
    const cashierPurchase = assertNoSocketEvent(
      byRole(ROLES.CASHIER),
      purchaseEvent
    );
    const purchaseId = new mongoose.Types.ObjectId().toString();
    emitDashboardEvent(purchaseEvent, purchaseId);

    assert.deepEqual(await adminPurchase, { recordId: purchaseId });
    assert.deepEqual(await managerPurchase, { recordId: purchaseId });
    await cashierPurchase;

    const inventoryEvent = DASHBOARD_EVENTS.INVENTORY_CHANGED;
    const inventoryReceipts = clients.map(({ socket }) =>
      waitForSocketEvent(socket, inventoryEvent)
    );
    const inventoryId = new mongoose.Types.ObjectId().toString();
    emitDashboardEvent(inventoryEvent, inventoryId);
    for (const receipt of inventoryReceipts) {
      assert.deepEqual(await receipt, { recordId: inventoryId });
    }

    const roleCases = [
      [DASHBOARD_EVENTS.SUPPLIERS_CHANGED, [ROLES.ADMIN, ROLES.STORE_MANAGER]],
      [DASHBOARD_EVENTS.CUSTOMERS_CHANGED, Object.values(ROLES)],
      [DASHBOARD_EVENTS.COUPONS_CHANGED, Object.values(ROLES)],
      [DASHBOARD_EVENTS.COUPON_REDEMPTIONS_CHANGED, Object.values(ROLES)],
      [DASHBOARD_EVENTS.LOYALTY_CHANGED, Object.values(ROLES)],
      [DASHBOARD_EVENTS.LOYALTY_SETTINGS_CHANGED, Object.values(ROLES)],
      [DASHBOARD_EVENTS.EMPLOYEES_CHANGED, [ROLES.ADMIN]],
      [DASHBOARD_EVENTS.AUDIT_LOGS_CHANGED, [ROLES.ADMIN]]
    ];
    for (const [eventName, allowedRoles] of roleCases) {
      const eventId = new mongoose.Types.ObjectId().toString();
      const deliveries = clients.map(({ role, socket }) =>
        allowedRoles.includes(role)
          ? waitForSocketEvent(socket, eventName).then((payload) => {
              assert.deepEqual(payload, { recordId: eventId });
            })
          : assertNoSocketEvent(socket, eventName)
      );
      emitDashboardEvent(eventName, eventId);
      await Promise.all(deliveries);
    }

    const incomingNotification = waitForSocketEvent(
      byRole(ROLES.ADMIN),
      "notifications:new"
    );
    const managerNotification = assertNoSocketEvent(
      byRole(ROLES.STORE_MANAGER),
      "notifications:new"
    );
    emitNotifications([
      {
        _id: new mongoose.Types.ObjectId(),
        recipientId: USER_IDS[ROLES.ADMIN],
        eventKey: "test-event",
        title: "Test notification",
        message: "Notification delivery remains available."
      }
    ]);
    const notification = await incomingNotification;
    assert.equal(notification.title, "Test notification");
    assert.equal("recipientId" in notification, false);
    assert.equal("eventKey" in notification, false);
    await managerNotification;

    Category.findOne = () => ({ collation: async () => null });
    const categoryId = new mongoose.Types.ObjectId();
    Category.create = async (category) => ({ ...category, _id: categoryId });
    const cashierCategory = waitForSocketEvent(
      byRole(ROLES.CASHIER),
      DASHBOARD_EVENTS.CATEGORIES_CHANGED
    );
    const createdCategory = await createCategory({ name: "Live category" });
    assert.equal(createdCategory._id, categoryId);
    assert.deepEqual(await cashierCategory, { recordId: categoryId.toString() });

    Category.create = async () => {
      throw new Error("Category persistence failed.");
    };
    await assert.rejects(
      createCategory({ name: "Failed category" }),
      /Category persistence failed/
    );
    await assertNoSocketEvent(
      byRole(ROLES.ADMIN),
      DASHBOARD_EVENTS.CATEGORIES_CHANGED
    );

    Customer.findOne = () => ({ lean: async () => null });
    const customerId = new mongoose.Types.ObjectId();
    Customer.create = async () => ({ _id: customerId });
    const customerEvent = waitForSocketEvent(
      byRole(ROLES.CASHIER),
      DASHBOARD_EVENTS.CUSTOMERS_CHANGED
    );
    const createdCustomer = await createCustomer(
      { name: "Live customer", mobile: "9876543210" },
      USER_IDS[ROLES.ADMIN]
    );
    assert.equal(createdCustomer._id, customerId);
    assert.deepEqual(await customerEvent, { recordId: customerId.toString() });

    Customer.create = async () => {
      throw new Error("Customer persistence failed.");
    };
    await assert.rejects(
      createCustomer({ name: "Failed customer", mobile: "9876543211" }),
      /Customer persistence failed/
    );
    await assertNoSocketEvent(
      byRole(ROLES.ADMIN),
      DASHBOARD_EVENTS.CUSTOMERS_CHANGED
    );

    const couponId = new mongoose.Types.ObjectId();
    Coupon.create = async () => ({ _id: couponId });
    const couponEvent = waitForSocketEvent(
      byRole(ROLES.ADMIN),
      DASHBOARD_EVENTS.COUPONS_CHANGED
    );
    const createdCoupon = await createCoupon(
      { code: "LIVE10", discountType: "percentage", discountValue: 10 },
      USER_IDS[ROLES.ADMIN]
    );
    assert.equal(createdCoupon._id, couponId);
    assert.deepEqual(await couponEvent, { recordId: couponId.toString() });

    Coupon.create = async () => {
      throw new Error("Coupon persistence failed.");
    };
    await assert.rejects(
      createCoupon(
        { code: "FAILED10", discountType: "percentage", discountValue: 10 },
        USER_IDS[ROLES.ADMIN]
      ),
      /Coupon persistence failed/
    );
    await assertNoSocketEvent(byRole(ROLES.ADMIN), DASHBOARD_EVENTS.COUPONS_CHANGED);

    Supplier.findOne = () => ({ lean: async () => null });
    const supplierId = new mongoose.Types.ObjectId();
    Supplier.create = async () => ({ _id: supplierId });
    const supplierEvent = waitForSocketEvent(
      byRole(ROLES.STORE_MANAGER),
      DASHBOARD_EVENTS.SUPPLIERS_CHANGED
    );
    const createdSupplier = await createSupplier({
      name: "Live supplier",
      email: "live@example.test",
      phone: "9876543210"
    });
    assert.equal(createdSupplier._id, supplierId);
    assert.deepEqual(await supplierEvent, { recordId: supplierId.toString() });

    Supplier.create = async () => {
      throw new Error("Supplier persistence failed.");
    };
    await assert.rejects(
      createSupplier({
        name: "Failed supplier",
        email: "failed@example.test",
        phone: "9876543211"
      }),
      /Supplier persistence failed/
    );
    await assertNoSocketEvent(
      byRole(ROLES.ADMIN),
      DASHBOARD_EVENTS.SUPPLIERS_CHANGED
    );

    assert.throws(
      () => emitDashboardEvent("dashboard:unknown:changed", purchaseId),
      /Unsupported dashboard event/
    );
  } finally {
    clients.forEach(({ socket }) => socket.close());
    if (io) {
      await new Promise((resolve) => io.close(resolve));
    } else if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
    Category.findOne = originalCategoryFindOne;
    Category.create = originalCategoryCreate;
    Customer.findOne = originalCustomerFindOne;
    Customer.create = originalCustomerCreate;
    Coupon.create = originalCouponCreate;
    Supplier.findOne = originalSupplierFindOne;
    Supplier.create = originalSupplierCreate;
    User.findById = originalUserFindById;
    env.jwtSecret = previousSecret;
    if (readyStateDescriptor) {
      Object.defineProperty(
        mongoose.connection,
        "readyState",
        readyStateDescriptor
      );
    } else {
      delete mongoose.connection.readyState;
    }
  }
});
