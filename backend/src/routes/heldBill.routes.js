import { Router } from "express";
import * as heldBillController from "../controllers/heldBill.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { requirePosAccess } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import {
  createHeldBillSchema,
  heldBillIdParamsSchema
} from "../validators/heldBill.validator.js";

const router = Router();

router.use(verifyJWT, requirePosAccess);

router.get("/", heldBillController.getHeldBills);
router.post(
  "/",
  validateRequest(createHeldBillSchema),
  heldBillController.holdBill
);
router.post(
  "/:heldBillId/resume",
  validateRequest(heldBillIdParamsSchema, "params"),
  heldBillController.resumeBill
);
router.delete(
  "/:heldBillId",
  validateRequest(heldBillIdParamsSchema, "params"),
  heldBillController.deleteHeldBill
);

export default router;
