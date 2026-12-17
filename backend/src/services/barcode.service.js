import mongoose from "mongoose";
import { Product } from "../models/Product.js";
import { ApiError } from "../utils/ApiError.js";
import { getSellableStockByProductIds } from "./inventory.service.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

export const normalizeBarcode = (rawCode) =>
  typeof rawCode === "string" ? rawCode.trim() : "";

/**
 * Reusable barcode lookup designed for both Catalog lookups and Phase 8 POS scanning.
 */
export const findProductByBarcode = async (rawCode, { activeOnly = true } = {}) => {
  assertDbConnected();

  const barcode = normalizeBarcode(rawCode);
  if (!barcode) {
    throw new ApiError(400, "Barcode value is required.");
  }

  const query = { barcode };
  if (activeOnly) {
    query.isActive = true;
  }

  const product = await Product.findOne(query)
    .populate("categoryId", "name slug isActive")
    .lean();

  if (!product) {
    throw new ApiError(404, `No product found for barcode '${barcode}'.`);
  }

  const sellableStock = await getSellableStockByProductIds([product._id]);
  return {
    ...product,
    availableStock: sellableStock.get(product._id.toString()) || 0
  };
};

export const isBarcodeAvailable = async (rawCode, excludeProductId = null) => {
  assertDbConnected();

  const barcode = normalizeBarcode(rawCode);
  if (!barcode) {
    return { available: true };
  }

  const filter = { barcode };
  if (excludeProductId) {
    filter._id = { $ne: excludeProductId };
  }

  const existing = await Product.exists(filter);
  return { available: !existing };
};
