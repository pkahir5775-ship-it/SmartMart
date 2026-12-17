import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as supplierPaymentService from "../services/supplierPayment.service.js";

export const getSupplierPaymentOverview = asyncHandler(async (req, res) => {
  const result = await supplierPaymentService.getSupplierPaymentOverview(
    req.query
  );
  res
    .status(200)
    .json(
      new ApiResponse(200, result, "Supplier payment overview retrieved")
    );
});

export const getSupplierPaymentHistory = asyncHandler(async (req, res) => {
  const result = await supplierPaymentService.getSupplierPaymentHistory(
    req.query
  );
  res
    .status(200)
    .json(new ApiResponse(200, result, "Supplier payment history retrieved"));
});

export const createSupplierPayment = asyncHandler(async (req, res) => {
  const result = await supplierPaymentService.createSupplierPayment({
    ...req.body,
    recordedBy: req.user._id,
    recordedByName: req.user.name,
    auditActor: req.user,
    idempotencyKey: req.get("Idempotency-Key")
  });
  const statusCode = result.idempotentReplay ? 200 : 201;
  res.status(statusCode).json(
    new ApiResponse(
      statusCode,
      result,
      result.idempotentReplay
        ? "Existing supplier payment returned"
        : "Supplier payment recorded successfully"
    )
  );
});
