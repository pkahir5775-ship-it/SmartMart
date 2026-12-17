import { Router } from "express";
import * as productController from "../controllers/product.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { requireStoreManagement } from "../middleware/role.middleware.js";
import { parseProductImageUpload } from "../middleware/productImageUpload.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import { barcodeParamSchema } from "../validators/barcode.validator.js";
import {
  createProductSchema,
  deleteUploadedProductImageSchema,
  productQuerySchema,
  productStatusSchema,
  updateProductSchema
} from "../validators/product.validator.js";

const router = Router();

router.use(verifyJWT);

router.post(
  "/images/upload",
  requireStoreManagement,
  parseProductImageUpload,
  productController.uploadProductImage
);
router.delete(
  "/images/upload",
  requireStoreManagement,
  validateRequest(deleteUploadedProductImageSchema),
  productController.discardUploadedProductImage
);

// Lookup endpoints (declared before /:id)
router.get(
  "/barcode/:code",
  validateRequest(barcodeParamSchema, "params"),
  productController.getProductByBarcode
);
router.get("/sku/:sku", productController.getProductBySku);

// Catalog read endpoints
router.get(
  "/",
  validateRequest(productQuerySchema, "query"),
  productController.getProducts
);
router.get("/:id", productController.getProductById);

// Catalog write endpoints (Admin & StoreManager only)
router.post(
  "/",
  requireStoreManagement,
  validateRequest(createProductSchema),
  productController.createProduct
);
router.put(
  "/:id",
  requireStoreManagement,
  validateRequest(updateProductSchema),
  productController.updateProduct
);
router.patch(
  "/:id/status",
  requireStoreManagement,
  validateRequest(productStatusSchema),
  productController.toggleProductStatus
);
router.delete("/:id", requireStoreManagement, productController.deleteProduct);

export default router;
