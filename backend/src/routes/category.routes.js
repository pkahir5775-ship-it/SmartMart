import { Router } from "express";
import * as categoryController from "../controllers/category.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { requireStoreManagement } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import {
  categoryQuerySchema,
  categoryStatusSchema,
  createCategorySchema,
  updateCategorySchema
} from "../validators/category.validator.js";

const router = Router();

router.use(verifyJWT);

router.get(
  "/",
  validateRequest(categoryQuerySchema, "query"),
  categoryController.getCategories
);
router.get("/:id", categoryController.getCategoryById);

router.post(
  "/",
  requireStoreManagement,
  validateRequest(createCategorySchema),
  categoryController.createCategory
);
router.put(
  "/:id",
  requireStoreManagement,
  validateRequest(updateCategorySchema),
  categoryController.updateCategory
);
router.patch(
  "/:id/status",
  requireStoreManagement,
  validateRequest(categoryStatusSchema),
  categoryController.toggleCategoryStatus
);
router.delete("/:id", requireStoreManagement, categoryController.deleteCategory);

export default router;
