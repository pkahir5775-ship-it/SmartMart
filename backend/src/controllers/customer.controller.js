import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as customerService from "../services/customer.service.js";
import { buildAuditChanges, recordAuditLog } from "../services/auditLog.service.js";

export const createCustomer = asyncHandler(async (req, res) => {
  const customer = await customerService.createCustomer(req.body, req.user._id);
  await recordAuditLog({
    actor: req.user,
    action: "create",
    module: "customers",
    recordId: customer._id,
    recordReference: `Customer ${customer._id}`,
    summary: "Customer profile created",
    changes: buildAuditChanges("customers", {}, customer)
  });
  res.status(201).json(new ApiResponse(201, { customer }, "Customer created successfully"));
});

export const getCustomers = asyncHandler(async (req, res) => {
  const result = await customerService.getCustomers(req.query);
  res.status(200).json(new ApiResponse(200, result, "Customers retrieved successfully"));
});

export const searchCustomers = asyncHandler(async (req, res) => {
  const customers = await customerService.searchActiveCustomers(req.query);
  res.status(200).json(new ApiResponse(200, { customers }, "Customers found"));
});

export const getCustomerById = asyncHandler(async (req, res) => {
  const customer = await customerService.getCustomerById(req.params.customerId);
  res.status(200).json(new ApiResponse(200, { customer }, "Customer retrieved successfully"));
});

export const getCustomerPurchaseHistory = asyncHandler(async (req, res) => {
  const result = await customerService.getCustomerPurchaseHistory(
    req.params.customerId,
    req.query
  );
  res.status(200).json(new ApiResponse(200, result, "Customer purchase history retrieved"));
});

export const updateCustomer = asyncHandler(async (req, res) => {
  const before = await customerService.getCustomerById(req.params.customerId);
  const customer = await customerService.updateCustomer(
    req.params.customerId,
    req.body
  );
  await recordAuditLog({
    actor: req.user,
    action: "update",
    module: "customers",
    recordId: customer._id,
    recordReference: `Customer ${customer._id}`,
    summary: "Customer profile updated",
    changes: buildAuditChanges("customers", before, customer)
  });
  res.status(200).json(new ApiResponse(200, { customer }, "Customer updated successfully"));
});

export const setCustomerStatus = asyncHandler(async (req, res) => {
  const before = await customerService.getCustomerById(req.params.customerId);
  const customer = await customerService.setCustomerStatus(
    req.params.customerId,
    req.body.isActive
  );
  await recordAuditLog({
    actor: req.user,
    action: customer.isActive ? "activate" : "deactivate",
    module: "customers",
    recordId: customer._id,
    recordReference: `Customer ${customer._id}`,
    summary: `Customer ${customer.isActive ? "activated" : "archived"}`,
    changes: buildAuditChanges("customers", before, customer)
  });
  res.status(200).json(
    new ApiResponse(
      200,
      { customer },
      `Customer ${customer.isActive ? "activated" : "archived"} successfully`
    )
  );
});

export const archiveCustomer = asyncHandler(async (req, res) => {
  const before = await customerService.getCustomerById(req.params.customerId);
  const customer = await customerService.setCustomerStatus(
    req.params.customerId,
    false
  );
  await recordAuditLog({
    actor: req.user,
    action: "deactivate",
    module: "customers",
    recordId: customer._id,
    recordReference: `Customer ${customer._id}`,
    summary: "Customer archived",
    changes: buildAuditChanges("customers", before, customer)
  });
  res.status(200).json(
    new ApiResponse(200, { customer }, "Customer archived successfully")
  );
});
