import { Router } from "express";
import * as authController from "../controllers/auth.controller.js";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { validateRequest } from "../middleware/validate.middleware.js";
import {
  changePasswordSchema,
  loginSchema,
  setupAdminSchema,
  signupSchema
} from "../validators/auth.validator.js";

const router = Router();

// Public routes
router.get("/setup-status", authController.getSetupStatus);
router.post(
  "/setup-admin",
  validateRequest(setupAdminSchema),
  authController.setupInitialAdmin
);
router.post("/signup", validateRequest(signupSchema), authController.signup);
router.post("/login", validateRequest(loginSchema), authController.login);

// Protected routes (any authenticated active user)
router.post("/logout", verifyJWT, authController.logout);
router.get("/me", verifyJWT, authController.getMe);
router.patch(
  "/change-password",
  verifyJWT,
  validateRequest(changePasswordSchema),
  authController.changePassword
);

export default router;
