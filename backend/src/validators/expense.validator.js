import { z } from "zod";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS
} from "../constants/expenses.js";

const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be a valid YYYY-MM-DD value")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, "Date must be a valid YYYY-MM-DD value");

const amountSchema = z.coerce
  .number()
  .finite()
  .positive()
  .max(999999999999.99)
  .refine(
    (value) =>
      Number.isSafeInteger(Math.round(value * 100)) &&
      Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
    "Amount must use at most two decimal places"
  );

const expenseFields = {
  title: z.string().trim().min(2).max(120),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: amountSchema,
  expenseDate: dateOnlySchema,
  paymentMethod: z.enum(EXPENSE_PAYMENT_METHODS).default("cash"),
  paidTo: z.string().trim().max(120).optional().default(""),
  referenceNumber: z.string().trim().max(80).optional().default(""),
  description: z.string().trim().max(500).optional().default("")
};

const updateExpenseFields = {
  title: z.string().trim().min(2).max(120),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: amountSchema,
  expenseDate: dateOnlySchema,
  paymentMethod: z.enum(EXPENSE_PAYMENT_METHODS),
  paidTo: z.string().trim().max(120),
  referenceNumber: z.string().trim().max(80),
  description: z.string().trim().max(500)
};

const dateRange = (schema) =>
  schema.superRefine(({ dateFrom, dateTo }, context) => {
    if (dateFrom && dateTo && dateFrom > dateTo) {
      context.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "End date must be on or after start date"
      });
    }
  });

const optionalDate = z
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

export const createExpenseSchema = z.object(expenseFields);

export const updateExpenseSchema = z
  .object(updateExpenseFields)
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one expense field is required"
  });

export const expenseIdParamsSchema = z.object({
  expenseId: z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid expense ID")
});

export const expensesQuerySchema = dateRange(
  z.object({
    search: z.string().trim().max(100).optional().default(""),
    category: z
      .union([z.literal("all"), z.enum(EXPENSE_CATEGORIES)])
      .optional()
      .default("all"),
    dateFrom: optionalDate,
    dateTo: optionalDate,
    page: z.coerce.number().int().min(1).max(1_000_000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20)
  })
);

export const profitLossQuerySchema = dateRange(
  z.object({
    dateFrom: optionalDate,
    dateTo: optionalDate
  })
);
