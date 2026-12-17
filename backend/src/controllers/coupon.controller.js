import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as couponService from "../services/coupon.service.js";
import * as couponRedemptionService from "../services/couponRedemption.service.js";
import {
  getAvailableCouponsForCart,
  previewCoupon
} from "../services/sales.service.js";
import { buildAuditChanges, recordAuditLog } from "../services/auditLog.service.js";

export const createCoupon = asyncHandler(async (req, res) => {
  const coupon = await couponService.createCoupon(req.body, req.user._id);
  await recordAuditLog({
    actor: req.user,
    action: "create",
    module: "coupons",
    recordId: coupon._id,
    recordReference: coupon.code,
    summary: "Coupon created",
    changes: buildAuditChanges("coupons", {}, {
      couponCode: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      isActive: coupon.isActive,
      usageLimit: coupon.usageLimit
    })
  });
  res.status(201).json(new ApiResponse(201, { coupon }, "Coupon created"));
});

export const getCoupons = asyncHandler(async (req, res) => {
  const result = await couponService.getCoupons(req.query);
  res.status(200).json(new ApiResponse(200, result, "Coupons retrieved"));
});

export const updateCoupon = asyncHandler(async (req, res) => {
  const before = await couponService.getCouponById(req.params.couponId);
  const coupon = await couponService.updateCoupon(req.params.couponId, req.body);
  const beforeAudit = {
    couponCode: before.code,
    discountType: before.discountType,
    discountValue: before.discountValue,
    isActive: before.isActive,
    usageLimit: before.usageLimit
  };
  const afterAudit = {
    couponCode: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    isActive: coupon.isActive,
    usageLimit: coupon.usageLimit
  };
  await recordAuditLog({
    actor: req.user,
    action: "update",
    module: "coupons",
    recordId: coupon._id,
    recordReference: coupon.code,
    summary: "Coupon updated",
    changes: buildAuditChanges("coupons", beforeAudit, afterAudit)
  });
  res.status(200).json(new ApiResponse(200, { coupon }, "Coupon updated"));
});

export const setCouponStatus = asyncHandler(async (req, res) => {
  const before = await couponService.getCouponById(req.params.couponId);
  const coupon = await couponService.setCouponStatus(
    req.params.couponId,
    req.body.isActive
  );
  const beforeAudit = {
    couponCode: before.code,
    discountType: before.discountType,
    discountValue: before.discountValue,
    isActive: before.isActive,
    usageLimit: before.usageLimit
  };
  await recordAuditLog({
    actor: req.user,
    action: coupon.isActive ? "activate" : "deactivate",
    module: "coupons",
    recordId: coupon._id,
    recordReference: coupon.code,
    summary: `Coupon ${coupon.isActive ? "activated" : "deactivated"}`,
    changes: buildAuditChanges("coupons", beforeAudit, {
      couponCode: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      isActive: coupon.isActive,
      usageLimit: coupon.usageLimit
    })
  });
  res
    .status(200)
    .json(new ApiResponse(200, { coupon }, "Coupon status updated"));
});

export const deleteCoupon = asyncHandler(async (req, res) => {
  const before = await couponService.getCouponById(req.params.couponId);
  const result = await couponService.deleteCoupon(req.params.couponId);
  await recordAuditLog({
    actor: req.user,
    action: "delete",
    module: "coupons",
    recordId: result.id,
    recordReference: before.code,
    summary: "Coupon deleted",
    changes: buildAuditChanges("coupons", {
      couponCode: before.code,
      discountType: before.discountType,
      discountValue: before.discountValue,
      isActive: before.isActive,
      usageLimit: before.usageLimit
    }, {})
  });
  res.status(200).json(new ApiResponse(200, result, "Coupon deleted"));
});

export const validateCoupon = asyncHandler(async (req, res) => {
  const result = await previewCoupon({ ...req.body, role: req.user.role });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Coupon applied to this order"));
});

export const getAvailableCoupons = asyncHandler(async (req, res) => {
  const result = await getAvailableCouponsForCart({
    ...req.body,
    role: req.user.role
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Available coupons retrieved"));
});

export const getCouponRedemptions = asyncHandler(async (req, res) => {
  const result = await couponRedemptionService.getCouponRedemptions(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, result, "Coupon redemptions retrieved"));
});

export const getCouponRedemptionById = asyncHandler(async (req, res) => {
  const redemption = await couponRedemptionService.getCouponRedemptionById(
    req.params.id
  );
  res
    .status(200)
    .json(new ApiResponse(200, { redemption }, "Coupon redemption retrieved"));
});

export const getCouponRedemptionAnalytics = asyncHandler(async (req, res) => {
  const result =
    await couponRedemptionService.getCouponRedemptionAnalytics(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, result, "Coupon analytics retrieved"));
});
