import assert from "node:assert/strict";
import test from "node:test";
import http from "node:http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { ROLES, USER_STATUSES } from "../constants/roles.js";
import { Notification } from "../models/Notification.js";
import { User } from "../models/User.js";
import app from "../app.js";

test("notification APIs allow Admin and StoreManager but deny Cashier", async () => {
  const originalSecret = env.jwtSecret;
  const originalUserFindById = User.findById;
  const originalNotificationFind = Notification.find;
  const originalNotificationCountDocuments = Notification.countDocuments;
  const readyStateDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const users = new Map(
    [ROLES.ADMIN, ROLES.STORE_MANAGER, ROLES.CASHIER].map((role) => {
      const _id = new mongoose.Types.ObjectId();
      return [
        _id.toString(),
        { _id, role, isActive: true, status: USER_STATUSES.ACTIVE }
      ];
    })
  );

  env.jwtSecret = "test_only_notification_route_secret";
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  User.findById = async (id) => users.get(id.toString()) || null;
  Notification.find = () => ({
    select() {
      return this;
    },
    sort() {
      return this;
    },
    skip() {
      return this;
    },
    limit() {
      return this;
    },
    lean: async () => []
  });
  Notification.countDocuments = async () => 0;

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/notifications`;
  const tokenFor = (user) =>
    jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtSecret, {
      expiresIn: "1h"
    });

  try {
    for (const role of [ROLES.ADMIN, ROLES.STORE_MANAGER]) {
      const user = [...users.values()].find((item) => item.role === role);
      const response = await fetch(baseUrl, {
        headers: { Authorization: `Bearer ${tokenFor(user)}` }
      });
      assert.equal(response.status, 200);
      const payload = await response.json();
      assert.equal(payload.data.unreadCount, 0);
    }

    const cashier = [...users.values()].find((item) => item.role === ROLES.CASHIER);
    const denied = await fetch(baseUrl, {
      headers: { Authorization: `Bearer ${tokenFor(cashier)}` }
    });
    assert.equal(denied.status, 403);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
    env.jwtSecret = originalSecret;
    User.findById = originalUserFindById;
    Notification.find = originalNotificationFind;
    Notification.countDocuments = originalNotificationCountDocuments;
    if (readyStateDescriptor) {
      Object.defineProperty(mongoose.connection, "readyState", readyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});
