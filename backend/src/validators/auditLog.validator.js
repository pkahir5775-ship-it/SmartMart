import { z } from "zod";
import { ALL_ROLES } from "../constants/roles.js";
import { AUDIT_ACTIONS, AUDIT_MODULES } from "../models/AuditLog.js";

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

export const auditLogIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid audit log ID")
});

export const auditLogQuerySchema = z
  .object({
    search: z.string().trim().max(120).optional().default(""),
    userId: z
      .string()
      .trim()
      .optional()
      .default("")
      .refine((value) => !value || /^[0-9a-fA-F]{24}$/.test(value), "Invalid user filter"),
    role: z.enum(["all", ...ALL_ROLES]).optional().default("all"),
    module: z.enum(["all", ...AUDIT_MODULES]).optional().default("all"),
    action: z.enum(["all", ...AUDIT_ACTIONS]).optional().default("all"),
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
