import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import test from "node:test";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import { SERVER_LISTEN_HOST } from "../src/config/network.js";
import { initSocket } from "../src/config/socket.js";
import { USER_STATUSES, ROLES } from "../src/constants/roles.js";
import { User } from "../src/models/User.js";

const USER_ID = "507f1f77bcf86cd799439011";

const connectSocket = (url, token) =>
  new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error("Socket.IO connection timed out."));
    }, 3000);

    socket.addEventListener("message", ({ data }) => {
      const packet = String(data);
      if (packet.startsWith("0{")) {
        socket.send(`40${JSON.stringify({ token })}`);
      } else if (packet.startsWith("40{")) {
        clearTimeout(timeout);
        socket.close();
        resolve(packet);
      } else if (packet.startsWith("44")) {
        clearTimeout(timeout);
        socket.close();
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

test("dual-stack listener serves authenticated API and Socket.IO on IPv4 and IPv6", async () => {
  const previousSecret = env.jwtSecret;
  const originalFindById = User.findById;
  const originalReadyStateDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const user = {
    _id: new mongoose.Types.ObjectId(USER_ID),
    name: "Network Test User",
    email: "network-test@smartmart.test",
    role: ROLES.ADMIN,
    isActive: true,
    status: USER_STATUSES.ACTIVE,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z")
  };
  const userQuery = {
    select: async () => user,
    then: (resolve, reject) => Promise.resolve(user).then(resolve, reject)
  };
  const server = http.createServer(app);

  env.jwtSecret = "test_only_dual_stack_server_secret";
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  User.findById = () => userQuery;

  let io;
  try {
    io = initSocket(server);
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, SERVER_LISTEN_HOST, resolve);
    });
    const port = server.address().port;
    const token = jwt.sign(
      { sub: USER_ID, role: ROLES.ADMIN },
      env.jwtSecret,
      { expiresIn: "1h" }
    );

    for (const host of ["[::1]", "127.0.0.1"]) {
      const response = await fetch(
        `http://${host}:${port}/api/v1/auth/me`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      assert.equal(response.status, 200);
      assert.equal((await response.json()).data.user.role, ROLES.ADMIN);

      const socketAck = await connectSocket(
        `ws://${host}:${port}/socket.io/?EIO=4&transport=websocket`,
        token
      );
      assert.match(socketAck, /^40\{"sid":/);
    }

    const unauthorized = await fetch(
      `http://127.0.0.1:${port}/api/v1/auth/me`
    );
    assert.equal(unauthorized.status, 401);
  } finally {
    if (io) {
      await new Promise((resolve) => io.close(resolve));
    } else if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
    User.findById = originalFindById;
    env.jwtSecret = previousSecret;
    if (originalReadyStateDescriptor) {
      Object.defineProperty(
        mongoose.connection,
        "readyState",
        originalReadyStateDescriptor
      );
    } else {
      delete mongoose.connection.readyState;
    }
  }
});
