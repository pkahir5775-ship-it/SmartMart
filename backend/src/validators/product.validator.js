import { z } from "zod";
import { GST_RATES, PRODUCT_UNITS } from "../models/Product.js";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;
const localProductImagePattern = /^\/product-images\/[A-Za-z0-9_-]+\.svg$/;

const imageUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) =>
      val === "" ||
      /^https?:\/\/.+/i.test(val) ||
      localProductImagePattern.test(val),
    "Product image URL must be an HTTP(S) URL or a local product image path"
  );

const optionalUrl = imageUrlSchema.optional().default("");
const updateImageUrl = imageUrlSchema.optional();
const cloudinaryPublicId = z
  .string()
  .trim()
  .max(255, "Cloudinary public ID must not exceed 255 characters")
  .refine(
    (value) => value === "" || /^SmartMart\/products\/[A-Za-z0-9_-]+$/.test(value),
    "Cloudinary public ID is invalid"
  );
const requiredCloudinaryPublicId = cloudinaryPublicId.refine(
  (value) => value !== "",
  "Cloudinary public ID is required"
);

const optionalBarcode = z
  .string()
  .trim()
  .refine(
    (val) => val === "" || /^[A-Za-z0-9-_]{4,64}$/.test(val),
    "Barcode must be 4–64 letters, numbers, hyphens, or underscores"
  )
  .optional()
  .default("");

const skuSchema = z
  .string({ required_error: "SKU is required" })
  .trim()
  .min(2, "SKU must be at least 2 characters")
  .max(40, "SKU must not exceed 40 characters")
  .regex(/^[A-Za-z0-9-_]+$/, "SKU can only contain letters, numbers, hyphens, and underscores")
  .transform((val) => val.toUpperCase());

export const createProductSchema = z.object({
  name: z
    .string({ required_error: "Product name is required" })
    .trim()
    .min(2, "Product name must be at least 2 characters")
    .max(120, "Product name must not exceed 120 characters"),
  description: z
    .string()
    .trim()
    .max(1000, "Description must not exceed 1000 characters")
    .optional()
    .default(""),
  sku: skuSchema,
  barcode: optionalBarcode,
  categoryId: z
    .string({ required_error: "Category is required" })
    .trim()
    .regex(objectIdPattern, "Invalid category ID"),
  brand: z.string().trim().max(80, "Brand must not exceed 80 characters").optional().default(""),
  costPrice: z.coerce
    .number({ invalid_type_error: "Cost price must be a number" })
    .min(0, "Cost price cannot be negative"),
  sellingPrice: z.coerce
    .number({ invalid_type_error: "Selling price must be a number" })
    .min(0, "Selling price cannot be negative"),
  gstRate: z.coerce
    .number()
    .refine((val) => GST_RATES.includes(val), "GST rate must be 0, 5, 12, 18, or 28")
    .default(0),
  unit: z.enum(PRODUCT_UNITS).default("pcs"),
  imageUrl: optionalUrl,
  cloudinaryPublicId: cloudinaryPublicId.optional().default(""),
  minStockLevel: z.coerce
    .number({ invalid_type_error: "Minimum stock threshold must be a number" })
    .int("Minimum stock threshold must be a whole number")
    .min(0, "Minimum stock threshold cannot be negative")
    .default(10),
  isActive: z.boolean().optional().default(true)
}).refine(
  (data) => !data.cloudinaryPublicId || Boolean(data.imageUrl),
  { path: ["cloudinaryPublicId"], message: "Cloudinary image URL is required." }
);

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(1000).optional(),
    sku: skuSchema.optional(),
    barcode: z
      .string()
      .trim()
      .refine(
        (val) => val === "" || /^[A-Za-z0-9-_]{4,64}$/.test(val),
        "Barcode must be 4–64 letters, numbers, hyphens, or underscores"
      )
      .optional(),
    categoryId: z.string().trim().regex(objectIdPattern, "Invalid category ID").optional(),
    brand: z.string().trim().max(80).optional(),
    costPrice: z.coerce.number().min(0).optional(),
    sellingPrice: z.coerce.number().min(0).optional(),
    gstRate: z.coerce
      .number()
      .refine((val) => GST_RATES.includes(val), "GST rate must be 0, 5, 12, 18, or 28")
      .optional(),
    unit: z.enum(PRODUCT_UNITS).optional(),
    imageUrl: updateImageUrl,
    cloudinaryPublicId: cloudinaryPublicId.optional(),
    minStockLevel: z.coerce.number().int().min(0).optional(),
    isActive: z.boolean().optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update"
  })
  .refine(
    (data) => !data.cloudinaryPublicId || Boolean(data.imageUrl),
    { path: ["cloudinaryPublicId"], message: "Cloudinary image URL is required." }
  );

export const deleteUploadedProductImageSchema = z.object({
  publicId: requiredCloudinaryPublicId
});

export const productStatusSchema = z.object({
  isActive: z.boolean({ required_error: "isActive boolean is required" })
});

export const productQuerySchema = z.object({
  search: z.string().trim().optional().default(""),
  view: z.enum(["full", "pos"]).optional().default("full"),
  categoryId: z.string().trim().optional().default(""),
  isActive: z.enum(["true", "false", "all"]).optional().default("all"),
  includeAvailableStock: z.enum(["true", "false"]).optional().default("false"),
  minPrice: z.union([z.coerce.number().min(0), z.literal("")]).optional().default(""),
  maxPrice: z.union([z.coerce.number().min(0), z.literal("")]).optional().default(""),
  sortBy: z
    .enum(["createdAt", "name", "sellingPrice", "costPrice", "sku"])
    .optional()
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(15)
});
