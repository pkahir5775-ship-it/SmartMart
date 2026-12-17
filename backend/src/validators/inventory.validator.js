import { z } from "zod";
import {
  ADJUSTMENT_MODES,
  ADJUSTMENT_REASONS,
  ALL_MOVEMENT_TYPES
} from "../constants/stockTypes.js";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const optionalDateString = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine(
    (val) => val === "" || !Number.isNaN(Date.parse(val)),
    "Invalid date format"
  );

export const inventoryQuerySchema = z.object({
  search: z.string().trim().optional().default(""),
  categoryId: z.string().trim().optional().default(""),
  stockStatus: z
    .enum(["all", "in_stock", "low_stock", "out_of_stock"])
    .optional()
    .default("all"),
  sortBy: z
    .enum(["name", "totalStock", "minStockLevel", "updatedAt"])
    .optional()
    .default("name"),
  sortOrder: z.enum(["asc", "desc"]).optional().default("asc"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(15)
});

export const stockValuationQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(""),
  categoryId: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((value) => value === "" || objectIdPattern.test(value), "Invalid category ID"),
  productId: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((value) => value === "" || objectIdPattern.test(value), "Invalid product ID"),
  stockStatus: z
    .enum(["all", "in_stock", "low_stock", "out_of_stock"])
    .optional()
    .default("all"),
  batchStatus: z
    .enum(["all", "active", "near_expiry", "expired", "depleted"])
    .optional()
    .default("all"),
  productPage: z.coerce.number().int().min(1).optional().default(1),
  batchPage: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  exportAll: z
    .enum(["true", "false"])
    .optional()
    .default("false")
    .transform((value) => value === "true")
});

export const movementQuerySchema = z.object({
  search: z.string().trim().optional().default(""),
  productId: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine(
      (val) => val === "" || objectIdPattern.test(val),
      "Invalid product ID"
    ),
  movementType: z
    .union([z.enum(ALL_MOVEMENT_TYPES), z.literal("all"), z.literal("")])
    .optional()
    .default("all"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(15)
});

export const lowStockQuerySchema = z.object({
  includeOutOfStock: z.enum(["true", "false"]).optional().default("true"),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});

export const expiringQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  nearExpiry: z
    .enum(["true", "false"])
    .optional()
    .default("false")
    .transform((value) => value === "true"),
  batchId: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine(
      (val) => val === "" || objectIdPattern.test(val),
      "Invalid batch ID"
    )
});

export const stockAdjustmentSchema = z
  .object({
    productId: z
      .string({ required_error: "Product is required" })
      .trim()
      .regex(objectIdPattern, "Invalid product ID"),
    mode: z.enum([
      ADJUSTMENT_MODES.ADD,
      ADJUSTMENT_MODES.SUBTRACT,
      ADJUSTMENT_MODES.SET
    ]),
    quantity: z.coerce
      .number({ invalid_type_error: "Quantity must be a number" })
      .int("Quantity must be a whole number")
      .min(0, "Quantity cannot be negative"),
    reason: z.enum(ADJUSTMENT_REASONS, {
      errorMap: () => ({ message: "Please select a valid adjustment reason" })
    }),
    notes: z
      .string()
      .trim()
      .max(400, "Notes must not exceed 400 characters")
      .optional()
      .default(""),
    batchNo: z
      .string()
      .trim()
      .max(40, "Batch number must not exceed 40 characters")
      .optional()
      .default(""),
    purchasePrice: z
      .union([z.coerce.number().min(0), z.literal("")])
      .optional()
      .default(""),
    manufacturingDate: optionalDateString,
    expiryDate: optionalDateString
  })
  .refine(
    (data) => data.mode === ADJUSTMENT_MODES.SET || data.quantity >= 1,
    {
      message: "Adjustment quantity must be at least 1 for add or subtract",
      path: ["quantity"]
    }
  )
  .refine(
    (data) => {
      if (!data.manufacturingDate || !data.expiryDate) return true;
      return new Date(data.expiryDate) > new Date(data.manufacturingDate);
    },
    {
      message: "Expiry date must be after manufacturing date",
      path: ["expiryDate"]
    }
  );
