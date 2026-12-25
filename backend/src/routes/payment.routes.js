import { Router } from "express";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { requirePosAccess } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import * as paymentsController from "../controllers/payments.controller.js";
import {
  paymentCreateOrderSchema,
  paymentIdParamsSchema,
  paymentVerifySchema
} from "../validators/payment.validator.js";

const router = Router();

router.post("/webhook", paymentsController.receiveWebhook);
router.use(verifyJWT, requirePosAccess);

router.post(
  "/create-order",
  validateRequest(paymentCreateOrderSchema),
  paymentsController.createOrder
);
router.post("/recover", paymentsController.recoverCheckout);
router.post(
  "/verify",
  validateRequest(paymentVerifySchema),
  paymentsController.verifyPayment
);
router.get(
  "/:paymentId",
  validateRequest(paymentIdParamsSchema, "params"),
  paymentsController.getPayment
);

export default router;
