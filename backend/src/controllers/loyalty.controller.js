import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as loyaltyService from "../services/loyalty.service.js";
import { buildAuditChanges, recordAuditLog } from "../services/auditLog.service.js";

export const getSettings = asyncHandler(async (_req, res) => {
  const settings = await loyaltyService.getLoyaltySettings();
  res.status(200).json(new ApiResponse(200, { settings }, "Loyalty rules retrieved"));
});

export const updateSettings = asyncHandler(async (req, res) => {
  const before = await loyaltyService.getLoyaltySettings();
  const settings = await loyaltyService.updateLoyaltySettings(req.body);
  await recordAuditLog({
    actor: req.user,
    action: "settings_update",
    module: "settings",
    recordId: settings._id || "default",
    recordReference: "Loyalty rules",
    summary: "Loyalty earning and redemption rules updated",
    changes: buildAuditChanges("settings", before, settings)
  });
  res.status(200).json(new ApiResponse(200, { settings }, "Loyalty rules updated"));
});

export const getCustomerTransactions = asyncHandler(async (req, res) => {
  const result = await loyaltyService.getCustomerLoyaltyTransactions(
    req.params.customerId,
    req.query
  );
  res.status(200).json(new ApiResponse(200, result, "Loyalty history retrieved"));
});

export const adjustCustomerPoints = asyncHandler(async (req, res) => {
  const transaction = await loyaltyService.adjustCustomerLoyaltyPoints({
    ...req.body,
    customerId: req.params.customerId,
    adjustedBy: req.user._id,
    auditActor: req.user
  });
  res.status(201).json(
    new ApiResponse(201, { transaction }, "Loyalty points adjusted")
  );
});
