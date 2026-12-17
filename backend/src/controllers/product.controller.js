import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as productService from "../services/product.service.js";
import * as barcodeService from "../services/barcode.service.js";
import { uploadProductImage as uploadProductImageToCloudinary } from "../services/cloudinary.service.js";
import { buildAuditChanges, recordAuditLog } from "../services/auditLog.service.js";

export const createProduct = asyncHandler(async (req, res) => {
  const result = await productService.createProduct(req.body);
  await recordAuditLog({
    actor: req.user,
    action: "create",
    module: "products",
    recordId: result.product._id,
    recordReference: result.product.sku,
    summary: "Product created",
    changes: buildAuditChanges("products", {}, result.product)
  });
  res
    .status(201)
    .json(new ApiResponse(201, result, "Product created successfully"));
});

export const getProducts = asyncHandler(async (req, res) => {
  const result = await productService.getProducts(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, result, "Products retrieved successfully"));
});

export const getProductById = asyncHandler(async (req, res) => {
  const product = await productService.getProductById(req.params.id);
  res
    .status(200)
    .json(new ApiResponse(200, { product }, "Product retrieved successfully"));
});

export const getProductByBarcode = asyncHandler(async (req, res) => {
  const activeOnly = req.query.includeInactive !== "true";
  const product = await barcodeService.findProductByBarcode(req.params.code, {
    activeOnly
  });
  res
    .status(200)
    .json(new ApiResponse(200, { product }, "Product retrieved by barcode"));
});

export const getProductBySku = asyncHandler(async (req, res) => {
  const product = await productService.getProductBySku(req.params.sku);
  res
    .status(200)
    .json(new ApiResponse(200, { product }, "Product retrieved by SKU"));
});

export const updateProduct = asyncHandler(async (req, res) => {
  const before = await productService.getProductById(req.params.id);
  const result = await productService.updateProduct(req.params.id, req.body);
  await recordAuditLog({
    actor: req.user,
    action: "update",
    module: "products",
    recordId: result.product._id,
    recordReference: result.product.sku,
    summary: "Product details updated",
    changes: buildAuditChanges("products", before, result.product)
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Product updated successfully"));
});

export const toggleProductStatus = asyncHandler(async (req, res) => {
  const before = await productService.getProductById(req.params.id);
  const product = await productService.setProductStatus(
    req.params.id,
    req.body.isActive
  );
  await recordAuditLog({
    actor: req.user,
    action: product.isActive ? "activate" : "deactivate",
    module: "products",
    recordId: product._id,
    recordReference: product.sku,
    summary: `Product ${product.isActive ? "activated" : "deactivated"}`,
    changes: buildAuditChanges("products", before, product)
  });
  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { product },
        `Product ${product.isActive ? "activated" : "deactivated"} successfully`
      )
    );
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const before = await productService.getProductById(req.params.id);
  const result = await productService.deleteProduct(req.params.id);
  await recordAuditLog({
    actor: req.user,
    action: "delete",
    module: "products",
    recordId: result.id,
    recordReference: before.sku,
    summary: "Product deleted",
    changes: buildAuditChanges("products", before, {})
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Product deleted successfully"));
});

export const uploadProductImage = asyncHandler(async (req, res) => {
  const image = await uploadProductImageToCloudinary(req.file.buffer);
  res
    .status(201)
    .json(new ApiResponse(201, { image }, "Product image uploaded successfully"));
});

export const discardUploadedProductImage = asyncHandler(async (req, res) => {
  const result = await productService.deleteUnattachedProductImage(req.body.publicId);
  res
    .status(200)
    .json(new ApiResponse(200, result, "Unattached product image removed"));
});
