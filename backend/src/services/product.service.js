import mongoose from "mongoose";
import { Category } from "../models/Category.js";
import { Product } from "../models/Product.js";
import { ApiError } from "../utils/ApiError.js";
import { normalizeBarcode } from "./barcode.service.js";
import {
  destroyProductImage,
  isProductCloudinaryPublicId,
  validateCloudinaryImageReference
} from "./cloudinary.service.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";
import { getSellableStockByProductIds } from "./inventory.service.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const POS_PRODUCT_SEARCH_FIELDS =
  "name sku barcode categoryId brand sellingPrice gstRate unit imageUrl totalStock isActive";

export const buildProductSearchFilter = ({
  search = "",
  categoryId = "",
  isActive = "all",
  minPrice = "",
  maxPrice = ""
} = {}) => {
  const filter = {};

  if (isActive === "true") filter.isActive = true;
  if (isActive === "false") filter.isActive = false;

  if (categoryId) {
    if (!mongoose.isValidObjectId(categoryId)) {
      throw new ApiError(400, "Invalid category filter.");
    }
    filter.categoryId = categoryId;
  }

  if (minPrice !== "" || maxPrice !== "") {
    filter.sellingPrice = {};
    if (minPrice !== "") filter.sellingPrice.$gte = Number(minPrice);
    if (maxPrice !== "") filter.sellingPrice.$lte = Number(maxPrice);
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { name: regex },
      { sku: regex },
      { barcode: regex },
      { brand: regex }
    ];
  }

  return filter;
};

const assertCategoryExists = async (categoryId) => {
  const category = await Category.findById(categoryId).lean();
  if (!category) {
    throw new ApiError(400, "Selected category does not exist.");
  }
  return category;
};

const validateProductImage = ({ imageUrl, cloudinaryPublicId }) => {
  if (!cloudinaryPublicId) return;
  validateCloudinaryImageReference(imageUrl, cloudinaryPublicId);
};

const cleanupPreviousImage = async (publicId) => {
  if (!publicId) return "";
  try {
    await destroyProductImage(publicId);
    return "";
  } catch (error) {
    console.error("Previous product image cleanup failed:", error.message);
    return "Product was saved, but its previous Cloudinary image could not be removed.";
  }
};

export const createProduct = async (payload) => {
  assertDbConnected();

  validateProductImage(payload);
  await assertCategoryExists(payload.categoryId);

  const normalizedSku = payload.sku.trim().toUpperCase();
  const existingSku = await Product.exists({ sku: normalizedSku });
  if (existingSku) {
    throw new ApiError(409, `SKU '${normalizedSku}' is already in use.`);
  }

  const normalizedBarcode = normalizeBarcode(payload.barcode);
  if (normalizedBarcode) {
    const existingBarcode = await Product.exists({ barcode: normalizedBarcode });
    if (existingBarcode) {
      throw new ApiError(409, `Barcode '${normalizedBarcode}' is already assigned to another product.`);
    }
  }

  const docData = {
    ...payload,
    sku: normalizedSku
  };

  if (normalizedBarcode) {
    docData.barcode = normalizedBarcode;
  } else {
    delete docData.barcode;
  }

  const created = await Product.create(docData);
  emitDashboardEvent(DASHBOARD_EVENTS.PRODUCTS_CHANGED, created._id);
  const product = await Product.findById(created._id)
    .populate("categoryId", "name slug isActive");
  return { product };
};

export const getProducts = async ({
  search = "",
  view = "full",
  categoryId = "",
  isActive = "all",
  includeAvailableStock = "false",
  minPrice = "",
  maxPrice = "",
  sortBy = "createdAt",
  sortOrder = "desc",
  page = 1,
  limit = 15
}) => {
  assertDbConnected();

  const filter = buildProductSearchFilter({
    search,
    categoryId,
    isActive,
    minPrice,
    maxPrice
  });

  const sortDirection = sortOrder === "asc" ? 1 : -1;
  const sort = { [sortBy]: sortDirection };
  const skip = (page - 1) * limit;

  const productQuery = Product.find(filter);
  if (view === "pos") {
    productQuery.select(POS_PRODUCT_SEARCH_FIELDS);
  }

  const [products, total] = await Promise.all([
    productQuery
      .populate("categoryId", "name slug isActive")
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter)
  ]);
  const sellableStock =
    includeAvailableStock === "true"
      ? await getSellableStockByProductIds(products.map((product) => product._id))
      : new Map();

  return {
    products: products.map((product) => ({
      ...product,
      ...(includeAvailableStock === "true"
        ? { availableStock: sellableStock.get(product._id.toString()) || 0 }
        : {})
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const getProductById = async (id) => {
  assertDbConnected();

  const product = await Product.findById(id)
    .populate("categoryId", "name slug isActive")
    .lean();

  if (!product) {
    throw new ApiError(404, "Product not found.");
  }

  return product;
};

export const getProductBySku = async (rawSku) => {
  assertDbConnected();

  const sku = rawSku.trim().toUpperCase();
  const product = await Product.findOne({ sku })
    .populate("categoryId", "name slug isActive")
    .lean();

  if (!product) {
    throw new ApiError(404, `No product found for SKU '${sku}'.`);
  }

  return product;
};

export const updateProduct = async (id, payload) => {
  assertDbConnected();

  const product = await Product.findById(id);
  if (!product) {
    throw new ApiError(404, "Product not found.");
  }

  validateProductImage(payload);
  if (payload.categoryId) {
    await assertCategoryExists(payload.categoryId);
  }

  if (payload.sku && payload.sku !== product.sku) {
    const duplicateSku = await Product.exists({
      _id: { $ne: id },
      sku: payload.sku
    });
    if (duplicateSku) {
      throw new ApiError(409, `SKU '${payload.sku}' is already in use.`);
    }
  }

  const updateFields = { ...payload };
  if (
    "imageUrl" in payload &&
    !("cloudinaryPublicId" in payload) &&
    payload.imageUrl !== product.imageUrl
  ) {
    updateFields.cloudinaryPublicId = "";
  }
  if (
    "cloudinaryPublicId" in payload &&
    !payload.cloudinaryPublicId &&
    !("imageUrl" in payload)
  ) {
    updateFields.imageUrl = "";
  }
  let shouldUnsetBarcode = false;

  if ("barcode" in payload) {
    const normalizedBarcode = normalizeBarcode(payload.barcode);
    if (normalizedBarcode) {
      const duplicateBarcode = await Product.exists({
        _id: { $ne: id },
        barcode: normalizedBarcode
      });
      if (duplicateBarcode) {
        throw new ApiError(
          409,
          `Barcode '${normalizedBarcode}' is already assigned to another product.`
        );
      }
      updateFields.barcode = normalizedBarcode;
    } else {
      delete updateFields.barcode;
      shouldUnsetBarcode = true;
    }
  }

  const updateOp = shouldUnsetBarcode
    ? { $set: updateFields, $unset: { barcode: "" } }
    : { $set: updateFields };

  const updatedProduct = await Product.findByIdAndUpdate(id, updateOp, {
    new: true,
    runValidators: true
  }).populate("categoryId", "name slug isActive");
  if (!updatedProduct) {
    throw new ApiError(404, "Product not found.");
  }
  emitDashboardEvent(DASHBOARD_EVENTS.PRODUCTS_CHANGED, updatedProduct._id);

  const imageCleanupWarning =
    product.cloudinaryPublicId &&
    product.cloudinaryPublicId !== updatedProduct.cloudinaryPublicId
      ? await cleanupPreviousImage(product.cloudinaryPublicId)
      : "";

  return {
    product: updatedProduct,
    ...(imageCleanupWarning ? { warning: imageCleanupWarning } : {})
  };
};

export const setProductStatus = async (id, isActive) => {
  assertDbConnected();

  const product = await Product.findByIdAndUpdate(
    id,
    { isActive },
    { new: true, runValidators: true }
  ).populate("categoryId", "name slug isActive");

  if (!product) {
    throw new ApiError(404, "Product not found.");
  }

  emitDashboardEvent(DASHBOARD_EVENTS.PRODUCTS_CHANGED, product._id);
  return product;
};

export const deleteProduct = async (id) => {
  assertDbConnected();

  const product = await Product.findById(id);
  if (!product) {
    throw new ApiError(404, "Product not found.");
  }

  await product.deleteOne();
  emitDashboardEvent(DASHBOARD_EVENTS.PRODUCTS_CHANGED, product._id);
  const imageCleanupWarning = await cleanupPreviousImage(product.cloudinaryPublicId);
  return {
    deleted: true,
    id,
    ...(imageCleanupWarning ? { warning: imageCleanupWarning } : {})
  };
};

export const deleteUnattachedProductImage = async (publicId) => {
  assertDbConnected();
  if (!isProductCloudinaryPublicId(publicId)) {
    throw new ApiError(400, "Cloudinary product image ID is invalid.");
  }

  const isAttached = await Product.exists({ cloudinaryPublicId: publicId });
  if (isAttached) {
    throw new ApiError(409, "This image is attached to a product and cannot be discarded.");
  }

  await destroyProductImage(publicId);
  return { deleted: true };
};
