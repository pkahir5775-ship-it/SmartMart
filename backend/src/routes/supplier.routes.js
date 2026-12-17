import { Router } from "express";
import * as supplierController from "../controllers/supplier.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { requireStoreManagement } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import {
  createSupplierSchema,
  supplierQuerySchema,
  supplierStatusSchema,
  updateSupplierSchema
} from "../validators/supplier.validator.js";

const router = Router();

router.use(verifyJWT, requireStoreManagement);

router.get(
  "/",
  validateRequest(supplierQuerySchema, "query"),
  supplierController.getSuppliers
);
router.get("/:id/history", supplierController.getSupplierHistory);
router.get("/:id", supplierController.getSupplierById);

router.post(
  "/",
  validateRequest(createSupplierSchema),
  supplierController.createSupplier
);
router.put(
  "/:id",
  validateRequest(updateSupplierSchema),
  supplierController.updateSupplier
);
router.patch(
  "/:id/status",
  validateRequest(supplierStatusSchema),
  supplierController.toggleSupplierStatus
);

export default router;
