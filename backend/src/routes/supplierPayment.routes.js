import { Router } from "express";
import * as supplierPaymentController from "../controllers/supplierPayment.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { requireStoreManagement } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import {
  createSupplierPaymentSchema,
  supplierPaymentHistoryQuerySchema,
  supplierPaymentOverviewQuerySchema
} from "../validators/supplierPayment.validator.js";

const router = Router();

router.use(verifyJWT, requireStoreManagement);

router.get(
  "/overview",
  validateRequest(supplierPaymentOverviewQuerySchema, "query"),
  supplierPaymentController.getSupplierPaymentOverview
);
router.get(
  "/history",
  validateRequest(supplierPaymentHistoryQuerySchema, "query"),
  supplierPaymentController.getSupplierPaymentHistory
);
router.post(
  "/",
  validateRequest(createSupplierPaymentSchema),
  supplierPaymentController.createSupplierPayment
);

export default router;
