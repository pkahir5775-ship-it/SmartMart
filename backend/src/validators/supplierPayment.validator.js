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

const supplierIdSchema = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine(
    (value) => !value || objectIdPattern.test(value),
    "Invalid supplier filter"
  );

const paymentIdSchema = z
  .string()
  .trim()
  .optional()
  .default("")
  .refine(
    (value) => !value || objectIdPattern.test(value),
    "Invalid payment filter"
  );

const dateRangeFields = {
  dateFrom: dateOnlySchema,
  dateTo: dateOnlySchema,
  supplierId: supplierIdSchema
};

const withDateOrderValidation = (schema) =>
  schema.superRefine(({ dateFrom, dateTo }, context) => {
    if (dateFrom && dateTo && dateFrom > dateTo) {
      context.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "End date must be on or after start date"
      });
    }
  });

export const supplierPaymentOverviewQuerySchema = withDateOrderValidation(
  z.object({
    ...dateRangeFields,
    paymentStatus: z
      .enum(["outstanding", "unpaid", "partial", "all"])
      .optional()
      .default("outstanding"),
    page: z.coerce.number().int().min(1).max(1_000_000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(15)
  })
);

export const supplierPaymentHistoryQuerySchema = withDateOrderValidation(
  z.object({
    ...dateRangeFields,
    paymentId: paymentIdSchema,
    page: z.coerce.number().int().min(1).max(1_000_000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(15)
  })
);

const amountSchema = z.coerce
  .number()
  .finite()
  .positive("Payment amount must be greater than zero")
  .max(999999999999.99)
  .refine(
    (value) =>
      Number.isSafeInteger(Math.round(value * 100)) &&
      Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
    "Payment amount must use at most two decimal places"
  );

export const createSupplierPaymentSchema = z.object({
  purchaseOrderId: z
    .string()
    .trim()
    .regex(objectIdPattern, "Invalid purchase order ID"),
  amount: amountSchema,
  paymentDate: dateOnlySchema,
  reference: z.string().trim().max(80).optional().default(""),
  notes: z.string().trim().max(250).optional().default("")
});
