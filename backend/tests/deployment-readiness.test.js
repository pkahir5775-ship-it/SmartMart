import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { env, validateEnv } from "../src/config/env.js";
import {
  allowedClientOrigins,
  corsOptions
} from "../src/config/cors.js";
import { getHealthStatus } from "../src/controllers/health.controller.js";
import { errorHandler } from "../src/middleware/error.middleware.js";

const originalEnv = { ...env };
const restoreEnv = () => Object.assign(env, originalEnv);
const backendDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("production environment validation rejects missing and weak secrets without returning values", () => {
  Object.assign(env, {
    nodeEnv: "production",
    mongodbUri: "",
    jwtSecret: "short",
    jwtRefreshSecret: "your_jwt_refresh_secret"
  });

  const invalid = validateEnv();
  assert.equal(invalid.isValid, false);
  assert.deepEqual(invalid.unconfigured, [
    "MONGODB_URI",
    "JWT_SECRET",
    "JWT_REFRESH_SECRET"
  ]);
  assert.doesNotMatch(JSON.stringify(invalid), /short|your_jwt_refresh_secret/);

  Object.assign(env, {
    mongodbUri: "mongodb+srv://example.invalid/smartmart",
    jwtSecret: "a".repeat(32),
    jwtRefreshSecret: "b".repeat(32)
  });
  assert.deepEqual(validateEnv(), { isValid: true, unconfigured: [] });
  restoreEnv();
});

test("production health reports not ready when the configured database disconnects", async () => {
  const originalReadyState = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  Object.assign(env, {
    nodeEnv: "production",
    mongodbUri: "mongodb+srv://example.invalid/smartmart"
  });
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 0
  });

  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  try {
    await getHealthStatus({}, response, (error) => {
      throw error;
    });
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.data.status, "not_ready");
    assert.equal(response.body.data.database, "disconnected");
  } finally {
    restoreEnv();
    if (originalReadyState) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("development health remains available without a database connection", async () => {
  const originalReadyState = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  Object.assign(env, {
    nodeEnv: "development",
    mongodbUri: ""
  });
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 0
  });

  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  try {
    await getHealthStatus({}, response, (error) => {
      throw error;
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.data.databaseConfigured, false);
  } finally {
    restoreEnv();
    if (originalReadyState) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});

test("production server exits before listening when required config is absent", () => {
  const result = spawnSync(
    process.execPath,
    [resolve(backendDirectory, "src", "server.js")],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      env: {
        ...process.env,
        NODE_ENV: "production",
        MONGODB_URI: "",
        JWT_SECRET: "",
        JWT_REFRESH_SECRET: "",
        CLIENT_URL: "http://localhost:8080",
        PORT: "5000",
        TRUST_PROXY: "0"
      }
    }
  );
  const output = `${result.stdout}${result.stderr}`;

  assert.equal(result.status, 1);
  assert.match(output, /MONGODB_URI, JWT_SECRET, JWT_REFRESH_SECRET/);
  assert.doesNotMatch(output, /listening on port/);
});

test("CORS rejection is a generic forbidden response", () => {
  let corsError;
  corsOptions.origin("https://untrusted.example", (error) => {
    corsError = error;
  });

  assert.equal(corsError.statusCode, 403);
  assert.equal(corsError.message, "Origin is not allowed by CORS");
  assert.doesNotMatch(corsError.message, /untrusted\.example/);
});

test("CORS allows the exact production frontend origin with credentials", () => {
  let corsError;
  let allowed;
  corsOptions.origin("https://smart-mart-kappa.vercel.app", (error, value) => {
    corsError = error;
    allowed = value;
  });

  assert.equal(corsError, null);
  assert.equal(allowed, true);
  assert.equal(corsOptions.credentials, true);
  assert.ok(allowedClientOrigins.includes("https://smart-mart-kappa.vercel.app"));
});

test("production API errors hide internal messages and details", () => {
  const originalError = console.error;
  const logEntries = [];
  console.error = (...entries) => logEntries.push(entries.join(" "));
  Object.assign(env, { nodeEnv: "production" });

  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  try {
    errorHandler(
      { name: "Error", message: "private internal failure detail" },
      {},
      response,
      () => {}
    );
    assert.equal(response.statusCode, 500);
    assert.equal(response.body.message, "Internal server error");
    assert.deepEqual(response.body.errors, []);
    assert.doesNotMatch(JSON.stringify(response.body), /private internal failure detail/);
    assert.doesNotMatch(logEntries.join(" "), /private internal failure detail/);
  } finally {
    console.error = originalError;
    restoreEnv();
  }
});
