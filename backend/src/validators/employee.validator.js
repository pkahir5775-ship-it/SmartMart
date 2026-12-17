import { z } from "zod";
import { EMPLOYEE_ROLES, ALL_USER_STATUSES } from "../constants/roles.js";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

export const employeeQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(""),
  role: z.enum(["all", ...EMPLOYEE_ROLES]).optional().default("all"),
  status: z.enum(["all", ...ALL_USER_STATUSES]).optional().default("all"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});

export const employeeIdParamsSchema = z.object({
  id: z.string().regex(objectIdPattern, "Invalid employee ID")
});
