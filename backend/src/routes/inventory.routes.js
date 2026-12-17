import { Router } from "express";
import * as inventoryController from "../controllers/inventory.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import {
  requirePosAccess,
  requireStoreManagement
} from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import {
  expiringQuerySchema,
  inventoryQuerySchema,
  lowStockQuerySchema,
  movementQuerySchema,
  stockAdjustmentSchema,
  stockValuationQuerySchema
} from "../validators/inventory.validator.js";

const router = Router();

router.use(verifyJWT);

// Read endpoints
router.get(
  "/overview",
  requirePosAccess,
  inventoryController.getInventoryOverview
);
router.get(
  "/low-stock",
  requirePosAccess,
  validateRequest(lowStockQuerySchema, "query"),
  inventoryController.getLowStockProducts
);
router.get(
  "/out-of-stock",
  requireStoreManagement,
  inventoryController.getOutOfStockProducts
);
router.get(
  "/expiring",
  requireStoreManagement,
  validateRequest(expiringQuerySchema, "query"),
  inventoryController.getExpiringBatches
);
router.get(
  "/movements",
  requireStoreManagement,
  validateRequest(movementQuerySchema, "query"),
  inventoryController.getStockMovements
);
router.get(
  "/valuation/pdf",
  requireStoreManagement,
  validateRequest(stockValuationQuerySchema, "query"),
  inventoryController.getStockValuationPdf
);
router.get(
  "/valuation",
  requireStoreManagement,
  validateRequest(stockValuationQuerySchema, "query"),
  inventoryController.getStockValuation
);
router.get(
  "/product/:productId",
  requirePosAccess,
  inventoryController.getProductInventory
);
router.get(
  "/",
  requireStoreManagement,
  validateRequest(inventoryQuerySchema, "query"),
  inventoryController.getInventoryList
);

// Stock mutation endpoint (Admin & StoreManager only — Cashier blocked)
router.post(
  "/adjust",
  requireStoreManagement,
  validateRequest(stockAdjustmentSchema),
  inventoryController.adjustStock
);

export default router;
