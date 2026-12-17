import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as grnService from "../services/grn.service.js";

export const createGrn = asyncHandler(async (req, res) => {
  const result = await grnService.createGrn({
    ...req.body,
    userId: req.user._id,
    auditActor: req.user
  });
  res
    .status(201)
    .json(
      new ApiResponse(201, result, "Goods received and inventory updated successfully")
    );
});

export const getGrns = asyncHandler(async (req, res) => {
  const result = await grnService.getGrns(req.query);
  res
    .status(200)
    .json(
      new ApiResponse(200, result, "Goods receipt notes retrieved successfully")
    );
});

export const getGrnById = asyncHandler(async (req, res) => {
  const grn = await grnService.getGrnById(req.params.id);
  res
    .status(200)
    .json(new ApiResponse(200, { grn }, "Goods receipt note retrieved successfully"));
});
