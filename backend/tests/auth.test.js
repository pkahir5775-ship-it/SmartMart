import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env.js";
import { ROLES } from "../src/constants/roles.js";
import { User } from "../src/models/User.js";
import {
  changePasswordSchema,
  loginSchema,
  setupAdminSchema
} from "../src/validators/auth.validator.js";
import {
  authorizeRoles,
  requireAdmin,
  requirePosAccess,
  requireStoreManagement
} from "../src/middleware/role.middleware.js";
import mongoose from "mongoose";
import { verifyJWT } from "../src/middleware/auth.middleware.js";
import app from "../src/app.js";

test("User model validates required fields, role enum, and strips password on toJSON", async () => {
  const invalidUser = new User({});
  await assert.rejects(invalidUser.validate(), (err) => {
    assert.ok(err.errors.name);
    assert.ok(err.errors.email);
    assert.ok(err.errors.password);
    return true;
  });

  const badRoleUser = new User({
    name: "Test",
    email: "test@smartmart.com",
    password: "password123",
    role: "SuperHacker"
  });
  await assert.rejects(badRoleUser.validate(), (roleErr) => {
    assert.ok(roleErr.errors.role);
    return true;
  });

  const hashed = await bcrypt.hash("secret123", 4);
  const validUser = new User({
    name: "Admin User",
    email: "admin@smartmart.com",
    password: hashed,
    role: ROLES.ADMIN
  });
  await validUser.validate();
  assert.equal(await validUser.comparePassword("secret123"), true);
  assert.equal(await validUser.comparePassword("wrongpass"), false);

  const json = validUser.toJSON();
  assert.equal("password" in json, false);
});

test("Auth validators reject missing fields, invalid emails, and matching new password", () => {
  const badLogin = loginSchema.safeParse({ email: "not-an-email", password: "" });
  assert.equal(badLogin.success, false);

  const badSetup = setupAdminSchema.safeParse({
    name: "A",
    email: "owner@smartmart.com",
    password: "123"
  });
  assert.equal(badSetup.success, false);

  const samePw = changePasswordSchema.safeParse({
    currentPassword: "password123",
    newPassword: "password123"
  });
  assert.equal(samePw.success, false);

  const goodLogin = loginSchema.safeParse({
    email: "OWNER@SmartMart.com",
    password: "password123"
  });
  assert.equal(goodLogin.success, true);
  assert.equal(goodLogin.data.email, "owner@smartmart.com");
});

test("RBAC middleware enforces Admin, StoreManager, and Cashier boundaries", () => {
  const runGuard = (middleware, user) =>
    new Promise((resolve) => {
      const req = user ? { user } : {};
      middleware(req, {}, (err) => resolve(err || null));
    });

  return Promise.all([
    runGuard(requireAdmin, { role: ROLES.ADMIN }).then((err) => assert.equal(err, null)),
    runGuard(requireAdmin, { role: ROLES.STORE_MANAGER }).then((err) =>
      assert.equal(err.statusCode, 403)
    ),
    runGuard(requireAdmin, { role: ROLES.CASHIER }).then((err) =>
      assert.equal(err.statusCode, 403)
    ),
    runGuard(requireStoreManagement, { role: ROLES.STORE_MANAGER }).then((err) =>
      assert.equal(err, null)
    ),
    runGuard(requireStoreManagement, { role: ROLES.CASHIER }).then((err) =>
      assert.equal(err.statusCode, 403)
    ),
    runGuard(requirePosAccess, { role: ROLES.CASHIER }).then((err) =>
      assert.equal(err, null)
    ),
    runGuard(authorizeRoles(ROLES.ADMIN), null).then((err) =>
      assert.equal(err.statusCode, 401)
    )
  ]);
});

test("HTTP auth routes enforce validation and Bearer token checks", async () => {
  env.jwtSecret = "test_only_jwt_secret_for_unit_test";

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  try {
    // 1. Missing fields on login -> 400
    const missingLogin = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "", password: "" })
    });
    assert.equal(missingLogin.status, 400);

    const publicAdminSignup = await fetch(`${baseUrl}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Public Admin",
        mobile: "+919876543210",
        email: "public-admin@example.com",
        password: "SmartMartPass1",
        confirmPassword: "SmartMartPass1",
        role: ROLES.ADMIN
      })
    });
    assert.equal(publicAdminSignup.status, 400);

    // 2. Missing token on /auth/me -> 401
    const noTokenMe = await fetch(`${baseUrl}/auth/me`);
    assert.equal(noTokenMe.status, 401);

    // 3. Invalid token on /auth/me -> 401
    const badTokenMe = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: "Bearer invalid.jwt.token" }
    });
    assert.equal(badTokenMe.status, 401);

    // 4. Expired token on /auth/me -> 401
    const expiredToken = jwt.sign(
      { sub: "507f1f77bcf86cd799439011", role: ROLES.ADMIN },
      env.jwtSecret,
      { expiresIn: -10 }
    );
    const expiredMe = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${expiredToken}` }
    });
    assert.equal(expiredMe.status, 401);
    const expiredBody = await expiredMe.json();
    assert.match(expiredBody.message, /expired/i);

    // 5. Missing token on /auth/change-password and /auth/logout -> 401
    const noTokenChangePw = await fetch(`${baseUrl}/auth/change-password`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: "old", newPassword: "newpassword1" })
    });
    assert.equal(noTokenChangePw.status, 401);

    const noTokenLogout = await fetch(`${baseUrl}/auth/logout`, { method: "POST" });
    assert.equal(noTokenLogout.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("verifyJWT enforces user existence and active status", async () => {
  env.jwtSecret = "test_only_jwt_secret_for_unit_test";
  const token = jwt.sign(
    { sub: "507f1f77bcf86cd799439011", role: ROLES.CASHIER },
    env.jwtSecret,
    { expiresIn: "1h" }
  );

  const originalFindById = User.findById;
  const originalReadyStateDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });

  const runVerify = (accessToken) =>
    new Promise((resolve) => {
      const req = { headers: { authorization: `Bearer ${accessToken}` } };
      verifyJWT(req, {}, (err) => resolve({ err: err || null, req }));
    });

  try {
    User.findById = async () => null;
    const missingResult = await runVerify(token);
    assert.equal(missingResult.err.statusCode, 401);

    User.findById = async () => ({ _id: "507f1f77bcf86cd799439011", role: ROLES.CASHIER, isActive: false });
    const inactiveResult = await runVerify(token);
    assert.equal(inactiveResult.err.statusCode, 403);

    User.findById = async () => ({
      _id: "507f1f77bcf86cd799439011",
      role: ROLES.CASHIER,
      isActive: false,
      status: "Disabled"
    });
    const disabledResult = await runVerify(token);
    assert.equal(disabledResult.err.statusCode, 403);
    assert.match(disabledResult.err.message, /account has been disabled/i);

    for (const role of Object.values(ROLES)) {
      const roleToken = jwt.sign(
        { sub: "507f1f77bcf86cd799439011", role },
        env.jwtSecret,
        { expiresIn: "1h" }
      );
      User.findById = async () => ({
        _id: "507f1f77bcf86cd799439011",
        role,
        isActive: true
      });
      const activeResult = await runVerify(roleToken);
      assert.equal(activeResult.err, null);
      assert.equal(activeResult.req.user.role, role);
    }
  } finally {
    User.findById = originalFindById;
    if (originalReadyStateDescriptor) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});
