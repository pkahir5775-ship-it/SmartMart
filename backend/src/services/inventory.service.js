import mongoose from "mongoose";
import { env } from "../config/env.js";
import { Product } from "../models/Product.js";
import { InventoryBatch } from "../models/InventoryBatch.js";
import { StockMovement } from "../models/StockMovement.js";
import { BATCH_STATUS } from "../constants/orderStatus.js";
import { ADJUSTMENT_MODES, STOCK_MOVEMENT_TYPES } from "../constants/stockTypes.js";
import { ApiError } from "../utils/ApiError.js";
import { recordStockMovement } from "./stockMovement.service.js";
import { buildAuditChanges, recordAuditLog } from "./auditLog.service.js";
import {
  createNotificationEvent,
  emitNotifications
} from "./notification.service.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

export const getSellableStockByProductIds = async (productIds) => {
  assertDbConnected();
  if (!Array.isArray(productIds) || productIds.length === 0) {
    return new Map();
  }

  const now = new Date();
  const stockByProduct = await InventoryBatch.aggregate([
    {
      $match: {
        productId: { $in: productIds },
        quantity: { $gt: 0 },
        status: BATCH_STATUS.ACTIVE,
        $or: [{ expiryDate: null }, { expiryDate: { $gt: now } }]
      }
    },
    {
      $group: {
        _id: "$productId",
        quantity: { $sum: "$quantity" }
      }
    }
  ]);

  return new Map(
    stockByProduct.map(({ _id, quantity }) => [_id.toString(), quantity])
  );
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const classifyStockStatus = (totalStock, minStockLevel) => {
  if (totalStock <= 0) return "out_of_stock";
  if (totalStock <= minStockLevel) return "low_stock";
  return "in_stock";
};

const isStandaloneTransactionError = (error) => {
  const msg = error?.message || "";
  return (
    error?.code === 20 ||
    msg.includes("Transaction numbers are only allowed on a replica set") ||
    msg.includes("does not support transactions")
  );
};

/**
 * Runs an operation in a transaction when supported. The standalone fallback retries
 * without a session and is not atomic across documents; callers must handle that case.
 */
export const runWithOptionalTransaction = async (work) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    if (isStandaloneTransactionError(error)) {
      return work(null);
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

const resolveMovementType = (mode, reason) => {
  if (reason === "Damaged goods") return STOCK_MOVEMENT_TYPES.DAMAGED;
  if (reason === "Expired products") return STOCK_MOVEMENT_TYPES.EXPIRED;
  if (mode === ADJUSTMENT_MODES.ADD) return STOCK_MOVEMENT_TYPES.STOCK_IN;
  if (mode === ADJUSTMENT_MODES.SUBTRACT) return STOCK_MOVEMENT_TYPES.STOCK_OUT;
  return STOCK_MOVEMENT_TYPES.ADJUSTMENT;
};

/**
 * Reusable batch addition helper (also usable by future GRN / Purchase phase).
 */
export const addBatchStock = async (
  {
    productId,
    quantity,
    batchNo = "GENERAL",
    purchasePrice = 0,
    manufacturingDate = null,
    expiryDate = null
  },
  session = null
) => {
  const normalizedBatch = (batchNo || "GENERAL").trim().toUpperCase();
  const opts = session ? { session, new: true } : { new: true };

  const existing = await InventoryBatch.findOne(
    { productId, batchNo: normalizedBatch },
    null,
    session ? { session } : undefined
  );

  if (existing) {
    const updateFields = {
      $inc: { quantity },
      $set: { status: BATCH_STATUS.ACTIVE }
    };
    if (purchasePrice > 0) updateFields.$set.purchasePrice = purchasePrice;
    if (manufacturingDate) updateFields.$set.manufacturingDate = manufacturingDate;
    if (expiryDate) updateFields.$set.expiryDate = expiryDate;

    return InventoryBatch.findByIdAndUpdate(existing._id, updateFields, opts);
  }

  const createOpts = session ? { session } : undefined;
  const [created] = await InventoryBatch.create(
    [
      {
        productId,
        batchNo: normalizedBatch,
        quantity,
        purchasePrice: purchasePrice || 0,
        manufacturingDate: manufacturingDate || null,
        expiryDate: expiryDate || null,
        status: BATCH_STATUS.ACTIVE
      }
    ],
    createOpts
  );
  return created;
};

const deductBatches = async (
  { productId, quantity, preferredBatchNo = "" } = {},
  session,
  orderByExpiry
) => {
  if (!mongoose.isValidObjectId(productId)) {
    throw new ApiError(400, "Invalid product ID.");
  }
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new ApiError(400, "Deduction quantity must be a positive whole number.");
  }
  if (typeof preferredBatchNo !== "string") {
    throw new ApiError(400, "Preferred batch number must be a string.");
  }

  const normalizedPreferredBatchNo = preferredBatchNo.trim().toUpperCase();
  const findOpts = session ? { session } : undefined;
  const now = new Date();

  const query = {
    productId,
    quantity: { $gt: 0 },
    status: BATCH_STATUS.ACTIVE,
    $or: [{ expiryDate: null }, { expiryDate: { $gt: now } }]
  };
  if (normalizedPreferredBatchNo) {
    query.batchNo = normalizedPreferredBatchNo;
  }

  const batches = await InventoryBatch.find(query, null, findOpts).lean();
  const availableQuantity = batches.reduce((total, batch) => total + batch.quantity, 0);
  if (availableQuantity < quantity) {
    if (normalizedPreferredBatchNo) {
      throw new ApiError(
        400,
        `Insufficient stock in batch '${normalizedPreferredBatchNo}'.`
      );
    }
    throw new ApiError(
      400,
      `Insufficient batch stock. Requested ${quantity}, available ${availableQuantity}.`
    );
  }

  if (orderByExpiry) {
    batches.sort((a, b) => {
      if (a.expiryDate && b.expiryDate) {
        return new Date(a.expiryDate) - new Date(b.expiryDate);
      }
      if (a.expiryDate) return -1;
      if (b.expiryDate) return 1;
      return new Date(a.createdAt) - new Date(b.createdAt);
    });
  } else {
    batches.sort(
      (a, b) =>
        new Date(a.createdAt) - new Date(b.createdAt) ||
        a._id.toString().localeCompare(b._id.toString())
    );
  }

  let remaining = quantity;
  const deductions = [];

  try {
    for (const batch of batches) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, batch.quantity);
      if (take <= 0) continue;

      const updated = await InventoryBatch.findOneAndUpdate(
        { _id: batch._id, quantity: { $gte: take } },
        { $inc: { quantity: -take } },
        session ? { session, new: true } : { new: true }
      );

      if (!updated) {
        throw new ApiError(409, "Concurrent stock update detected. Please retry.");
      }

      deductions.push({
        batchId: updated._id,
        batchNo: updated.batchNo,
        purchasePrice: batch.purchasePrice,
        quantity: take
      });

      if (updated.quantity === 0 && updated.status === BATCH_STATUS.ACTIVE) {
        await InventoryBatch.findOneAndUpdate(
          { _id: updated._id, quantity: 0 },
          { $set: { status: BATCH_STATUS.DEPLETED } },
          session ? { session, new: true } : { new: true }
        );
      }

      remaining -= take;
    }

    if (remaining > 0) {
      throw new ApiError(409, "Concurrent stock update detected. Please retry.");
    }
  } catch (error) {
    if (!session && deductions.length > 0) {
      try {
        await restoreBatchDeductions(deductions);
      } catch (rollbackError) {
        throw new ApiError(
          500,
          `Stock deduction failed and batch rollback could not be completed: ${rollbackError.message}`
        );
      }
    }
    throw error;
  }

  return deductions;
};

export const deductStockFromBatches = (params = {}, session = null) =>
  deductBatches(params, session, false);

export const deductStockFEFO = (params = {}, session = null) =>
  deductBatches(params, session, true);

const restoreBatchDeductions = async (deductions, session = null) => {
  for (const deduction of deductions) {
    const restored = await InventoryBatch.findOneAndUpdate(
      { _id: deduction.batchId },
      {
        $inc: { quantity: deduction.quantity },
        $set: { status: BATCH_STATUS.ACTIVE }
      },
      session ? { session, new: true } : { new: true }
    );

    if (!restored) {
      throw new Error(`Batch '${deduction.batchNo}' no longer exists.`);
    }
  }
};

export const getInventoryOverview = async () => {
  assertDbConnected();

  const now = new Date();
  const expiryCutoff = new Date(
    now.getTime() + env.expiryAlertDays * 24 * 60 * 60 * 1000
  );

  const [summaryRows, expiringSoonCount] = await Promise.all([
    Product.aggregate([
      { $match: { isActive: true } },
      {
        $group: {
          _id: null,
          totalProducts: { $sum: 1 },
          totalStockUnits: { $sum: "$totalStock" },
          outOfStockCount: {
            $sum: { $cond: [{ $lte: ["$totalStock", 0] }, 1, 0] }
          },
          lowStockCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $gt: ["$totalStock", 0] },
                    { $lte: ["$totalStock", "$minStockLevel"] }
                  ]
                },
                1,
                0
              ]
            }
          }
        }
      }
    ]),
    InventoryBatch.countDocuments({
      quantity: { $gt: 0 },
      status: BATCH_STATUS.ACTIVE,
      expiryDate: { $gt: now, $lte: expiryCutoff }
    })
  ]);

  const stats = summaryRows[0] || {
    totalProducts: 0,
    totalStockUnits: 0,
    lowStockCount: 0,
    outOfStockCount: 0
  };

  return {
    totalProducts: stats.totalProducts,
    totalStockUnits: stats.totalStockUnits,
    lowStockCount: stats.lowStockCount,
    outOfStockCount: stats.outOfStockCount,
    expiringSoonCount
  };
};

export const getInventoryList = async ({
  search = "",
  categoryId = "",
  stockStatus = "all",
  sortBy = "name",
  sortOrder = "asc",
  page = 1,
  limit = 15
}) => {
  assertDbConnected();

  const filter = { isActive: true };

  if (categoryId) {
    if (!mongoose.isValidObjectId(categoryId)) {
      throw new ApiError(400, "Invalid category filter.");
    }
    filter.categoryId = categoryId;
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: regex }, { sku: regex }, { barcode: regex }];
  }

  // Use $expr for stock status filters - the new compound index on { isActive: 1, totalStock: 1, minStockLevel: 1 }
  // will help with these queries
  if (stockStatus === "out_of_stock") {
    filter.totalStock = { $lte: 0 };
  } else if (stockStatus === "low_stock") {
    filter.$expr = {
      $and: [
        { $gt: ["$totalStock", 0] },
        { $lte: ["$totalStock", "$minStockLevel"] }
      ]
    };
  } else if (stockStatus === "in_stock") {
    filter.$expr = { $gt: ["$totalStock", "$minStockLevel"] };
  }

  const sort = { [sortBy]: sortOrder === "desc" ? -1 : 1 };
  const skip = (page - 1) * limit;

  // Optimized: Use aggregation with $lookup to fetch batch counts in a single pipeline
  // This reduces round-trips to the database
  const pipeline = [
    { $match: filter },
    {
      $lookup: {
        from: "inventorybatches",
        let: { productId: "$_id" },
        pipeline: [
          { $match: { $expr: { $and: [{ $eq: ["$productId", "$$productId"] }, { $gt: ["$quantity", 0] }] } } },
          { $count: "activeBatches" }
        ],
        as: "batchInfo"
      }
    },
    {
      $addFields: {
        activeBatches: { $ifNull: [{ $arrayElemAt: ["$batchInfo.activeBatches", 0] }, 0] },
        stockStatus: {
          $cond: [
            { $lte: ["$totalStock", 0] },
            "out_of_stock",
            {
              $cond: [
                { $lte: ["$totalStock", "$minStockLevel"] },
                "low_stock",
                "in_stock"
              ]
            }
          ]
        }
      }
    },
    { $unset: "batchInfo" },
    { $sort: sort },
    { $skip: skip },
    { $limit: limit },
    {
      $lookup: {
        from: "categories",
        localField: "categoryId",
        foreignField: "_id",
        as: "categoryId"
      }
    },
    { $unwind: { path: "$categoryId", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        categoryId: { _id: 1, name: 1, slug: 1 }
      }
    }
  ];

  const [products, total] = await Promise.all([
    Product.aggregate(pipeline),
    Product.countDocuments(filter)
  ]);

  return {
    items: products,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

/**
 * Reusable low-stock detection service (powers /inventory/low-stock and Admin Dashboard).
 */
export const getLowStockProducts = async ({
  includeOutOfStock = true,
  limit = 20
} = {}) => {
  assertDbConnected();

  const expr = includeOutOfStock
    ? { $lte: ["$totalStock", "$minStockLevel"] }
    : {
        $and: [
          { $gt: ["$totalStock", 0] },
          { $lte: ["$totalStock", "$minStockLevel"] }
        ]
      };

  const products = await Product.find({
    isActive: true,
    $expr: expr
  })
    .populate("categoryId", "name")
    .sort({ totalStock: 1, name: 1 })
    .limit(limit)
    .lean();

  return products.map((p) => ({
    ...p,
    stockStatus: classifyStockStatus(p.totalStock, p.minStockLevel)
  }));
};

export const getOutOfStockProducts = async (limit = 50) => {
  assertDbConnected();

  const products = await Product.find({
    isActive: true,
    totalStock: { $lte: 0 }
  })
    .populate("categoryId", "name")
    .sort({ name: 1 })
    .limit(limit)
    .lean();

  return products.map((p) => ({
    ...p,
    stockStatus: "out_of_stock"
  }));
};

export const getExpiringBatches = async ({
  days = env.expiryAlertDays,
  limit = 20,
  batchId = "",
  nearExpiry = false
} = {}) => {
  assertDbConnected();

  const now = new Date();
  const cutoff = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  const filter = batchId
    ? { _id: batchId }
    : nearExpiry
      ? {
          quantity: { $gt: 0 },
          status: BATCH_STATUS.ACTIVE,
          expiryDate: { $gt: now, $lte: cutoff }
        }
      : {
        quantity: { $gt: 0 },
        expiryDate: { $ne: null, $lte: cutoff }
      };
  const batches = await InventoryBatch.find(filter)
    .populate("productId", "name sku barcode unit imageUrl")
    .sort({ expiryDate: 1 })
    .limit(limit)
    .lean();

  return batches.map((b) => ({
    ...b,
    isExpired: new Date(b.expiryDate) <= now,
    remainingDays: Math.ceil((new Date(b.expiryDate) - now) / (24 * 60 * 60 * 1000))
  }));
};

export const getProductInventoryDetail = async (productId) => {
  assertDbConnected();

  if (!mongoose.isValidObjectId(productId)) {
    throw new ApiError(400, "Invalid product ID.");
  }

  const product = await Product.findById(productId)
    .populate("categoryId", "name slug")
    .lean();

  if (!product) {
    throw new ApiError(404, "Product not found.");
  }

  const [batches, recentMovements] = await Promise.all([
    InventoryBatch.find({ productId })
      .sort({ expiryDate: 1, createdAt: -1 })
      .lean(),
    StockMovement.find({ productId })
      .populate("createdBy", "name role")
      .sort({ createdAt: -1 })
      .limit(10)
      .lean()
  ]);

  return {
    product: {
      ...product,
      stockStatus: classifyStockStatus(product.totalStock, product.minStockLevel)
    },
    batches,
    recentMovements
  };
};

export const adjustStock = async ({
  productId,
  mode,
  quantity,
  reason,
  notes = "",
  batchNo = "",
  purchasePrice = "",
  manufacturingDate = "",
  expiryDate = "",
  userId,
  auditActor
}) => {
  assertDbConnected();

  if (!mongoose.isValidObjectId(productId)) {
    throw new ApiError(400, "Invalid product ID.");
  }
  if (!Object.values(ADJUSTMENT_MODES).includes(mode)) {
    throw new ApiError(400, "Invalid stock adjustment mode.");
  }
  if (
    !Number.isSafeInteger(quantity) ||
    quantity < 0 ||
    (mode !== ADJUSTMENT_MODES.SET && quantity === 0)
  ) {
    throw new ApiError(400, "Stock adjustment quantity is invalid.");
  }

  const result = await runWithOptionalTransaction(async (session) => {
    const findOpts = session ? { session } : undefined;
    const product = await Product.findById(productId, null, findOpts);
    if (!product) {
      throw new ApiError(404, "Product not found.");
    }

    const previousStock = product.totalStock || 0;
    let delta = 0;

    if (mode === ADJUSTMENT_MODES.ADD) {
      delta = quantity;
    } else if (mode === ADJUSTMENT_MODES.SUBTRACT) {
      delta = -quantity;
    } else if (mode === ADJUSTMENT_MODES.SET) {
      delta = quantity - previousStock;
    }

    if (!Number.isSafeInteger(delta)) {
      throw new ApiError(400, "Stock adjustment quantity is invalid.");
    }

    const updatedStock = previousStock + delta;
    if (updatedStock < 0) {
      throw new ApiError(
        400,
        `Insufficient stock. Current available stock is ${previousStock} ${product.unit}.`
      );
    }

    if (delta === 0) {
      throw new ApiError(
        400,
        `Stock is already ${previousStock} ${product.unit}. No adjustment needed.`
      );
    }

    let deductions = [];
    let updatedProduct = null;
    let productStockUpdated = false;
    let primaryBatch = null;

    try {
      if (delta < 0) {
        if (previousStock < Math.abs(delta)) {
          throw new ApiError(
            400,
            `Insufficient stock. Current available stock is ${previousStock} ${product.unit}.`
          );
        }

        deductions = await deductStockFEFO(
          {
            productId,
            quantity: Math.abs(delta),
            preferredBatchNo: batchNo
          },
          session
        );
        if (deductions.length === 1) {
          primaryBatch = {
            _id: deductions[0].batchId,
            batchNo: deductions[0].batchNo
          };
        }
      }

      // Conditional decrement prevents concurrent adjustments from making stock negative.
      const productFilter =
        delta < 0
          ? { _id: productId, totalStock: { $gte: Math.abs(delta) } }
          : { _id: productId };

      updatedProduct = await Product.findOneAndUpdate(
        productFilter,
        { $inc: { totalStock: delta } },
        session ? { session, new: true } : { new: true }
      ).populate("categoryId", "name slug");

      if (!updatedProduct) {
        throw new ApiError(
          409,
          "Concurrent stock change prevented negative inventory. Please refresh and retry."
        );
      }
      productStockUpdated = true;

      if (delta > 0) {
        primaryBatch = await addBatchStock(
          {
            productId,
            quantity: delta,
            batchNo: batchNo || "GENERAL",
            purchasePrice: purchasePrice === "" ? product.costPrice : Number(purchasePrice),
            manufacturingDate: manufacturingDate ? new Date(manufacturingDate) : null,
            expiryDate: expiryDate ? new Date(expiryDate) : null
          },
          session
        );
      }

      const movement = await recordStockMovement(
        {
          productId,
          batchId: primaryBatch?._id || null,
          batchNo: primaryBatch?.batchNo || "",
          movementType: resolveMovementType(mode, reason),
          quantity: Math.abs(delta),
          quantityDelta: delta,
          previousStock: updatedProduct.totalStock - delta,
          updatedStock: updatedProduct.totalStock,
          reason,
          notes,
          referenceType: "Manual",
          createdBy: userId
        },
        session
      );

      if (auditActor) {
        await recordAuditLog({
          actor: auditActor,
          action: "adjust",
          module: "inventory",
          recordId: movement._id,
          recordReference: product.sku || product._id,
          summary: "Inventory stock adjusted",
          changes: buildAuditChanges("inventory", {}, {
            productId: product._id,
            batchNo: primaryBatch?.batchNo || batchNo,
            quantity: Math.abs(delta),
            mode,
            previousStock: updatedProduct.totalStock - delta,
            updatedStock: updatedProduct.totalStock
          }),
          session
        });
      }

      const notifications =
        product.totalStock > product.minStockLevel &&
        updatedProduct.totalStock <= product.minStockLevel
          ? await createNotificationEvent(
              {
                eventKey: `low-stock:adjustment:${movement._id}`,
                type: "low_stock",
                title:
                  updatedProduct.totalStock <= 0
                    ? "Product out of stock"
                    : "Low stock alert",
                message: `${product.name} (${product.sku}) has ${updatedProduct.totalStock} units; threshold is ${product.minStockLevel}.`,
                recordType: "Product",
                recordId: product._id,
                recordReference: product.sku
              },
              session
            )
          : [];

      return {
        product: {
          ...updatedProduct.toObject(),
          stockStatus: classifyStockStatus(
            updatedProduct.totalStock,
            updatedProduct.minStockLevel
          )
        },
        movement,
        notifications
      };
    } catch (error) {
      if (delta < 0 && !session) {
        const rollbackErrors = [];

        if (productStockUpdated) {
          try {
            const restoredProduct = await Product.findOneAndUpdate(
              { _id: productId },
              { $inc: { totalStock: Math.abs(delta) } },
              { new: true }
            );
            if (!restoredProduct) {
              throw new Error("Product no longer exists.");
            }
          } catch (rollbackError) {
            rollbackErrors.push(rollbackError.message);
          }
        }

        if (deductions.length > 0) {
          try {
            await restoreBatchDeductions(deductions);
          } catch (rollbackError) {
            rollbackErrors.push(rollbackError.message);
          }
        }

        if (rollbackErrors.length > 0) {
          throw new ApiError(
            500,
            `Stock deduction failed and rollback was incomplete. Inventory reconciliation is required: ${rollbackErrors.join("; ")}`
          );
        }
      }

      throw error;
    }
  });
  emitDashboardEvent(DASHBOARD_EVENTS.INVENTORY_CHANGED, result.product._id);
  if (auditActor) {
    emitDashboardEvent(DASHBOARD_EVENTS.AUDIT_LOGS_CHANGED, result.movement._id);
  }
  emitNotifications(result.notifications || []);
  const { notifications: _notifications, ...publicResult } = result;
  return publicResult;
};
