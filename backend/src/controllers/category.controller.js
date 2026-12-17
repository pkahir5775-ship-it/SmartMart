import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as categoryService from "../services/category.service.js";
import { buildAuditChanges, recordAuditLog } from "../services/auditLog.service.js";

export const createCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.createCategory(req.body);
  await recordAuditLog({
    actor: req.user,
    action: "create",
    module: "categories",
    recordId: category._id,
    recordReference: category.name,
    summary: "Product category created",
    changes: buildAuditChanges("categories", {}, category)
  });
  res
    .status(201)
    .json(new ApiResponse(201, { category }, "Category created successfully"));
});

export const getCategories = asyncHandler(async (req, res) => {
  const result = await categoryService.getCategories(req.query);
  res
    .status(200)
    .json(new ApiResponse(200, result, "Categories retrieved successfully"));
});

export const getCategoryById = asyncHandler(async (req, res) => {
  const category = await categoryService.getCategoryById(req.params.id);
  res
    .status(200)
    .json(new ApiResponse(200, { category }, "Category retrieved successfully"));
});

export const updateCategory = asyncHandler(async (req, res) => {
  const before = await categoryService.getCategoryById(req.params.id);
  const category = await categoryService.updateCategory(req.params.id, req.body);
  await recordAuditLog({
    actor: req.user,
    action: "update",
    module: "categories",
    recordId: category._id,
    recordReference: category.name,
    summary: "Product category updated",
    changes: buildAuditChanges("categories", before, category)
  });
  res
    .status(200)
    .json(new ApiResponse(200, { category }, "Category updated successfully"));
});

export const toggleCategoryStatus = asyncHandler(async (req, res) => {
  const before = await categoryService.getCategoryById(req.params.id);
  const category = await categoryService.setCategoryStatus(
    req.params.id,
    req.body.isActive
  );
  await recordAuditLog({
    actor: req.user,
    action: category.isActive ? "activate" : "deactivate",
    module: "categories",
    recordId: category._id,
    recordReference: category.name,
    summary: `Product category ${category.isActive ? "activated" : "deactivated"}`,
    changes: buildAuditChanges("categories", before, category)
  });
  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { category },
        `Category ${category.isActive ? "activated" : "deactivated"} successfully`
      )
    );
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const before = await categoryService.getCategoryById(req.params.id);
  const result = await categoryService.deleteCategory(req.params.id);
  await recordAuditLog({
    actor: req.user,
    action: "delete",
    module: "categories",
    recordId: result.id,
    recordReference: before.name,
    summary: "Product category deleted",
    changes: buildAuditChanges("categories", before, {})
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Category deleted successfully"));
});
