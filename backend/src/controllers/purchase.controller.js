import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as purchaseService from "../services/purchase.service.js";
import { buildAuditChanges, recordAuditLog } from "../services/auditLog.service.js";

export const createPurchaseOrder = asyncHandler(async (req, res) => {
  const purchaseOrder = await purchaseService.createPurchaseOrder({
    ...req.body,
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
  res
    .status(201)
    .json(
      new ApiResponse(201, { purchaseOrder }, "Purchase order created successfully")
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
