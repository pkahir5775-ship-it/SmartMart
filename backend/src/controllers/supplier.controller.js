import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as supplierService from "../services/supplier.service.js";
import { buildAuditChanges, recordAuditLog } from "../services/auditLog.service.js";

export const createSupplier = asyncHandler(async (req, res) => {
  const supplier = await supplierService.createSupplier(req.body);
  await recordAuditLog({
    actor: req.user,
    action: "create",
    module: "suppliers",
    recordId: supplier._id,
    recordReference: `Supplier ${supplier._id}`,
    summary: "Supplier created",
    changes: buildAuditChanges("suppliers", {}, supplier)
  });
  res
    .status(201)
    .json(new ApiResponse(201, { supplier }, "Supplier created successfully"));
});

export const getSuppliers = asyncHandler(async (req, res) => {
  const result = await supplierService.getSuppliers(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, result, "Suppliers retrieved successfully"));
});

export const getSupplierById = asyncHandler(async (req, res) => {
  const supplier = await supplierService.getSupplierById(req.params.id);
  res
    .status(200)
    .json(new ApiResponse(200, { supplier }, "Supplier retrieved successfully"));
});

export const getSupplierHistory = asyncHandler(async (req, res) => {
  const history = await supplierService.getSupplierPurchaseHistory(req.params.id);
  res
    .status(200)
    .json(
      new ApiResponse(200, history, "Supplier purchase history retrieved successfully")
    );
});

export const updateSupplier = asyncHandler(async (req, res) => {
  const before = await supplierService.getSupplierById(req.params.id);
  const supplier = await supplierService.updateSupplier(req.params.id, req.body);
  await recordAuditLog({
    actor: req.user,
    action: "update",
    module: "suppliers",
    recordId: supplier._id,
    recordReference: `Supplier ${supplier._id}`,
    summary: "Supplier details updated",
    changes: buildAuditChanges("suppliers", before, supplier)
  });
  res
    .status(200)
    .json(new ApiResponse(200, { supplier }, "Supplier updated successfully"));
});

export const toggleSupplierStatus = asyncHandler(async (req, res) => {
  const before = await supplierService.getSupplierById(req.params.id);
  const supplier = await supplierService.setSupplierStatus(
    req.params.id,
    req.body.isActive
  );
  await recordAuditLog({
    actor: req.user,
    action: supplier.isActive ? "activate" : "deactivate",
    module: "suppliers",
    recordId: supplier._id,
    recordReference: `Supplier ${supplier._id}`,
    summary: `Supplier ${supplier.isActive ? "activated" : "deactivated"}`,
    changes: buildAuditChanges("suppliers", before, supplier)
  });
  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { supplier },
        `Supplier ${supplier.isActive ? "activated" : "deactivated"} successfully`
      )
    );
});
