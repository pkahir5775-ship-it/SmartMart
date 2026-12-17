import { Router } from "express";
import * as barcodeController from "../controllers/barcode.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { requireStoreManagement } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import { barcodeParamSchema } from "../validators/barcode.validator.js";

const router = Router();

router.use(verifyJWT);

router.get(
  "/lookup/:code",
  validateRequest(barcodeParamSchema, "params"),
  barcodeController.lookupByBarcode
);

router.get(
  "/check/:code",
  requireStoreManagement,
  validateRequest(barcodeParamSchema, "params"),
  barcodeController.checkBarcodeAvailability
);

export default router;
