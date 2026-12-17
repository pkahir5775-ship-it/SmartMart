import mongoose from "mongoose";
import { Product } from "../models/Product.js";
import { StockMovement } from "../models/StockMovement.js";
import { ApiError } from "../utils/ApiError.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const recordStockMovement = async (entry, session = null) => {
  const options = session ? { session } : undefined;
  const [movement] = await StockMovement.create([entry], options);
  return movement;
};

export const getStockMovements = async ({
  search = "",
  productId = "",
  movementType = "all",
  page = 1,
  limit = 15
}) => {
  assertDbConnected();

  const filter = {};

  if (productId) {
    filter.productId = productId;
  }

  if (movementType && movementType !== "all") {
    filter.movementType = movementType;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    const matchingProducts = await Product.find({
      $or: [{ name: regex }, { sku: regex }, { barcode: regex }]
    })
      .select("_id")
      .lean();

    const productIds = matchingProducts.map((p) => p._id);
    filter.$or = [
      { productId: { $in: productIds } },
      { reason: regex },
      { referenceId: regex },
      { batchNo: regex }
    ];
  }

  const skip = (page - 1) * limit;

  const [movements, total] = await Promise.all([
    StockMovement.find(filter)
      .populate("productId", "name sku barcode unit")
      .populate("createdBy", "name email role")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    StockMovement.countDocuments(filter)
  ]);

  return {
    movements,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};
