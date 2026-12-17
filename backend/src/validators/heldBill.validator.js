import { z } from "zod";
import {
  discountSchema,
  saleItemSchema,
  validateUniqueItemProductIds
} from "./sale.validator.js";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

export const createHeldBillSchema = z
  .object({
    items: z.array(saleItemSchema).min(1).max(100),
    discount: discountSchema.optional(),
    note: z.string().trim().max(120).optional().default("")
  })
  .strict()
  .superRefine(validateUniqueItemProductIds);

export const heldBillIdParamsSchema = z.object({
  heldBillId: z.string().trim().regex(objectIdPattern, "Invalid held bill ID")
});
