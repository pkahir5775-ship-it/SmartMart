import { z } from "zod";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;
const mobilePattern = /^[0-9]{10}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const nameSchema = z.string().trim().min(2).max(120);
const mobileSchema = z.string().trim().regex(mobilePattern, "Mobile number must be 10 digits");
const emailSchema = z
  .string()
  .trim()
  .max(254)
  .refine((value) => value === "" || emailPattern.test(value), "Enter a valid email address")
  .transform((value) => value.toLowerCase());
const addressSchema = z.string().trim().max(250);

export const customerIdParamsSchema = z.object({
  customerId: z.string().trim().regex(objectIdPattern, "Invalid customer ID")
});

export const createCustomerSchema = z
  .object({
    name: nameSchema,
    mobile: mobileSchema,
    email: emailSchema.optional().default(""),
    address: addressSchema.optional().default("")
  })
  .strict();

export const updateCustomerSchema = z
  .object({
    name: nameSchema.optional(),
    mobile: mobileSchema.optional(),
    email: emailSchema.optional(),
    address: addressSchema.optional()
  })
  .strict()
  .refine((payload) => Object.keys(payload).length > 0, {
    message: "At least one customer field must be provided"
  });

export const customerStatusSchema = z.object({
  isActive: z.boolean()
});

export const customerQuerySchema = z.object({
  search: z.string().trim().max(80).optional().default(""),
  status: z.enum(["active", "inactive", "all"]).optional().default("active"),
  page: z.coerce.number().int().min(1).max(1_000_000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(15)
});

export const customerSearchQuerySchema = z
  .object({
    search: z.string().trim().min(2).max(80),
    limit: z.coerce.number().int().min(1).max(20).optional().default(8)
  })
  .strict();

export const customerHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(15)
});
