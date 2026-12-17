import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as authService from "../services/auth.service.js";
import {
  buildAuditChanges,
  recordAuditLog
} from "../services/auditLog.service.js";

export const getSetupStatus = asyncHandler(async (_req, res) => {
  const status = await authService.getSetupStatus();
  res.status(200).json(new ApiResponse(200, status, "Setup status retrieved"));
});

export const setupInitialAdmin = asyncHandler(async (req, res) => {
  const result = await authService.setupInitialAdmin(req.body);
  await recordAuditLog({
    actor: { _id: result.user.id, name: result.user.name, role: result.user.role },
    action: "create",
    module: "users",
    recordId: result.user.id,
    recordReference: "Initial Admin",
    summary: "Initial Admin account created",
    changes: buildAuditChanges("users", {}, {
      role: result.user.role,
      status: result.user.status,
      isActive: result.user.isActive
    })
  });
  res
    .status(201)
    .json(new ApiResponse(201, result, "Initial Admin account created"));
});

export const signup = asyncHandler(async (req, res) => {
  const result = await authService.signupUser(req.body);
  await recordAuditLog({
    actor: { _id: result.user.id, name: result.user.name, role: result.user.role },
    action: "create",
    module: "users",
    recordId: result.user.id,
    recordReference: result.user.role,
    summary: "Staff registration request submitted",
    changes: buildAuditChanges("users", {}, {
      role: result.user.role,
      status: result.user.status,
      isActive: false
    })
  });
  res
    .status(201)
    .json(
      new ApiResponse(
        201,
        result,
        "Your registration request has been submitted. Please wait for Admin approval."
      )
    );
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.loginUser(req.body);
  await recordAuditLog({
    actor: { _id: result.user.id, name: result.user.name, role: result.user.role },
    action: "login",
    module: "auth",
    recordId: result.user.id,
    recordReference: result.user.role,
    summary: "User logged in"
  });
  res.status(200).json(new ApiResponse(200, result, "Login successful"));
});

export const logout = asyncHandler(async (req, res) => {
  await recordAuditLog({
    actor: req.user,
    action: "logout",
    module: "auth",
    recordId: req.user._id,
    recordReference: req.user.role,
    summary: "User logged out"
  });
  res.status(200).json(
    new ApiResponse(
      200,
      { loggedOut: true },
      "Logged out successfully. Discard your access token on the client."
    )
  );
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await authService.getCurrentUserProfile(req.user._id);
  res
    .status(200)
    .json(new ApiResponse(200, { user }, "Current user profile retrieved"));
});

export const changePassword = asyncHandler(async (req, res) => {
  await authService.changeUserPassword({
    userId: req.user._id,
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword
  });
  await recordAuditLog({
    actor: req.user,
    action: "update",
    module: "users",
    recordId: req.user._id,
    recordReference: "Password",
    summary: "User password changed"
  });

  res
    .status(200)
    .json(new ApiResponse(200, { updated: true }, "Password updated successfully"));
});
