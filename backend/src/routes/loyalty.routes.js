import { Router } from "express";
import * as loyaltyController from "../controllers/loyalty.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import {
  requireAdmin,
  requirePosAccess
} from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import {
  customerLoyaltyParamsSchema,
  loyaltyAdjustmentSchema,
  loyaltySettingsSchema,
  loyaltyTransactionsQuerySchema
} from "../validators/loyalty.validator.js";

const router = Router();

router.use(verifyJWT);
router.get("/settings", requirePosAccess, loyaltyController.getSettings);
router.put(
  "/settings",
  requireAdmin,
  validateRequest(loyaltySettingsSchema),
  loyaltyController.updateSettings
);
router.get(
  "/customers/:customerId/transactions",
  requireAdmin,
  validateRequest(customerLoyaltyParamsSchema, "params"),
  validateRequest(loyaltyTransactionsQuerySchema, "query"),
  loyaltyController.getCustomerTransactions
);
router.post(
  "/customers/:customerId/adjustments",
  requireAdmin,
  validateRequest(customerLoyaltyParamsSchema, "params"),
  validateRequest(loyaltyAdjustmentSchema),
  loyaltyController.adjustCustomerPoints
);

export default router;
