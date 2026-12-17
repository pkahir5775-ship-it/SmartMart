import mongoose from "mongoose";
import { Supplier } from "../models/Supplier.js";
import { PurchaseOrder } from "../models/PurchaseOrder.js";
import { GoodsReceipt } from "../models/GoodsReceipt.js";
import { ApiError } from "../utils/ApiError.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const createSupplier = async (payload) => {
  assertDbConnected();

  const duplicate = await Supplier.findOne({
    $or: [{ email: payload.email }, { phone: payload.phone }]
  }).lean();

  if (duplicate) {
    const conflictField = duplicate.email === payload.email ? "email" : "phone";
    throw new ApiError(
      409,
      `A supplier with this ${conflictField} already exists.`
    );
  }

  const supplier = await Supplier.create(payload);
  emitDashboardEvent(DASHBOARD_EVENTS.SUPPLIERS_CHANGED, supplier._id);
  return supplier;
};

export const getSuppliers = async ({
  search = "",
  isActive = "all",
  city = "",
  page = 1,
  limit = 15
}) => {
  assertDbConnected();

  const filter = {};
  if (isActive === "true") filter.isActive = true;
  if (isActive === "false") filter.isActive = false;
  if (city) filter.city = new RegExp(`^${escapeRegex(city)}$`, "i");

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { name: regex },
      { companyName: regex },
      { contactPerson: regex },
      { email: regex },
      { phone: regex },
      { gstin: regex }
    ];
  }

  const skip = (page - 1) * limit;

  const [suppliers, total] = await Promise.all([
    Supplier.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Supplier.countDocuments(filter)
  ]);

  return {
    suppliers,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const getSupplierById = async (id) => {
  assertDbConnected();

  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid supplier ID.");
  }

  const supplier = await Supplier.findById(id).lean();
  if (!supplier) {
    throw new ApiError(404, "Supplier not found.");
  }

  return supplier;
};

export const getSupplierPurchaseHistory = async (id) => {
  const supplier = await getSupplierById(id);

  const [purchaseOrders, goodsReceipts] = await Promise.all([
    PurchaseOrder.find({ supplierId: id })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
    GoodsReceipt.find({ supplierId: id })
      .populate("purchaseOrderId", "poNumber status")
      .sort({ createdAt: -1 })
      .limit(25)
      .lean()
  ]);

  const totalPurchaseAmount = purchaseOrders
    .filter((po) => po.status !== "cancelled")
    .reduce((sum, po) => sum + (po.totalAmount || 0), 0);

  return {
    supplier,
    summary: {
      totalOrders: purchaseOrders.length,
      totalReceipts: goodsReceipts.length,
      totalPurchaseAmount
    },
    purchaseOrders,
    goodsReceipts
  };
};

export const updateSupplier = async (id, payload) => {
  assertDbConnected();

  const supplier = await Supplier.findById(id);
  if (!supplier) {
    throw new ApiError(404, "Supplier not found.");
  }

  if (payload.email || payload.phone) {
    const orConditions = [];
    if (payload.email && payload.email !== supplier.email) {
      orConditions.push({ email: payload.email });
    }
    if (payload.phone && payload.phone !== supplier.phone) {
      orConditions.push({ phone: payload.phone });
    }
    if (orConditions.length > 0) {
      const duplicate = await Supplier.findOne({
        _id: { $ne: id },
        $or: orConditions
      }).lean();
      if (duplicate) {
        const conflict = duplicate.email === payload.email ? "email" : "phone";
        throw new ApiError(409, `Another supplier already uses this ${conflict}.`);
      }
    }
  }

  Object.assign(supplier, payload);
  await supplier.save();
  emitDashboardEvent(DASHBOARD_EVENTS.SUPPLIERS_CHANGED, supplier._id);
  return supplier;
};

export const setSupplierStatus = async (id, isActive) => {
  assertDbConnected();

  const supplier = await Supplier.findByIdAndUpdate(
    id,
    { isActive },
    { new: true, runValidators: true }
  );

  if (!supplier) {
    throw new ApiError(404, "Supplier not found.");
  }

  emitDashboardEvent(DASHBOARD_EVENTS.SUPPLIERS_CHANGED, supplier._id);
  return supplier;
};
