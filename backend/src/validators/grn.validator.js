import { z } from "zod";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const optionalDate = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine(
    (val) => val === "" || !Number.isNaN(Date.parse(val)),
    "Invalid expiry date"
  );

const grnLineItemSchema = z
  .object({
    productId: z
      .string({ required_error: "Product is required" })
      .trim()
      .regex(objectIdPattern, "Invalid product ID"),
    receivedQuantity: z.coerce
      .number({ invalid_type_error: "Received quantity must be a number" })
      .int("Received quantity must be a whole number")
      .min(1, "Received quantity must be at least 1"),
    acceptedQuantity: z.coerce
      .number({ invalid_type_error: "Accepted quantity must be a number" })
      .int("Accepted quantity must be a whole number")
      .min(0, "Accepted quantity cannot be negative"),
    damagedQuantity: z.coerce
      .number({ invalid_type_error: "Damaged quantity must be a number" })
      .int("Damaged quantity must be a whole number")
      .min(0, "Damaged quantity cannot be negative")
      .default(0),
    batchNo: z.string().trim().max(40).optional().default(""),
    expiryDate: optionalDate
  })
  .refine(
    (item) => item.acceptedQuantity + item.damagedQuantity === item.receivedQuantity,
    {
      message: "Accepted + Damaged quantity must equal Received quantity",
      path: ["acceptedQuantity"]
    }
  );

export const createGrnSchema = z.object({
  purchaseOrderId: z
    .string({ required_error: "Purchase Order is required" })
    .trim()
    .regex(objectIdPattern, "Invalid Purchase Order ID"),
  items: z.array(grnLineItemSchema).min(1, "Receive at least one item"),
  notes: z.string().trim().max(500).optional().default(""),
  receiptDate: optionalDate
});

export const grnQuerySchema = z.object({
  search: z.string().trim().optional().default(""),
  supplierId: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((val) => val === "" || objectIdPattern.test(val), "Invalid supplier filter"),
  purchaseOrderId: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((val) => val === "" || objectIdPattern.test(val), "Invalid purchase order filter"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(15)
});
