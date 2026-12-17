import { Router } from "express";
import * as employeeController from "../controllers/employee.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import {
  employeeIdParamsSchema,
  employeeQuerySchema
} from "../validators/employee.validator.js";

const router = Router();

router.use(verifyJWT, requireAdmin);

router.get(
  "/",
  validateRequest(employeeQuerySchema, "query"),
  employeeController.getEmployees
);
router.post(
  "/:id/approve",
  validateRequest(employeeIdParamsSchema, "params"),
  employeeController.approveEmployee
);
router.post(
  "/:id/reject",
  validateRequest(employeeIdParamsSchema, "params"),
  employeeController.rejectEmployee
);
router.post(
  "/:id/disable",
  validateRequest(employeeIdParamsSchema, "params"),
  employeeController.disableEmployee
);
router.post(
  "/:id/enable",
  validateRequest(employeeIdParamsSchema, "params"),
  employeeController.enableEmployee
);

export default router;
