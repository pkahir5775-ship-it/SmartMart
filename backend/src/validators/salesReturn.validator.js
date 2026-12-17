import { z } from "zod";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;
const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Date must be valid");
const optionalDateOnlySchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  dateOnlySchema.optional()
);

export const returnIdParamsSchema = z.object({
  returnId: z.string().trim().regex(objectIdPattern, "Invalid return ID")
});

export const returnableSaleQuerySchema = z
  .object({
    saleId: z.string().trim().regex(objectIdPattern, "Invalid sale ID").optional(),
    saleNumber: z.string().trim().min(1).max(40).optional()
  })
  .strict()
  .refine((query) => Boolean(query.saleId || query.saleNumber), {
    message: "Provide a sale ID or sale number"
  });

export const createSalesReturnSchema = z
  .object({
    saleId: z.string().trim().regex(objectIdPattern, "Invalid sale ID"),
    items: z
      .array(
        z
          .object({
            saleItemIndex: z.number().int().min(0).max(99),
            quantity: z.number().int().min(1).max(1_000_000),
            batchId: z.string().trim().regex(objectIdPattern, "Invalid inventory batch ID").optional()
          })
          .strict()
      )
      .min(1)
      .max(100),
    reason: z.string().trim().max(120).optional().default("")
  })
  .strict()
  .superRefine(({ items }, context) => {
    const seen = new Set();
    items.forEach((item, index) => {
      if (seen.has(item.saleItemIndex)) {
        context.addIssue({
          code: "custom",
          path: ["items", index, "saleItemIndex"],
          message: "A sale item may only appear once per return"
        });
      }
      seen.add(item.saleItemIndex);
    });
  });

export const salesReturnsQuerySchema = z
  .object({
    search: z.string().trim().max(80).optional().default(""),
    stockStatus: z
      .enum(["all", "restocked", "quarantined", "approved", "rejected"])
      .optional()
      .default("all"),
    dateFrom: optionalDateOnlySchema,
    dateTo: optionalDateOnlySchema,
    page: z.coerce.number().int().min(1).max(1_000_000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20)
  })
  .strict()
  .superRefine(({ dateFrom, dateTo }, context) => {
    if (dateFrom && dateTo && dateFrom > dateTo) {
      context.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "End date must be on or after start date"
      });
    }
  });
