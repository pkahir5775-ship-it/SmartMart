import mongoose from "mongoose";
import { Coupon } from "../models/Coupon.js";
import { CouponRedemption } from "../models/CouponRedemption.js";
import { ApiError } from "../utils/ApiError.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildDateFilter = (dateFrom, dateTo) => {
  if (!dateFrom && !dateTo) return null;
  const filter = {};
  if (dateFrom) filter.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
  if (dateTo) {
    filter.$lt = new Date(
      new Date(`${dateTo}T00:00:00.000Z`).getTime() + 24 * 60 * 60 * 1000
    );
  }
  return filter;
};

const roundCurrency = (value) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

export const getCouponRedemptions = async ({
  couponCode = "",
  saleNumber = "",
  cashier = "",
  customer = "",
  dateFrom = "",
  dateTo = "",
  page = 1,
  limit = 20
}) => {
  assertDbConnected();
  const filter = {};
  if (couponCode) filter.couponCode = couponCode.trim().toUpperCase();
  if (saleNumber) filter.saleNumber = new RegExp(escapeRegex(saleNumber.trim()), "i");
  if (cashier) filter.cashierName = new RegExp(escapeRegex(cashier.trim()), "i");
  if (customer) filter.customerName = new RegExp(escapeRegex(customer.trim()), "i");
  const redemptionDate = buildDateFilter(dateFrom, dateTo);
  if (redemptionDate) filter.redeemedAt = redemptionDate;

  const skip = (page - 1) * limit;
  const [redemptions, total] = await Promise.all([
    CouponRedemption.find(filter)
      .sort({ redeemedAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    CouponRedemption.countDocuments(filter)
  ]);

  return {
    redemptions,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const getCouponRedemptionById = async (id) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid coupon redemption ID.");
  }
  const redemption = await CouponRedemption.findById(id).lean();
  if (!redemption) {
    throw new ApiError(404, "Coupon redemption not found.");
  }
  return redemption;
};

export const getCouponRedemptionAnalytics = async ({
  dateFrom = "",
  dateTo = ""
}) => {
  assertDbConnected();
  const redemptionDate = buildDateFilter(dateFrom, dateTo);
  const redemptionMatch = redemptionDate ? { redeemedAt: redemptionDate } : {};
  const couponDate = buildDateFilter(dateFrom, dateTo);
  const couponFilter = couponDate ? { createdAt: couponDate } : {};

  const [couponRows, redemptionRows, totalCouponsCreated] = await Promise.all([
    Coupon.find({})
      .select("_id code")
      .sort({ code: 1 })
      .lean(),
    CouponRedemption.aggregate([
      ...(Object.keys(redemptionMatch).length
        ? [{ $match: redemptionMatch }]
        : []),
      {
        $group: {
          _id: "$couponId",
          couponCode: { $first: "$couponCode" },
          redemptionCount: { $sum: 1 },
          totalDiscount: { $sum: "$discountAmount" }
        }
      },
      { $sort: { redemptionCount: -1, couponCode: 1 } }
    ]),
    Coupon.countDocuments(couponFilter)
  ]);

  const redemptionByCoupon = new Map(
    redemptionRows.map((row) => [
      row._id.toString(),
      {
        couponId: row._id,
        couponCode: row.couponCode,
        redemptionCount: row.redemptionCount,
        totalDiscount: roundCurrency(row.totalDiscount)
      }
    ])
  );
  const couponStats = couponRows.map((coupon) => {
    const row = redemptionByCoupon.get(coupon._id.toString());
    return {
      couponId: coupon._id,
      couponCode: coupon.code,
      redemptionCount: row?.redemptionCount || 0,
      totalDiscount: row?.totalDiscount || 0
    };
  });
  const totalRedemptions = redemptionRows.reduce(
    (total, row) => total + row.redemptionCount,
    0
  );
  const totalDiscount = roundCurrency(
    redemptionRows.reduce((total, row) => total + row.totalDiscount, 0)
  );

  return {
    summary: {
      totalCouponsCreated,
      totalRedemptions,
      totalDiscount
    },
    mostRedeemedCoupons: [...couponStats]
      .filter((coupon) => coupon.redemptionCount > 0)
      .sort(
        (left, right) =>
          right.redemptionCount - left.redemptionCount ||
          left.couponCode.localeCompare(right.couponCode)
      )
      .slice(0, 10),
    zeroRedemptionCoupons: couponStats.filter(
      (coupon) => coupon.redemptionCount === 0
    ),
    couponStats
  };
};
