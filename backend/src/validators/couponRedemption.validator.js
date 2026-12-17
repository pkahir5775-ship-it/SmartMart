import { z } from "zod";

const dateOnlySchema = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine((value) => {
    if (!value) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Date must be a valid YYYY-MM-DD value");

const dateRangeSchema = z
  .object({
    dateFrom: dateOnlySchema,
    dateTo: dateOnlySchema
  })
  .superRefine(({ dateFrom, dateTo }, context) => {
    if (dateFrom && dateTo && dateFrom > dateTo) {
      context.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "End date must be on or after start date"
      });
    }
  });

export const couponRedemptionQuerySchema = dateRangeSchema.extend({
  couponCode: z.string().trim().max(32).optional().default(""),
  saleNumber: z.string().trim().max(80).optional().default(""),
  cashier: z.string().trim().max(80).optional().default(""),
  customer: z.string().trim().max(120).optional().default(""),
  page: z.coerce.number().int().min(1).max(1_000_000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});

export const couponRedemptionAnalyticsQuerySchema = dateRangeSchema;

export const couponRedemptionIdParamsSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid coupon redemption ID")
});
