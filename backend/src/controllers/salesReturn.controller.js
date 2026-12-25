import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  approveSalesReturnRefund,
} from "../services/payments.service.js";
import {
  createSalesReturn,
  getReturnableSale,
  getSalesReturnById,
  getSalesReturns
} from "../services/salesReturn.service.js";

export const getReturnableSaleDetails = asyncHandler(async (req, res) => {
  const result = await getReturnableSale(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, result, "Returnable sale details retrieved"));
});

export const createReturn = asyncHandler(async (req, res) => {
  const salesReturn = await createSalesReturn({
    ...req.body,
    createdBy: req.user._id,
    auditActor: req.user,
    idempotencyKey: req.get("Idempotency-Key")
  });
  res
    .status(201)
    .json(new ApiResponse(201, { salesReturn }, "Sales return recorded"));
});

export const listReturns = asyncHandler(async (req, res) => {
  const result = await getSalesReturns(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, result, "Sales returns retrieved"));
});

export const getReturnDetails = asyncHandler(async (req, res) => {
  const salesReturn = await getSalesReturnById(req.params.returnId);
  res
    .status(200)
    .json(new ApiResponse(200, { salesReturn }, "Sales return details retrieved"));
});

export const approveReturnRefund = asyncHandler(async (req, res) => {
  const result = await approveSalesReturnRefund({
    returnId: req.params.returnId,
    actor: req.user
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Razorpay refund request processed"));
});
