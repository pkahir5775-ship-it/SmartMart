import { z } from "zod";
import { discountSchema, saleItemSchema } from "./sale.validator.js";

const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Date must be valid");

const couponCodeSchema = z
  .string()
  .trim()
  .min(3)
  .max(32)
  .regex(/^[A-Za-z0-9_-]+$/, "Coupon code may contain letters, numbers, hyphens, and underscores")
  .transform((value) => value.toUpperCase());

const couponFields = {
  code: couponCodeSchema,
  description: z.string().trim().max(300).optional().default(""),
  discountType: z.enum(["percentage", "fixed"]),
  discountValue: z.number().min(0.01),
  minPurchaseAmount: z.number().nonnegative().nullable().optional().default(null),
  maxDiscount: z.number().min(0.01).nullable().optional().default(null),
  startDate: dateOnlySchema,
  expiryDate: dateOnlySchema,
  usageLimit: z.number().int().positive().nullable().optional().default(null),
  isActive: z.boolean().optional().default(true)
};

const validateCouponFields = (coupon, context) => {
  if (
    coupon.discountType === "percentage" &&
    coupon.discountValue > 100
  ) {
    context.addIssue({
      code: "custom",
      path: ["discountValue"],
      message: "Percentage discount cannot exceed 100"
    });
  }
  if (coupon.expiryDate < coupon.startDate) {
    context.addIssue({
      code: "custom",
      path: ["expiryDate"],
      message: "Expiry date must be on or after the start date"
    });
  }
};

export const createCouponSchema = z
  .object(couponFields)
  .strict()
  .superRefine(validateCouponFields);

export const updateCouponSchema = z
  .object({
    code: couponFields.code.optional(),
    description: couponFields.description.optional(),
    discountType: couponFields.discountType.optional(),
    discountValue: couponFields.discountValue.optional(),
    minPurchaseAmount: couponFields.minPurchaseAmount.optional(),
    maxDiscount: couponFields.maxDiscount.optional(),
    startDate: dateOnlySchema.optional(),
    expiryDate: dateOnlySchema.optional(),
    usageLimit: couponFields.usageLimit.optional(),
    isActive: z.boolean().optional()
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided for update"
  });

export const couponStatusSchema = z.object({
  isActive: z.boolean()
});

export const couponQuerySchema = z.object({
  search: z.string().trim().max(80).optional().default(""),
  status: z.enum(["all", "active", "inactive"]).optional().default("all"),
  type: z.enum(["all", "percentage", "fixed"]).optional().default("all"),
  page: z.coerce.number().int().min(1).max(1_000_000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});

export const couponIdParamsSchema = z.object({
  couponId: z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid coupon ID")
});

const couponCartSchema = z
  .object({
    code: couponCodeSchema,
    items: z.array(saleItemSchema).min(1).max(100),
    discount: discountSchema.optional()
  })
  .strict()
  .superRefine(({ items }, context) => {
    const seen = new Set();
    items.forEach((item, index) => {
      if (seen.has(item.productId)) {
        context.addIssue({
          code: "custom",
          path: ["items", index, "productId"],
          message: "Duplicate product lines are not allowed"
        });
      }
      seen.add(item.productId);
    });
  });

export const validateCouponSchema = couponCartSchema;

export const availableCouponsSchema = z
  .object({
    items: z.array(saleItemSchema).min(1).max(100),
    discount: discountSchema.optional()
  })
  .strict()
  .superRefine(({ items }, context) => {
    const seen = new Set();
    items.forEach((item, index) => {
      if (seen.has(item.productId)) {
        context.addIssue({
          code: "custom",
          path: ["items", index, "productId"],
          message: "Duplicate product lines are not allowed"
        });
      }
      seen.add(item.productId);
    });
  });
