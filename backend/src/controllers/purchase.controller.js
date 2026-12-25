import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as purchaseService from "../services/purchase.service.js";
import { buildAuditChanges, recordAuditLog } from "../services/auditLog.service.js";
import { ApiError } from "../utils/ApiError.js";

export const createPurchaseOrder = asyncHandler(async (req, res) => {
  const requestKey = req.get("Idempotency-Key") || "";
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(requestKey)) {
    throw new ApiError(400, "A valid Idempotency-Key header is required.");
  }
  const purchaseOrder = await purchaseService.createPurchaseOrder({
    ...req.body,
    requestKey,
    userId: req.user._id
  });
  await recordAuditLog({
    actor: req.user,
    action: "create",
    module: "purchase-orders",
    recordId: purchaseOrder._id,
    recordReference: purchaseOrder.poNumber,
    summary: "Purchase order created",
    changes: buildAuditChanges("purchase-orders", {}, {
      ...purchaseOrder.toObject(),
      itemCount: purchaseOrder.items.length
    })
  });
  const emailDelivery = purchaseOrder.emailDelivery;
  const message = emailDelivery?.status === "sent"
    ? `Purchase order created and emailed to ${emailDelivery.recipient}.`
    : `Purchase order created, but supplier email was not sent: ${emailDelivery?.lastError || "delivery is pending"}`;
  res
    .status(201)
    .json(
      new ApiResponse(201, { purchaseOrder }, message)
    );
});

export const getPurchaseOrders = asyncHandler(async (req, res) => {
  const result = await purchaseService.getPurchaseOrders(req.query);
  res
    .status(200)
    .json(
      new ApiResponse(200, result, "Purchase orders retrieved successfully")
    );
});

export const getPurchaseOrderById = asyncHandler(async (req, res) => {
  const result = await purchaseService.getPurchaseOrderById(req.params.id);
  res
    .status(200)
    .json(
      new ApiResponse(200, result, "Purchase order details retrieved successfully")
    );
});

export const updatePurchaseOrder = asyncHandler(async (req, res) => {
  const before = (await purchaseService.getPurchaseOrderById(req.params.id)).purchaseOrder;
  const purchaseOrder = await purchaseService.updateDraftPurchaseOrder(
    req.params.id,
    req.body
  );
  await recordAuditLog({
    actor: req.user,
    action: "update",
    module: "purchase-orders",
    recordId: purchaseOrder._id,
    recordReference: purchaseOrder.poNumber,
    summary: "Draft purchase order updated",
    changes: buildAuditChanges(
      "purchase-orders",
      { ...before, itemCount: before.items.length },
      { ...purchaseOrder.toObject(), itemCount: purchaseOrder.items.length }
    )
  });
  res
    .status(200)
    .json(
      new ApiResponse(200, { purchaseOrder }, "Purchase order updated successfully")
    );
});

export const approvePurchaseOrder = asyncHandler(async (req, res) => {
  const before = (await purchaseService.getPurchaseOrderById(req.params.id)).purchaseOrder;
  const purchaseOrder = await purchaseService.approvePurchaseOrder(
    req.params.id,
    req.user._id
  );
  await recordAuditLog({
    actor: req.user,
    action: "approve",
    module: "purchase-orders",
    recordId: purchaseOrder._id,
    recordReference: purchaseOrder.poNumber,
    summary: "Purchase order approved",
    changes: buildAuditChanges(
      "purchase-orders",
      { ...before, itemCount: before.items.length },
      { ...purchaseOrder.toObject(), itemCount: purchaseOrder.items.length }
    )
  });
  res
    .status(200)
    .json(
      new ApiResponse(200, { purchaseOrder }, "Purchase order approved successfully")
    );
});

export const cancelPurchaseOrder = asyncHandler(async (req, res) => {
  const before = (await purchaseService.getPurchaseOrderById(req.params.id)).purchaseOrder;
  const purchaseOrder = await purchaseService.cancelPurchaseOrder(req.params.id);
  await recordAuditLog({
    actor: req.user,
    action: "status_change",
    module: "purchase-orders",
    recordId: purchaseOrder._id,
    recordReference: purchaseOrder.poNumber,
    summary: "Purchase order cancelled",
    changes: buildAuditChanges(
      "purchase-orders",
      { ...before, itemCount: before.items.length },
      { ...purchaseOrder.toObject(), itemCount: purchaseOrder.items.length }
    )
  });
  res
    .status(200)
    .json(
      new ApiResponse(200, { purchaseOrder }, "Purchase order cancelled successfully")
    );
});

export const resendPurchaseOrderEmail = asyncHandler(async (req, res) => {
  const purchaseOrder = await purchaseService.resendPurchaseOrderEmail(
    req.params.id
  );
  await recordAuditLog({
    actor: req.user,
    action: "update",
    module: "purchase-orders",
    recordId: purchaseOrder._id,
    recordReference: purchaseOrder.poNumber,
    summary: "Purchase order email resend attempted"
  });
  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { purchaseOrder },
        purchaseOrder.emailDelivery?.status === "sent"
          ? "Purchase order email sent successfully."
          : `Purchase order email failed: ${purchaseOrder.emailDelivery?.lastError || "delivery failed"}`
      )
    );
});
