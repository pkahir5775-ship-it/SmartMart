import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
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
import app from "../src/app.js";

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

test("CORS allows SmartMart Vercel previews and only the project's preview hostname pattern", () => {
  const allowedOrigins = [
    "https://smart-mart-redf9vl3n-preet-c7de.vercel.app",
    "https://smart-mart-git-feature-branch-preet-c7de.vercel.app"
  ];

  for (const origin of allowedOrigins) {
    let corsError;
    let allowed;
    corsOptions.origin(origin, (error, value) => {
      corsError = error;
      allowed = value;
    });
    assert.equal(corsError, null);
    assert.equal(allowed, true);
  }

  const rejectedOrigins = [
    "https://other-project-redf9vl3n-preet-c7de.vercel.app",
    "https://smart-mart-redf9vl3n-other.vercel.app",
    "http://smart-mart-git-feature-branch-preet-c7de.vercel.app",
    "https://smart-mart-git-feature-branch-preet-c7de.vercel.app.attacker.test"
  ];

  for (const origin of rejectedOrigins) {
    let corsError;
    corsOptions.origin(origin, (error) => {
      corsError = error;
    });
    assert.equal(corsError.statusCode, 403);
  }
});

test("CORS keeps local frontend origins available outside production", () => {
  const localOrigins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173"
  ];

  if (env.nodeEnv === "production") {
    for (const origin of localOrigins) {
      assert.equal(allowedClientOrigins.includes(origin), false);
    }
    return;
  }

  for (const origin of localOrigins) {
    let corsError;
    let allowed;
    corsOptions.origin(origin, (error, value) => {
      corsError = error;
      allowed = value;
    });
    assert.equal(corsError, null);
    assert.equal(allowed, true);
  }
});

test("CORS does not allow a localhost CLIENT_URL in production", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { allowedClientOrigins, corsOptions } from "./src/config/cors.js";
       if (allowedClientOrigins.includes("http://localhost:5173")) process.exitCode = 1;
       corsOptions.origin("http://localhost:5173", (error) => {
         if (error?.statusCode !== 403) process.exitCode = 1;
       });`
    ],
    {
      cwd: backendDirectory,
      encoding: "utf8",
      env: {
        ...process.env,
        NODE_ENV: "production",
        CLIENT_URL: "http://localhost:5173"
      }
    }
  );

  assert.equal(result.status, 0, result.stderr);
});

test("preview setup-status and login requests receive CORS headers and preflight succeeds", async () => {
  const server = createServer(app);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const origin = "https://smart-mart-redf9vl3n-preet-c7de.vercel.app";
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    const setupResponse = await fetch(`${baseUrl}/auth/setup-status`, {
      headers: { Origin: origin }
    });
    assert.equal(
      setupResponse.headers.get("access-control-allow-origin"),
      origin
    );
    assert.equal(
      setupResponse.headers.get("access-control-allow-credentials"),
      "true"
    );
    assert.notEqual(setupResponse.status, 404);
    assert.notEqual(setupResponse.status, 403);

    const preflightResponse = await fetch(`${baseUrl}/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers":
          "content-type,authorization,idempotency-key"
      }
    });
    assert.equal(preflightResponse.status, 204);
    assert.equal(
      preflightResponse.headers.get("access-control-allow-origin"),
      origin
    );
    assert.equal(
      preflightResponse.headers.get("access-control-allow-credentials"),
      "true"
    );
    assert.match(
      preflightResponse.headers.get("access-control-allow-methods"),
      /GET.*POST.*PUT.*PATCH.*DELETE.*OPTIONS/
    );
    assert.match(
      preflightResponse.headers.get("access-control-allow-headers"),
      /Content-Type/i
    );
    assert.match(
      preflightResponse.headers.get("access-control-allow-headers"),
      /Authorization/i
    );
    assert.match(
      preflightResponse.headers.get("access-control-allow-headers"),
      /Idempotency-Key/i
    );

    const loginResponse = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: `cors-probe-${Date.now()}@example.com`,
        password: "non-production-probe"
      })
    });
    assert.equal(
      loginResponse.headers.get("access-control-allow-origin"),
      origin
    );
    assert.notEqual(loginResponse.status, 403);
    assert.notEqual(loginResponse.status, 404);

    const rejectedPreflight = await fetch(
      `${baseUrl}/auth/login`,
      {
        method: "OPTIONS",
        headers: {
          Origin: "https://untrusted.example",
          "Access-Control-Request-Method": "POST"
        }
      }
    );
    assert.equal(rejectedPreflight.status, 403);
    assert.equal(
      rejectedPreflight.headers.get("access-control-allow-origin"),
      null
    );
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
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
