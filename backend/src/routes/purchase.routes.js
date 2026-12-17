import { Router } from "express";
import * as purchaseController from "../controllers/purchase.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { requireStoreManagement } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import {
  createPurchaseOrderSchema,
  purchaseOrderQuerySchema,
  updatePurchaseOrderSchema
} from "../validators/purchase.validator.js";

const router = Router();

router.use(verifyJWT, requireStoreManagement);

router.get(
  "/",
  validateRequest(purchaseOrderQuerySchema, "query"),
  purchaseController.getPurchaseOrders
);
router.get("/:id", purchaseController.getPurchaseOrderById);

router.post(
  "/",
  validateRequest(createPurchaseOrderSchema),
  purchaseController.createPurchaseOrder
);
router.put(
  "/:id",
  validateRequest(updatePurchaseOrderSchema),
  purchaseController.updatePurchaseOrder
);
router.patch("/:id/approve", purchaseController.approvePurchaseOrder);
router.patch("/:id/cancel", purchaseController.cancelPurchaseOrder);

export default router;
