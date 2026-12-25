import { Router } from "express";
import { verifyJWT } from "../middleware/auth.middleware.js";
import {
  requirePosAccess
} from "../middleware/role.middleware.js";
import { requireStoreManagement } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import * as salesReturnController from "../controllers/salesReturn.controller.js";
import {
  createSalesReturnSchema,
  returnableSaleQuerySchema,
  returnIdParamsSchema,
  salesReturnsQuerySchema
} from "../validators/salesReturn.validator.js";

const router = Router();

router.use(verifyJWT);

router.get(
  "/sale",
  requirePosAccess,
  validateRequest(returnableSaleQuerySchema, "query"),
  salesReturnController.getReturnableSaleDetails
);
router.get(
  "/",
  requirePosAccess,
  validateRequest(salesReturnsQuerySchema, "query"),
  salesReturnController.listReturns
);
router.post(
  "/",
  requirePosAccess,
  validateRequest(createSalesReturnSchema),
  salesReturnController.createReturn
);
router.get(
  "/:returnId",
  requirePosAccess,
  validateRequest(returnIdParamsSchema, "params"),
  salesReturnController.getReturnDetails
);
router.post(
  "/:returnId/refund",
  requireStoreManagement,
  validateRequest(returnIdParamsSchema, "params"),
  salesReturnController.approveReturnRefund
);

export default router;
