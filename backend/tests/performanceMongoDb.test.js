import test from "node:test";
import assert from "node:assert/strict";
import {
  assertPerformanceDatabaseOwnership,
  getPerformanceDatabaseName,
  redactErrorMessage,
  validatePerformanceUri
} from "../scripts/performanceMongoDb.js";

test("performance database names are isolated by phase and dataset size", () => {
  assert.equal(
    getPerformanceDatabaseName("baseline", 1000),
    "smartmart_performance_test"
  );
  assert.equal(
    getPerformanceDatabaseName("baseline", 10000),
    "smartmart_performance_test_baseline_10000"
  );
  assert.equal(
    getPerformanceDatabaseName("after", 100000),
    "smartmart_performance_test_after_100000"
  );
  assert.throws(() => getPerformanceDatabaseName("unknown", 1000));
});

test("test URI validation requires the exact target and rejects runtime URI reuse", () => {
  assert.deepEqual(
    validatePerformanceUri({
      uri: "mongodb://127.0.0.1:27017/smartmart_performance_test",
      phase: "baseline",
      size: 1000,
      runtimeUri: "mongodb://127.0.0.1:27017/smartmart_application"
    }),
    {
      databaseName: "smartmart_performance_test",
      isLocal: true
    }
  );
  assert.throws(
    () =>
      validatePerformanceUri({
        uri: "mongodb://127.0.0.1:27017/smartmart_application",
        phase: "baseline",
        size: 1000
      }),
    /database name/
  );
  assert.throws(
    () =>
      validatePerformanceUri({
        uri: "mongodb://127.0.0.1:27017/smartmart_performance_test",
        phase: "baseline",
        size: 1000,
        runtimeUri: "mongodb://127.0.0.1:27017/smartmart_performance_test"
      }),
    /must not equal/
  );
  assert.throws(
    () =>
      validatePerformanceUri({
        uri: "mongodb+srv://isolated.example.net/smartmart_performance_test",
        phase: "baseline",
        size: 1000
      }),
    /Remote MongoDB requires/
  );
});

test("ownership guard refuses unmarked or unknown collections before writes", async () => {
  let inserted = 0;
  const db = {
    listCollections: () => ({
      toArray: async () => [{ name: "applicationData" }]
    }),
    collection: () => ({
      findOne: async () => null,
      insertOne: async () => {
        inserted += 1;
      }
    })
  };
  await assert.rejects(
    assertPerformanceDatabaseOwnership({
      db,
      databaseName: "smartmart_performance_test",
      phase: "baseline",
      size: 1000,
      initializeIfEmpty: true
    }),
    /unrecognized collection/
  );
  assert.equal(inserted, 0);
});

test("error formatting redacts MongoDB connection strings and secret parameters", () => {
  assert.equal(
    redactErrorMessage({
      message:
        "connect failed mongodb://user:pass@localhost:27017/db?token=abc"
    }),
    "connect failed [MongoDB URI redacted]"
  );
});
