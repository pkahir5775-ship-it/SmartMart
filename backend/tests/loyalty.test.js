import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { Customer } from "../src/models/Customer.js";
import { LoyaltyTransaction } from "../src/models/LoyaltyTransaction.js";
import {
  DEFAULT_LOYALTY_SETTINGS,
  adjustCustomerLoyaltyPoints,
  calculateEarnedPoints,
  getMaximumRedeemablePoints
} from "../src/services/loyalty.service.js";
import {
  loyaltyAdjustmentSchema,
  loyaltySettingsSchema
} from "../src/validators/loyalty.validator.js";

test("loyalty settings and adjustment validators require safe positive rules and non-zero whole point changes", () => {
  assert.deepEqual(DEFAULT_LOYALTY_SETTINGS, {
    earningSpendAmount: 100,
    earningPoints: 1,
    redemptionValuePerPoint: 1
  });
  assert.equal(
    loyaltySettingsSchema.safeParse(DEFAULT_LOYALTY_SETTINGS).success,
    true
  );
  assert.equal(
    loyaltySettingsSchema.safeParse({
      ...DEFAULT_LOYALTY_SETTINGS,
      earningPoints: 1.5
    }).success,
    false
  );
  assert.equal(
    loyaltySettingsSchema.safeParse({
      ...DEFAULT_LOYALTY_SETTINGS,
      redemptionValuePerPoint: 0.125
    }).success,
    false
  );
  assert.equal(
    loyaltyAdjustmentSchema.safeParse({ points: -4, reason: "Correction" }).success,
    true
  );
  assert.equal(
    loyaltyAdjustmentSchema.safeParse({ points: 0, reason: "Correction" }).success,
    false
  );
  assert.equal(
    loyaltyAdjustmentSchema.safeParse({ points: 1, reason: "" }).success,
    false
  );
});

test("loyalty earning floors net eligible spend and redemption respects balance and payable amount", () => {
  assert.equal(
    calculateEarnedPoints(299.99, {
      earningSpendAmount: 100,
      earningPoints: 1
    }),
    2
  );
  assert.equal(
    calculateEarnedPoints(0.3, { earningSpendAmount: 0.1, earningPoints: 1 }),
    3
  );
  assert.equal(
    getMaximumRedeemablePoints(4.5, 20, { redemptionValuePerPoint: 1 }),
    4
  );
  assert.equal(
    getMaximumRedeemablePoints(500, 3, { redemptionValuePerPoint: 2 }),
    3
  );
});

test("Admin point adjustments update the saved balance and record a ledger entry", async () => {
  const originalUpdate = Customer.findOneAndUpdate;
  const originalCreate = LoyaltyTransaction.create;
  const originalReadyState = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const originalStartSession = mongoose.startSession;
  const customerId = new mongoose.Types.ObjectId();
  const adjustedBy = new mongoose.Types.ObjectId();
  const customer = {
    _id: customerId,
    loyaltyPointsBalance: 8,
    loyaltyPointsEarnedTotal: 10,
    loyaltyPointsRedeemedTotal: 2
  };
  let savedTransaction;
  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1
  });
  const session = {
    withTransaction: async (work) => work(session),
    endSession: async () => {}
  };
  mongoose.startSession = async () => session;
  Customer.findOneAndUpdate = async (filter, update) => {
    const minimum = filter.loyaltyPointsBalance?.$gte;
    if (minimum !== undefined && customer.loyaltyPointsBalance < minimum) {
      return null;
    }
    for (const [field, value] of Object.entries(update.$inc)) {
      customer[field] = (customer[field] || 0) + value;
    }
    return { ...customer };
  };
  LoyaltyTransaction.create = async (entries) => {
    savedTransaction = entries[0];
    return [{ ...savedTransaction, _id: new mongoose.Types.ObjectId() }];
  };

  try {
    const transaction = await adjustCustomerLoyaltyPoints({
      customerId: customerId.toString(),
      points: -3,
      reason: "Manual correction",
      adjustedBy
    });
    assert.equal(customer.loyaltyPointsBalance, 5);
    assert.equal(transaction.type, "adjusted");
    assert.equal(transaction.points, -3);
    assert.equal(transaction.reason, "Manual correction");
    assert.equal(savedTransaction.sourceType, "manual");
    assert.equal(savedTransaction.createdBy.toString(), adjustedBy.toString());
  } finally {
    Customer.findOneAndUpdate = originalUpdate;
    LoyaltyTransaction.create = originalCreate;
    mongoose.startSession = originalStartSession;
    if (originalReadyState) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyState);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});
