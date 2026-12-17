import mongoose from "mongoose";
import { Customer } from "../models/Customer.js";
import { LoyaltySettings } from "../models/LoyaltySettings.js";
import { LoyaltyTransaction } from "../models/LoyaltyTransaction.js";
import { ApiError } from "../utils/ApiError.js";
import { buildAuditChanges, recordAuditLog } from "./auditLog.service.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";

export const DEFAULT_LOYALTY_SETTINGS = Object.freeze({
  earningSpendAmount: 100,
  earningPoints: 1,
  redemptionValuePerPoint: 1
});

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const isTransactionUnavailable = (error) => {
  const message = error?.message || "";
  return (
    error?.code === 20 ||
    message.includes("Transaction numbers are only allowed on a replica set") ||
    message.includes("does not support transactions") ||
    message.includes("Transaction support is not available")
  );
};

export const getLoyaltySettings = async (session = null) => {
  assertDbConnected();
  const query = LoyaltySettings.findOne({ key: "default" });
  if (session && typeof query.session === "function") query.session(session);
  const settings = await query.lean();
  return settings || { ...DEFAULT_LOYALTY_SETTINGS };
};

export const calculateEarnedPoints = (eligibleAmount, settings) => {
  if (!Number.isFinite(eligibleAmount) || eligibleAmount <= 0) return 0;
  const eligibleCents = Math.round(eligibleAmount * 100);
  const spendUnitCents = Math.round(settings.earningSpendAmount * 100);
  const points =
    Math.floor(eligibleCents / spendUnitCents) * settings.earningPoints;
  if (!Number.isSafeInteger(points)) {
    throw new ApiError(400, "Earned loyalty points exceed the supported range.");
  }
  return points;
};

export const calculateProportionalPoints = (points, amount, totalAmount) => {
  if (
    !Number.isSafeInteger(points) ||
    points <= 0 ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !Number.isFinite(totalAmount) ||
    totalAmount <= 0
  ) {
    return 0;
  }
  const amountCents = Math.round(amount * 100);
  const totalCents = Math.round(totalAmount * 100);
  if (!Number.isSafeInteger(amountCents) || !Number.isSafeInteger(totalCents)) {
    throw new ApiError(400, "Loyalty return amount is outside the supported range.");
  }
  return Number(
    (BigInt(points) * BigInt(amountCents)) / BigInt(totalCents)
  );
};

export const getMaximumRedeemablePoints = (payableAmount, balance, settings) =>
  Math.max(0, Math.min(
    Math.floor(Number(balance) || 0),
    Math.floor(
      (Math.round((Number(payableAmount) || 0) * 100) + Number.EPSILON) /
        Math.round(settings.redemptionValuePerPoint * 100)
    )
  ));

export const recordLoyaltyTransaction = async ({
  customerId,
  points,
  type,
  sourceType,
  sourceId,
  sourceNumber = "",
  reason = "",
  createdBy = null,
  earnedTotalDelta = 0,
  redeemedTotalDelta = 0,
  allowNegativeBalance = false,
  auditActor = null,
  session
}) => {
  if (!Number.isSafeInteger(points) || points === 0) {
    throw new ApiError(400, "Loyalty points must be a non-zero whole number.");
  }
  const update = {
    $inc: {
      loyaltyPointsBalance: points,
      ...(earnedTotalDelta ? { loyaltyPointsEarnedTotal: earnedTotalDelta } : {}),
      ...(redeemedTotalDelta
        ? { loyaltyPointsRedeemedTotal: redeemedTotalDelta }
        : {})
    }
  };
  const filter = { _id: customerId };
  if (!allowNegativeBalance && points < 0) {
    filter.loyaltyPointsBalance = { $gte: Math.abs(points) };
  }
  const customer = await Customer.findOneAndUpdate(filter, update, {
    ...(session ? { session } : {}),
    new: true
  });
  if (!customer) {
    if (points < 0 && !allowNegativeBalance) {
      throw new ApiError(409, "Customer does not have enough loyalty points.");
    }
    throw new ApiError(404, "Customer not found.");
  }

  const [transaction] = await LoyaltyTransaction.create(
    [
      {
        customerId,
        type,
        points,
        balanceAfter: customer.loyaltyPointsBalance,
        sourceType,
        sourceId: sourceId || null,
        sourceNumber,
        reason,
        createdBy
      }
    ],
    session ? { session } : undefined
  );
  if (auditActor) {
    const auditAction =
      type === "earned" ? "earn" : type === "redeemed" ? "redeem" : "adjust";
    await recordAuditLog({
      actor: auditActor,
      action: auditAction,
      module: "loyalty",
      recordId: transaction._id,
      recordReference: sourceNumber,
      summary: `Customer loyalty points ${type === "adjusted" ? "adjusted" : type}`,
      changes: buildAuditChanges("loyalty", {}, {
        points,
        balanceAfter: customer.loyaltyPointsBalance,
        type,
        sourceNumber
      }),
      session
    });
  }
  return transaction;
};

export const updateLoyaltySettings = async (payload) => {
  assertDbConnected();
  const settings = await LoyaltySettings.findOneAndUpdate(
    { key: "default" },
    { $set: payload, $setOnInsert: { key: "default" } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();
  emitDashboardEvent(DASHBOARD_EVENTS.LOYALTY_SETTINGS_CHANGED, settings._id);
  return settings;
};

export const getCustomerLoyaltyTransactions = async (
  customerId,
  { page = 1, limit = 20 } = {}
) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(customerId)) {
    throw new ApiError(400, "Invalid customer ID.");
  }
  const customer = await Customer.findById(customerId)
    .select("loyaltyPointsBalance loyaltyPointsEarnedTotal loyaltyPointsRedeemedTotal")
    .lean();
  if (!customer) throw new ApiError(404, "Customer not found.");
  const filter = { customerId };
  const [transactions, total] = await Promise.all([
    LoyaltyTransaction.find(filter)
      .populate("createdBy", "name role")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    LoyaltyTransaction.countDocuments(filter)
  ]);
  return {
    customer,
    transactions,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const adjustCustomerLoyaltyPoints = async ({
  customerId,
  points,
  reason,
  adjustedBy,
  auditActor
}) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(customerId)) {
    throw new ApiError(400, "Invalid customer ID.");
  }
  let session;
  try {
    session = await mongoose.startSession();
    let transaction;
    await session.withTransaction(async () => {
      transaction = await recordLoyaltyTransaction({
        customerId,
        points,
        type: "adjusted",
        sourceType: "manual",
        reason,
        createdBy: adjustedBy,
        auditActor,
        session
      });
    });
    emitDashboardEvent(DASHBOARD_EVENTS.LOYALTY_CHANGED, customerId);
    if (auditActor) {
      emitDashboardEvent(DASHBOARD_EVENTS.AUDIT_LOGS_CHANGED, transaction._id);
    }
    return transaction;
  } catch (error) {
    if (isTransactionUnavailable(error)) {
      throw new ApiError(
        503,
        "Loyalty adjustments require a transaction-capable MongoDB deployment. No points were changed."
      );
    }
    throw error;
  } finally {
    if (session) await session.endSession();
  }
};
