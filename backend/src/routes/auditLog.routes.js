import { Router } from "express";
import * as auditLogController from "../controllers/auditLog.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import {
  auditLogIdParamsSchema,
  auditLogQuerySchema
} from "../validators/auditLog.validator.js";

const router = Router();

router.use(verifyJWT, requireAdmin);
router.get(
  "/",
  validateRequest(auditLogQuerySchema, "query"),
  auditLogController.getAuditLogs
);
router.get("/filters", auditLogController.getAuditLogFilterOptions);
router.get(
  "/:id",
  validateRequest(auditLogIdParamsSchema, "params"),
  auditLogController.getAuditLogById
);

export default router;
