import { Router } from "express";
import * as profitLossController from "../controllers/profitLoss.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import { profitLossQuerySchema } from "../validators/expense.validator.js";

const router = Router();

router.use(verifyJWT, requireAdmin);
router.get(
  "/report",
  validateRequest(profitLossQuerySchema, "query"),
  profitLossController.getProfitLoss
);
router.get(
  "/pdf",
  validateRequest(profitLossQuerySchema, "query"),
  profitLossController.downloadProfitLossPdf
);

export default router;
