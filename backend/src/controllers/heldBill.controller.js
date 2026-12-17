import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  cancelHeldBill,
  createHeldBill,
  listHeldBills,
  resumeHeldBill
} from "../services/heldBill.service.js";

export const getHeldBills = asyncHandler(async (req, res) => {
  const heldBills = await listHeldBills(req.user._id);
  res
    .status(200)
    .json(new ApiResponse(200, { heldBills }, "Held bills retrieved"));
});

export const holdBill = asyncHandler(async (req, res) => {
  const heldBill = await createHeldBill({
    ...req.body,
    heldBy: req.user._id,
    role: req.user.role
  });
  res
    .status(201)
    .json(new ApiResponse(201, { heldBill }, "Bill placed on hold"));
});

export const resumeBill = asyncHandler(async (req, res) => {
  const result = await resumeHeldBill({
    heldBillId: req.params.heldBillId,
    heldBy: req.user._id,
    role: req.user.role
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Held bill resumed"));
});

export const deleteHeldBill = asyncHandler(async (req, res) => {
  const heldBill = await cancelHeldBill({
    heldBillId: req.params.heldBillId,
    heldBy: req.user._id
  });
  res
    .status(200)
    .json(new ApiResponse(200, { heldBill }, "Held bill cancelled"));
});
