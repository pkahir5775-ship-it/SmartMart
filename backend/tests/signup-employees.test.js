import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcrypt";
import http from "node:http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import {
  EMPLOYEE_ROLES,
  ROLES,
  USER_STATUSES
} from "../src/constants/roles.js";
import { User } from "../src/models/User.js";
import { Notification } from "../src/models/Notification.js";
import {
  loginUser,
  signupUser
} from "../src/services/auth.service.js";
import {
  approveEmployee,
  disableEmployee,
  enableEmployee,
  rejectEmployee
} from "../src/services/employee.service.js";
import { signupSchema } from "../src/validators/auth.validator.js";

const userId = "507f1f77bcf86cd799439011";
const adminId = "507f1f77bcf86cd799439022";

const validSignup = {
  name: "Riya Sharma",
  mobile: "9876543210",
  email: "riya@example.com",
  password: "SmartMartPass1",
  confirmPassword: "SmartMartPass1",
  role: ROLES.CASHIER
};

const withDatabaseReady = async (run) => {
  const originalReadyState = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });

  try {
    await run();
  } finally {
    if (originalReadyState) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
};

test("signup schema accepts supported staff roles and rejects Admin and injected fields", () => {
  assert.equal(User.schema.path("email").options.unique, true);
  assert.equal(User.schema.path("mobile").options.unique, true);
  assert.equal(User.schema.path("mobile").options.sparse, true);
  assert.equal(User.schema.path("mobile").options.match[0].source, "^[0-9]{10}$");
  assert.equal(signupSchema.safeParse(validSignup).success, true);
  assert.equal(
    signupSchema.safeParse({ ...validSignup, role: ROLES.STORE_MANAGER }).success,
    true
  );
  assert.equal(signupSchema.safeParse({ ...validSignup, role: ROLES.ADMIN }).success, false);
  assert.equal(signupSchema.safeParse({ ...validSignup, role: "Owner" }).success, false);
  assert.equal(signupSchema.safeParse({ ...validSignup, isActive: true }).success, false);
});

test("signup schema rejects missing fields, invalid email/mobile, weak password, and mismatch", () => {
  assert.equal(signupSchema.safeParse({}).success, false);
  assert.equal(
    signupSchema.safeParse({
      ...validSignup,
      email: "not-an-email",
      mobile: "abc",
      password: "weak",
      confirmPassword: "different"
    }).success,
    false
  );
});

test("signup validator accepts exactly ten digits and rejects all other mobile formats", () => {
  assert.equal(signupSchema.safeParse(validSignup).success, true);

  for (const mobile of [
    "987654321",
    "98765432101",
    "98765abc10",
    "98765@3210",
    "+919876543210",
    ""
  ]) {
    assert.equal(
      signupSchema.safeParse({ ...validSignup, mobile }).success,
      false,
      `${JSON.stringify(mobile)} should be rejected`
    );
  }
});

test("signup creates a pending inactive user with a hashed password and no session token", async () => {
  await withDatabaseReady(async () => {
    const originals = {
      find: User.find,
      findOne: User.findOne,
      create: User.create,
      find: Notification.find,
      updateOne: Notification.updateOne
    };
    let createdPayload;
    let createdDocument;
    let duplicateLookup;

    User.find = () => ({
      select: () => ({
        lean: async () => []
      })
    });
    User.findOne = (filter) => {
      duplicateLookup = filter;
      return {
        select: () => ({
          lean: async () => null
        })
      };
    };
    Notification.find = () => ({
      select: () => ({
        lean: async () => []
      })
    });
    Notification.updateOne = async () => ({ upsertedCount: 0 });
    User.create = async (payload) => {
      createdPayload = payload;
      const user = new User(payload);
      await user.validate();
      await User.schema.s.hooks.execPre("save", user, []);
      createdDocument = user;
      return user;
    };

    try {
      const result = await signupUser({
        ...validSignup,
        email: "Riya@Example.com"
      });
      assert.equal(result.user.status, USER_STATUSES.PENDING);
      assert.equal(result.user.role, ROLES.CASHIER);
      assert.equal("token" in result, false);
      assert.equal(createdPayload.isActive, false);
      assert.equal(createdPayload.status, USER_STATUSES.PENDING);
      assert.equal(createdPayload.mobile, "9876543210");
      assert.equal(createdPayload.email, "riya@example.com");
      assert.deepEqual(duplicateLookup.$or, [
        { email: "riya@example.com" },
        { mobile: "9876543210" }
      ]);
      assert.deepEqual(createdPayload.statusHistory[0].status, USER_STATUSES.PENDING);
      assert.equal(await bcrypt.compare(validSignup.password, createdPayload.password), false);
      assert.equal(await bcrypt.compare(validSignup.password, createdDocument.password), true);
    } finally {
      User.find = originals.find;
      User.findOne = originals.findOne;
      User.create = originals.create;
      Notification.find = originals.find;
      Notification.updateOne = originals.updateOne;
    }
  });
});

test("signup blocks Admin directly and rejects duplicate email or mobile", async () => {
  await withDatabaseReady(async () => {
    const originalFindOne = User.findOne;
    const originalCreate = User.create;
    let createCalled = false;
    User.findOne = () => ({
      select: () => ({
        lean: async () => ({ email: validSignup.email })
      })
    });
    User.create = async () => {
      createCalled = true;
      throw new Error("Should not create a duplicate account");
    };

    try {
      await assert.rejects(
        signupUser({ ...validSignup, role: ROLES.ADMIN }),
        (error) => error.statusCode === 400
      );
      await assert.rejects(
        signupUser({ ...validSignup, mobile: "+919876543210" }),
        (error) => error.statusCode === 400
      );
      await assert.rejects(signupUser(validSignup), (error) => error.statusCode === 409);
      assert.equal(createCalled, false);
    } finally {
      User.findOne = originalFindOne;
      User.create = originalCreate;
    }
  });
});

test("signup handles email and mobile unique-index races without exposing database errors", async () => {
  await withDatabaseReady(async () => {
    const originals = {
      findOne: User.findOne,
      create: User.create
    };
    User.findOne = () => ({
      select: () => ({
        lean: async () => null
      })
    });
    User.create = async () => {
      const error = new Error("duplicate index");
      error.code = 11000;
      throw error;
    };

    try {
      await assert.rejects(
        signupUser(validSignup),
        (error) =>
          error.statusCode === 409 &&
          /email or mobile number already exists/i.test(error.message)
      );
    } finally {
      User.findOne = originals.findOne;
      User.create = originals.create;
    }
  });
});

test("login returns status-specific pending, rejected, and disabled errors and accepts active users", async () => {
  await withDatabaseReady(async () => {
    const originalFindOne = User.findOne;
    env.jwtSecret = "signup_employee_test_secret";

    try {
      const runLogin = (status, isActive) => {
        const user = {
          _id: userId,
          name: "Staff Member",
          email: validSignup.email,
          role: ROLES.CASHIER,
          status,
          isActive,
          comparePassword: async () => true
        };
        User.findOne = () => ({ select: async () => user });
        return loginUser({ email: validSignup.email, password: validSignup.password });
      };

      await assert.rejects(
        runLogin(USER_STATUSES.PENDING, false),
        /waiting for Admin approval/i
      );
      await assert.rejects(
        runLogin(USER_STATUSES.REJECTED, false),
        /registration request was rejected/i
      );
      await assert.rejects(
        runLogin(USER_STATUSES.DISABLED, false),
        /account has been disabled/i
      );
      const result = await runLogin(USER_STATUSES.ACTIVE, true);
      assert.ok(result.token);
      assert.equal(result.user.status, USER_STATUSES.ACTIVE);
    } finally {
      User.findOne = originalFindOne;
    }
  });
});

test("employee status changes are atomic and record the responsible Admin", async () => {
  await withDatabaseReady(async () => {
    const originals = {
      findById: User.findById,
      findOneAndUpdate: User.findOneAndUpdate
    };
    const employee = {
      _id: userId,
      name: "Riya Sharma",
      email: validSignup.email,
      mobile: validSignup.mobile,
      role: ROLES.CASHIER,
      status: USER_STATUSES.PENDING,
      isActive: false,
      statusHistory: [{ status: USER_STATUSES.PENDING }]
    };
    let updateArguments;

    User.findById = async () => employee;
    User.findOneAndUpdate = async (filter, update, options) => {
      updateArguments = { filter, update, options };
      return {
        ...employee,
        ...update.$set,
        statusHistory: [...employee.statusHistory, update.$push.statusHistory]
      };
    };

    try {
      const approved = await approveEmployee({ employeeId: userId, adminId });
      assert.equal(approved.status, USER_STATUSES.ACTIVE);
      assert.equal(approved.isActive, true);
      assert.equal(updateArguments.filter.role.$in.length, EMPLOYEE_ROLES.length);
      assert.equal(updateArguments.update.$push.statusHistory.changedBy, adminId);
      assert.equal(updateArguments.options.runValidators, true);
      employee.status = USER_STATUSES.ACTIVE;
      employee.isActive = true;
      await assert.rejects(
        rejectEmployee({ employeeId: userId, adminId }),
        /is active/
      );

      employee.status = USER_STATUSES.DISABLED;
      employee.isActive = false;
      const reenabled = await enableEmployee({ employeeId: userId, adminId });
      assert.equal(reenabled.status, USER_STATUSES.ACTIVE);
      employee.status = USER_STATUSES.ACTIVE;
      employee.isActive = true;
      const disabled = await disableEmployee({ employeeId: userId, adminId });
      assert.equal(disabled.status, USER_STATUSES.DISABLED);

      employee.status = USER_STATUSES.PENDING;
      employee.isActive = false;
      const rejected = await rejectEmployee({ employeeId: userId, adminId });
      assert.equal(rejected.status, USER_STATUSES.REJECTED);
    } finally {
      User.findById = originals.findById;
      User.findOneAndUpdate = originals.findOneAndUpdate;
    }
  });
});

test("employee management cannot target Admin accounts or the signed-in Admin", async () => {
  await withDatabaseReady(async () => {
    const originalFindById = User.findById;
    try {
      User.findById = async () => ({
        _id: adminId,
        role: ROLES.ADMIN,
        status: USER_STATUSES.ACTIVE,
        isActive: true
      });
      await assert.rejects(
        disableEmployee({ employeeId: adminId, adminId }),
        /cannot change your own Admin account/i
      );

      User.findById = async () => ({
        _id: userId,
        role: ROLES.ADMIN,
        status: USER_STATUSES.ACTIVE,
        isActive: true
      });
      await assert.rejects(
        disableEmployee({ employeeId: userId, adminId }),
        /Only Cashier and Store Manager/
      );
    } finally {
      User.findById = originalFindById;
    }
  });
});

test("non-Admin JWTs cannot approve, reject, disable, or enable employees", async () => {
  await withDatabaseReady(async () => {
    const originalFindById = User.findById;
    const originalReadyState = Object.getOwnPropertyDescriptor(
      mongoose.connection,
      "readyState"
    );
    env.jwtSecret = "employee_route_test_secret";
    User.findById = async (id) => ({
      _id: id,
      name: "Staff Member",
      email: "staff@example.com",
      role: id === adminId ? ROLES.STORE_MANAGER : ROLES.CASHIER,
      isActive: true,
      status: USER_STATUSES.ACTIVE
    });
    Object.defineProperty(mongoose.connection, "readyState", {
      configurable: true,
      get: () => 1
    });

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}/api/v1/employees/${userId}`;
    const actions = ["approve", "reject", "disable", "enable"];

    try {
      for (const roleId of [userId, adminId]) {
        const roleToken = jwt.sign(
          { sub: roleId, role: roleId === adminId ? ROLES.STORE_MANAGER : ROLES.CASHIER },
          env.jwtSecret,
          { expiresIn: "1h" }
        );
        for (const action of actions) {
          const response = await fetch(`${baseUrl}/${action}`, {
            method: "POST",
            headers: { Authorization: `Bearer ${roleToken}` }
          });
          assert.equal(response.status, 403, `${action} must be Admin-only`);
        }
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
      User.findById = originalFindById;
      if (originalReadyState) {
        Object.defineProperty(mongoose.connection, "readyState", originalReadyState);
      } else {
        delete mongoose.connection.readyState;
      }
    }
  });
});
