import { z } from "zod";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

export const saleItemSchema = z
  .object({
    productId: z
      .string()
      .trim()
      .toLowerCase()
      .regex(objectIdPattern, "Invalid product ID"),
    quantity: z.number().int().min(1).max(1000000)
  })
  .strict();

export const discountSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("percentage"),
      value: z.number().positive().max(100)
    })
    .strict(),
  z
    .object({
      type: z.literal("fixed"),
      value: z.number().positive()
    })
    .strict()
]);

export const validateUniqueItemProductIds = ({ items }, context) => {
  const seenProductIds = new Set();
  items.forEach((item, index) => {
    if (seenProductIds.has(item.productId)) {
      context.addIssue({
        code: "custom",
        path: ["items", index, "productId"],
        message: "Duplicate product lines are not allowed"
      });
    }
    seenProductIds.add(item.productId);
  });
};

export const checkoutRequestSchema = z
  .object({
    items: z.array(saleItemSchema).min(1).max(100),
    discount: discountSchema.optional(),
    couponCode: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .regex(/^[A-Za-z0-9_-]+$/)
      .transform((value) => value.toUpperCase())
      .optional(),
    customerId: z
      .string()
      .trim()
      .toLowerCase()
      .regex(objectIdPattern, "Invalid customer ID")
      .optional(),
    customerName: z.string().trim().max(120).optional(),
    customerMobile: z
      .string()
      .trim()
      .refine(
        (value) => value === "" || /^[0-9]{10}$/.test(value),
        "Customer mobile must be 10 digits"
      )
      .optional(),
    paymentMethod: z.enum(["cash"]).optional(),
    redeemPoints: z.number().int().min(0).max(1_000_000_000).optional().default(0),
    notes: z.string().trim().max(500).optional()
  })
  .strict()
  .superRefine(validateUniqueItemProductIds);
