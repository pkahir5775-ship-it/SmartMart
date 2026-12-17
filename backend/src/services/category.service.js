import mongoose from "mongoose";
import { Category } from "../models/Category.js";
import { Product } from "../models/Product.js";
import { ApiError } from "../utils/ApiError.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const createCategory = async (payload) => {
  assertDbConnected();

  const existing = await Category.findOne({ name: payload.name }).collation({
    locale: "en",
    strength: 2
  });
  if (existing) {
    throw new ApiError(409, `Category '${payload.name}' already exists.`);
  }

  const category = await Category.create(payload);
  emitDashboardEvent(DASHBOARD_EVENTS.CATEGORIES_CHANGED, category._id);
  return category;
};

export const getCategories = async ({ search = "", isActive = "all", page = 1, limit = 20 }) => {
  assertDbConnected();

  const filter = {};
  if (isActive === "true") filter.isActive = true;
  if (isActive === "false") filter.isActive = false;

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: regex }, { description: regex }];
  }

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Category.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Category.countDocuments(filter)
  ]);

  const categoryIds = items.map((c) => c._id);
  const productCounts = await Product.aggregate([
    { $match: { categoryId: { $in: categoryIds } } },
    { $group: { _id: "$categoryId", count: { $sum: 1 } } }
  ]);
  const countMap = new Map(productCounts.map((row) => [row._id.toString(), row.count]));

  const categories = items.map((cat) => ({
    ...cat,
    productCount: countMap.get(cat._id.toString()) || 0
  }));

  return {
    categories,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const getCategoryById = async (id) => {
  assertDbConnected();

  const category = await Category.findById(id).lean();
  if (!category) {
    throw new ApiError(404, "Category not found.");
  }

  const productCount = await Product.countDocuments({ categoryId: id });
  return { ...category, productCount };
};

export const updateCategory = async (id, payload) => {
  assertDbConnected();

  const category = await Category.findById(id);
  if (!category) {
    throw new ApiError(404, "Category not found.");
  }

  if (payload.name && payload.name.toLowerCase() !== category.name.toLowerCase()) {
    const duplicate = await Category.findOne({
      _id: { $ne: id },
      name: payload.name
    }).collation({ locale: "en", strength: 2 });

    if (duplicate) {
      throw new ApiError(409, `Category '${payload.name}' already exists.`);
    }
  }

  Object.assign(category, payload);
  await category.save();
  emitDashboardEvent(DASHBOARD_EVENTS.CATEGORIES_CHANGED, category._id);
  return category;
};

export const setCategoryStatus = async (id, isActive) => {
  assertDbConnected();

  const category = await Category.findByIdAndUpdate(
    id,
    { isActive },
    { new: true, runValidators: true }
  );

  if (!category) {
    throw new ApiError(404, "Category not found.");
  }

  emitDashboardEvent(DASHBOARD_EVENTS.CATEGORIES_CHANGED, category._id);
  return category;
};

export const deleteCategory = async (id) => {
  assertDbConnected();

  const category = await Category.findById(id);
  if (!category) {
    throw new ApiError(404, "Category not found.");
  }

  const linkedProducts = await Product.countDocuments({ categoryId: id });
  if (linkedProducts > 0) {
    throw new ApiError(
      409,
      `Cannot delete category with ${linkedProducts} linked product(s). Deactivate it instead.`
    );
  }

  await category.deleteOne();
  emitDashboardEvent(DASHBOARD_EVENTS.CATEGORIES_CHANGED, category._id);
  return { deleted: true, id };
};
