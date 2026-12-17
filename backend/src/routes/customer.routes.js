import { Router } from "express";
import * as customerController from "../controllers/customer.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import {
  requireAdmin,
  requirePosAccess
} from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import {
  createCustomerSchema,
  customerHistoryQuerySchema,
  customerIdParamsSchema,
  customerQuerySchema,
  customerSearchQuerySchema,
  customerStatusSchema,
  updateCustomerSchema
} from "../validators/customer.validator.js";

const router = Router();

router.use(verifyJWT);
router.get(
  "/search",
  requirePosAccess,
  validateRequest(customerSearchQuerySchema, "query"),
  customerController.searchCustomers
);

router.use(requireAdmin);
router.get(
  "/",
  validateRequest(customerQuerySchema, "query"),
  customerController.getCustomers
);
router.post(
  "/",
  validateRequest(createCustomerSchema),
  customerController.createCustomer
);
router.get(
  "/:customerId/purchases",
  validateRequest(customerIdParamsSchema, "params"),
  validateRequest(customerHistoryQuerySchema, "query"),
  customerController.getCustomerPurchaseHistory
);
router.get(
  "/:customerId",
  validateRequest(customerIdParamsSchema, "params"),
  customerController.getCustomerById
);
router.put(
  "/:customerId",
  validateRequest(customerIdParamsSchema, "params"),
  validateRequest(updateCustomerSchema),
  customerController.updateCustomer
);
router.patch(
  "/:customerId/status",
  validateRequest(customerIdParamsSchema, "params"),
  validateRequest(customerStatusSchema),
  customerController.setCustomerStatus
);
router.delete(
  "/:customerId",
  validateRequest(customerIdParamsSchema, "params"),
  customerController.archiveCustomer
);

export default router;
