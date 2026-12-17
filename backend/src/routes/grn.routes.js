import { Router } from "express";
import * as grnController from "../controllers/grn.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { requireStoreManagement } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import { createGrnSchema, grnQuerySchema } from "../validators/grn.validator.js";

const router = Router();

router.use(verifyJWT, requireStoreManagement);

router.get(
  "/",
  validateRequest(grnQuerySchema, "query"),
  grnController.getGrns
);
router.get("/:id", grnController.getGrnById);
router.post("/", validateRequest(createGrnSchema), grnController.createGrn);

export default router;
