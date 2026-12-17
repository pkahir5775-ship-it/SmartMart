import { Router } from "express";
import * as notificationController from "../controllers/notification.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import { ROLES } from "../constants/roles.js";
import {
  notificationIdParamsSchema,
  notificationQuerySchema
} from "../validators/notification.validator.js";

const router = Router();

router.use(
  verifyJWT,
  authorizeRoles(ROLES.ADMIN, ROLES.STORE_MANAGER)
);
router.get(
  "/",
  validateRequest(notificationQuerySchema, "query"),
  notificationController.getNotifications
);
router.patch("/read-all", notificationController.markAllNotificationsRead);
router.patch(
  "/:id/read",
  validateRequest(notificationIdParamsSchema, "params"),
  notificationController.markNotificationRead
);

export default router;
