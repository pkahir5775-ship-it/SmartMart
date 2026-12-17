import * as auditLogService from "../services/auditLog.service.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const getAuditLogs = asyncHandler(async (req, res) => {
  const result = await auditLogService.getAuditLogs(req.query);
  res.status(200).json(new ApiResponse(200, result, "Audit logs retrieved"));
});

export const getAuditLogById = asyncHandler(async (req, res) => {
  const log = await auditLogService.getAuditLogById(req.params.id);
  res.status(200).json(new ApiResponse(200, { log }, "Audit log retrieved"));
});

export const getAuditLogFilterOptions = asyncHandler(async (_req, res) => {
  const options = await auditLogService.getAuditLogFilterOptions();
  res.status(200).json(new ApiResponse(200, options, "Audit log filters retrieved"));
});
