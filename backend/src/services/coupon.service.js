import mongoose from "mongoose";
import { Coupon } from "../models/Coupon.js";
import { ApiError } from "../utils/ApiError.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const toUtcStart = (dateOnly) => new Date(`${dateOnly}T00:00:00.000Z`);
const toUtcEnd = (dateOnly) => new Date(`${dateOnly}T23:59:59.999Z`);

const dateFieldsToDates = (payload) => ({
  ...payload,
  ...(payload.startDate ? { startDate: toUtcStart(payload.startDate) } : {}),
  ...(payload.expiryDate ? { expiryDate: toUtcEnd(payload.expiryDate) } : {})
});

export const createCoupon = async (payload, createdBy) => {
  assertDbConnected();
  try {
    const coupon = await Coupon.create({
      ...dateFieldsToDates(payload),
      code: payload.code.toUpperCase(),
      createdBy
    });
    emitDashboardEvent(DASHBOARD_EVENTS.COUPONS_CHANGED, coupon._id);
    return coupon;
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, `Coupon '${payload.code}' already exists.`);
    }
    throw error;
  }
};

export const getCoupons = async ({
  search = "",
  status = "all",
  type = "all",
  page = 1,
  limit = 20
} = {}) => {
  assertDbConnected();
  const filter = {};
  if (status === "active") filter.isActive = true;
  if (status === "inactive") filter.isActive = false;
  if (type !== "all") filter.discountType = type;
  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ code: regex }, { description: regex }];
  }

  const skip = (page - 1) * limit;
  const [coupons, total] = await Promise.all([
    Coupon.find(filter)
      .populate("createdBy", "name email")
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Coupon.countDocuments(filter)
  ]);
  return {
    coupons,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const getCouponById = async (couponId) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(couponId)) {
    throw new ApiError(400, "Invalid coupon ID.");
  }
  const coupon = await Coupon.findById(couponId).lean();
  if (!coupon) throw new ApiError(404, "Coupon not found.");
  return coupon;
};

export const updateCoupon = async (couponId, payload) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(couponId)) {
    throw new ApiError(400, "Invalid coupon ID.");
  }
  const coupon = await Coupon.findById(couponId);
  if (!coupon) throw new ApiError(404, "Coupon not found.");

  const updates = dateFieldsToDates(payload);
  const merged = { ...coupon.toObject(), ...updates };
  if (
    merged.discountType === "percentage" &&
    merged.discountValue > 100
  ) {
    throw new ApiError(400, "Percentage discount cannot exceed 100.");
  }
  if (merged.expiryDate < merged.startDate) {
    throw new ApiError(400, "Expiry date must be on or after the start date.");
  }
  if (
    merged.usageLimit !== null &&
    merged.usageLimit !== undefined &&
    merged.usageLimit < coupon.usageCount
  ) {
    throw new ApiError(400, "Usage limit cannot be lower than coupon redemptions already made.");
  }
  Object.assign(coupon, updates);
  try {
    await coupon.save();
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, `Coupon '${updates.code}' already exists.`);
    }
    throw error;
  }
  emitDashboardEvent(DASHBOARD_EVENTS.COUPONS_CHANGED, coupon._id);
  return coupon;
};

export const setCouponStatus = async (couponId, isActive) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(couponId)) {
    throw new ApiError(400, "Invalid coupon ID.");
  }
  const coupon = await Coupon.findByIdAndUpdate(
    couponId,
    { isActive },
    { new: true, runValidators: true }
  );
  if (!coupon) throw new ApiError(404, "Coupon not found.");
  emitDashboardEvent(DASHBOARD_EVENTS.COUPONS_CHANGED, coupon._id);
  return coupon;
};

export const deleteCoupon = async (couponId) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(couponId)) {
    throw new ApiError(400, "Invalid coupon ID.");
  }
  const coupon = await Coupon.findByIdAndDelete(couponId);
  if (!coupon) throw new ApiError(404, "Coupon not found.");
  emitDashboardEvent(DASHBOARD_EVENTS.COUPONS_CHANGED, coupon._id);
  return { deleted: true, id: couponId };
};

const couponDiscountForAmount = (coupon, eligibleAmount) => {
  let amount =
    coupon.discountType === "percentage"
      ? Math.round(
          ((eligibleAmount * coupon.discountValue) / 100 + Number.EPSILON) *
            100
        ) / 100
      : coupon.discountValue;
  if (coupon.maxDiscount != null) amount = Math.min(amount, coupon.maxDiscount);
  return Math.round((Math.min(amount, eligibleAmount) + Number.EPSILON) * 100) / 100;
};

export const getAvailableCouponsForAmounts = async ({
  subtotal,
  eligibleAmount,
  now = new Date()
}) => {
  assertDbConnected();
  if (!Number.isFinite(subtotal) || subtotal < 0) {
    throw new ApiError(400, "Cart subtotal must be a non-negative number.");
  }
  if (!Number.isFinite(eligibleAmount) || eligibleAmount < 0) {
    throw new ApiError(400, "Eligible coupon amount must be a non-negative number.");
  }

  const coupons = await Coupon.find({
    isActive: true,
    startDate: { $lte: now },
    expiryDate: { $gte: now },
    $or: [
      { usageLimit: null },
      { $expr: { $lt: ["$usageCount", "$usageLimit"] } }
    ]
  })
    .sort({ expiryDate: 1, code: 1 })
    .lean();

  return coupons
    .filter((coupon) => {
      const validDiscountType =
        coupon.discountType === "percentage" ||
        coupon.discountType === "fixed";
      const validDiscountValue =
        Number.isFinite(coupon.discountValue) &&
        coupon.discountValue >= 0.01 &&
        (coupon.discountType !== "percentage" || coupon.discountValue <= 100);
      const validMaxDiscount =
        coupon.maxDiscount == null ||
        (Number.isFinite(coupon.maxDiscount) && coupon.maxDiscount >= 0.01);
      const validMinimum =
        coupon.minPurchaseAmount == null ||
        (Number.isFinite(coupon.minPurchaseAmount) &&
          coupon.minPurchaseAmount >= 0 &&
          subtotal >= coupon.minPurchaseAmount);
      const validUsageLimit =
        coupon.usageLimit == null ||
        (Number.isSafeInteger(coupon.usageLimit) &&
          coupon.usageLimit > 0 &&
          coupon.usageCount < coupon.usageLimit);
      return (
        validDiscountType &&
        validDiscountValue &&
        validMaxDiscount &&
        validMinimum &&
        validUsageLimit &&
        couponDiscountForAmount(coupon, eligibleAmount) > 0
      );
    })
    .map((coupon) => ({
      code: coupon.code,
      description: coupon.description || "",
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      minPurchaseAmount: coupon.minPurchaseAmount,
      maxDiscount: coupon.maxDiscount,
      startDate: coupon.startDate,
      expiryDate: coupon.expiryDate,
      usageLimit: coupon.usageLimit,
      couponDiscountAmount: couponDiscountForAmount(coupon, eligibleAmount)
    }));
};

export const validateCouponForAmounts = async ({
  code,
  subtotal,
  eligibleAmount,
  session = null,
  now = new Date()
}) => {
  assertDbConnected();
  const normalizedCode = String(code || "").trim().toUpperCase();
  let query = Coupon.findOne({ code: normalizedCode });
  if (session && typeof query.session === "function") query = query.session(session);
  const coupon = await query.lean();
  if (!coupon) throw new ApiError(400, "Coupon code is invalid.");
  if (!coupon.isActive) throw new ApiError(400, "This coupon is inactive.");
  if (coupon.startDate > now) throw new ApiError(400, "This coupon is not active yet.");
  if (coupon.expiryDate < now) throw new ApiError(400, "This coupon has expired.");
  if (
    coupon.usageLimit != null &&
    coupon.usageCount >= coupon.usageLimit
  ) {
    throw new ApiError(400, "This coupon has reached its usage limit.");
  }
  if (
    coupon.minPurchaseAmount != null &&
    subtotal < coupon.minPurchaseAmount
  ) {
    throw new ApiError(
      400,
      `This coupon requires a minimum purchase of ${coupon.minPurchaseAmount}.`
    );
  }
  if (!Number.isFinite(eligibleAmount) || eligibleAmount <= 0) {
    throw new ApiError(400, "This order has no amount eligible for a coupon discount.");
  }

  const discountAmount = couponDiscountForAmount(coupon, eligibleAmount);
  if (discountAmount <= 0) {
    throw new ApiError(400, "This coupon does not provide a discount for this order.");
  }
  return {
    coupon,
    discountAmount,
    eligibleAmount
  };
};

export const claimCouponUsage = async ({
  code,
  subtotal,
  eligibleAmount,
  session,
  now = new Date()
}) => {
  const validated = await validateCouponForAmounts({
    code,
    subtotal,
    eligibleAmount,
    session,
    now
  });
  const { coupon } = validated;
  const filter = {
    _id: coupon._id,
    code: coupon.code,
    isActive: true,
    startDate: { $lte: now },
    expiryDate: { $gte: now },
    usageCount: coupon.usageCount,
    $or: [
      { usageLimit: null },
      { usageLimit: { $gt: coupon.usageCount } }
    ]
  };
  if (coupon.minPurchaseAmount != null) {
    filter.minPurchaseAmount = { $lte: subtotal };
  }
  let query = Coupon.findOneAndUpdate(
    filter,
    { $inc: { usageCount: 1 } },
    { new: true, session, runValidators: true }
  );
  if (typeof query?.lean === "function") query = query.lean();
  const claimed = await query;
  if (!claimed) {
    throw new ApiError(409, "Coupon availability changed. Review the order and try again.");
  }
  return {
    coupon: claimed,
    discountAmount: couponDiscountForAmount(claimed, eligibleAmount),
    eligibleAmount
  };
};

