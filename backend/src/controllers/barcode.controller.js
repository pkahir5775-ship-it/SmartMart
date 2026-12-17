import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as barcodeService from "../services/barcode.service.js";

export const lookupByBarcode = asyncHandler(async (req, res) => {
  const activeOnly = req.query.includeInactive !== "true";
  const product = await barcodeService.findProductByBarcode(req.params.code, {
    activeOnly
  });

  res
    .status(200)
    .json(new ApiResponse(200, { product }, "Product found for barcode"));
});

export const checkBarcodeAvailability = asyncHandler(async (req, res) => {
  const result = await barcodeService.isBarcodeAvailable(
    req.params.code,
    req.query.excludeProductId || null
  );

  res
    .status(200)
    .json(new ApiResponse(200, result, "Barcode availability checked"));
});
