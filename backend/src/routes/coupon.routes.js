import { Router } from "express";
import * as couponController from "../controllers/coupon.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import {
  requireAdmin,
  requirePosAccess
} from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import {
  couponIdParamsSchema,
  couponQuerySchema,
  couponStatusSchema,
  createCouponSchema,
  updateCouponSchema,
  availableCouponsSchema,
  validateCouponSchema
} from "../validators/coupon.validator.js";
import {
  couponRedemptionAnalyticsQuerySchema,
  couponRedemptionIdParamsSchema,
  couponRedemptionQuerySchema
} from "../validators/couponRedemption.validator.js";

const router = Router();

router.use(verifyJWT);
router.post(
  "/available",
  requirePosAccess,
  validateRequest(availableCouponsSchema),
  couponController.getAvailableCoupons
);
router.get(
  "/redemptions",
  requireAdmin,
  validateRequest(couponRedemptionQuerySchema, "query"),
  couponController.getCouponRedemptions
);
router.get(
  "/redemptions/analytics",
  requireAdmin,
  validateRequest(couponRedemptionAnalyticsQuerySchema, "query"),
  couponController.getCouponRedemptionAnalytics
);
router.get(
  "/redemptions/:id",
  requireAdmin,
  validateRequest(couponRedemptionIdParamsSchema, "params"),
  couponController.getCouponRedemptionById
);
router.post(
  "/validate",
  requirePosAccess,
  validateRequest(validateCouponSchema),
  couponController.validateCoupon
);
router.get(
  "/",
  requireAdmin,
  validateRequest(couponQuerySchema, "query"),
  couponController.getCoupons
);
router.post(
  "/",
  requireAdmin,
  validateRequest(createCouponSchema),
  couponController.createCoupon
);
router.put(
  "/:couponId",
  requireAdmin,
  validateRequest(couponIdParamsSchema, "params"),
  validateRequest(updateCouponSchema),
  couponController.updateCoupon
);
router.patch(
  "/:couponId/status",
  requireAdmin,
  validateRequest(couponIdParamsSchema, "params"),
  validateRequest(couponStatusSchema),
  couponController.setCouponStatus
);
router.delete(
  "/:couponId",
  requireAdmin,
  validateRequest(couponIdParamsSchema, "params"),
  couponController.deleteCoupon
);

export default router;
