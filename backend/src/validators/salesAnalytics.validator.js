import { z } from "zod";
import { GST_RATES } from "../models/Product.js";

const dateOnlySchema = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine((value) => {
    if (!value) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, "Date must be a valid YYYY-MM-DD value");

export const salesAnalyticsQuerySchema = z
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

export const salesTrendsQuerySchema = salesAnalyticsQuerySchema.extend({
  granularity: z.enum(["daily", "weekly", "monthly"]).optional().default("daily")
});

export const topProductsQuerySchema = salesAnalyticsQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(10).optional().default(10)
});

export const cashierSalesDetailsQuerySchema = salesAnalyticsQuerySchema.and(
  z.object({
    page: z.coerce.number().int().min(1).max(1_000_000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(15)
  })
);

export const cashierSalesParamsSchema = z.object({
  cashierId: z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid cashier ID")
});

export const gstReportQuerySchema = salesAnalyticsQuerySchema.extend({
  gstRate: z
    .union([z.literal(""), z.coerce.number().refine((value) => GST_RATES.includes(value))])
    .optional()
    .default(""),
  page: z.coerce.number().int().min(1).max(1_000_000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});
