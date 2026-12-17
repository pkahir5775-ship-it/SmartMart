import { z } from "zod";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;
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

export const salesQuerySchema = z
  .object({
    search: z.string().trim().max(80).optional().default(""),
    dateFrom: dateOnlySchema,
    dateTo: dateOnlySchema,
    page: z.coerce.number().int().min(1).max(1_000_000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20)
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

export const saleIdParamsSchema = z.object({
  saleId: z.string().trim().regex(objectIdPattern, "Invalid sale ID")
});
