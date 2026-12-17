import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as inventoryService from "../services/inventory.service.js";
import * as stockValuationService from "../services/stockValuation.service.js";
import * as stockMovementService from "../services/stockMovement.service.js";
import { generateStockValuationPdf } from "../services/stockValuationPdf.service.js";

export const getInventoryOverview = asyncHandler(async (_req, res) => {
  const overview = await inventoryService.getInventoryOverview();
  res
    .status(200)
    .json(new ApiResponse(200, { overview }, "Inventory overview retrieved"));
});

export const getInventoryList = asyncHandler(async (req, res) => {
  const result = await inventoryService.getInventoryList(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, result, "Inventory list retrieved"));
});

export const getLowStockProducts = asyncHandler(async (req, res) => {
  const includeOutOfStock = req.query.includeOutOfStock !== "false";
  const products = await inventoryService.getLowStockProducts({
    includeOutOfStock,
    limit: req.query.limit
  });
  res
    .status(200)
    .json(new ApiResponse(200, { products }, "Low stock products retrieved"));
});

export const getOutOfStockProducts = asyncHandler(async (req, res) => {
  const limit = Number(req.query.limit) || 50;
  const products = await inventoryService.getOutOfStockProducts(limit);
  res
    .status(200)
    .json(new ApiResponse(200, { products }, "Out-of-stock products retrieved"));
});

export const getExpiringBatches = asyncHandler(async (req, res) => {
  const batches = await inventoryService.getExpiringBatches(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, { batches }, "Expiring batches retrieved"));
});

export const getProductInventory = asyncHandler(async (req, res) => {
  const detail = await inventoryService.getProductInventoryDetail(
    req.params.productId
  );
  res
    .status(200)
    .json(new ApiResponse(200, detail, "Product inventory details retrieved"));
});

export const getStockMovements = asyncHandler(async (req, res) => {
  const result = await stockMovementService.getStockMovements(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, result, "Stock movements retrieved"));
});

export const getStockValuation = asyncHandler(async (req, res) => {
  const report = await stockValuationService.getStockValuationReport(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, report, "Stock valuation report retrieved"));
});

export const getStockValuationPdf = asyncHandler(async (req, res) => {
  const report = await stockValuationService.getStockValuationReport({
    ...req.query,
    exportAll: true
  });
  const pdf = await generateStockValuationPdf(report);
  const filename = `SmartMart-Stock-Valuation-${new Date()
    .toISOString()
    .slice(0, 10)}.pdf`;
  res
    .status(200)
    .type("application/pdf")
    .set("Content-Disposition", `attachment; filename="${filename}"`)
    .send(pdf);
});

export const adjustStock = asyncHandler(async (req, res) => {
  const result = await inventoryService.adjustStock({
    ...req.body,
    userId: req.user._id,
    auditActor: req.user
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Stock adjusted successfully"));
});
