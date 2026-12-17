import { z } from "zod";
import { PO_STATUS } from "../constants/orderStatus.js";
import { GST_RATES } from "../models/Product.js";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const poItemSchema = z.object({
  productId: z
    .string({ required_error: "Product is required" })
    .trim()
    .regex(objectIdPattern, "Invalid product ID"),
  quantityOrdered: z.coerce
    .number({ invalid_type_error: "Quantity must be a number" })
    .int("Quantity must be a whole number")
    .min(1, "Ordered quantity must be at least 1"),
  unitCost: z.coerce
    .number({ invalid_type_error: "Unit cost must be a number" })
    .min(0, "Unit cost cannot be negative"),
  taxRate: z.coerce
    .number()
    .refine((val) => GST_RATES.includes(val), "Tax rate must be 0, 5, 12, 18, or 28")
    .default(0)
});

const optionalDate = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine(
    (val) => val === "" || !Number.isNaN(Date.parse(val)),
    "Invalid date format"
  );

export const createPurchaseOrderSchema = z.object({
  supplierId: z
    .string({ required_error: "Supplier is required" })
    .trim()
    .regex(objectIdPattern, "Invalid supplier ID"),
  items: z
    .array(poItemSchema)
    .min(1, "Add at least one product to the purchase order"),
  status: z
    .enum([PO_STATUS.DRAFT, PO_STATUS.PENDING, PO_STATUS.APPROVED])
    .optional()
    .default(PO_STATUS.DRAFT),
  expectedDeliveryDate: optionalDate,
  notes: z.string().trim().max(500).optional().default("")
});

export const updatePurchaseOrderSchema = z
  .object({
    supplierId: z.string().trim().regex(objectIdPattern, "Invalid supplier ID").optional(),
    items: z.array(poItemSchema).min(1).optional(),
    status: z.enum([PO_STATUS.DRAFT, PO_STATUS.PENDING]).optional(),
    expectedDeliveryDate: optionalDate,
    notes: z.string().trim().max(500).optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update"
  });

export const purchaseOrderQuerySchema = z.object({
  search: z.string().trim().optional().default(""),
  supplierId: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((val) => val === "" || objectIdPattern.test(val), "Invalid supplier filter"),
  status: z
    .union([z.enum(Object.values(PO_STATUS)), z.literal("all"), z.literal("")])
    .optional()
    .default("all"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(15)
});
