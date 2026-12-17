import { z } from "zod";

const phonePattern = /^[0-9+\-\s()]{7,18}$/;
const gstinPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const optionalGstin = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .refine(
    (val) => val === "" || gstinPattern.test(val),
    "Invalid GSTIN format (15-character Indian GSTIN expected)"
  )
  .optional()
  .default("");

const optionalPhone = z
  .string()
  .trim()
  .refine(
    (val) => val === "" || phonePattern.test(val),
    "Invalid alternate phone number"
  )
  .optional()
  .default("");

export const createSupplierSchema = z.object({
  name: z
    .string({ required_error: "Supplier name is required" })
    .trim()
    .min(2, "Supplier name must be at least 2 characters")
    .max(100),
  companyName: z.string().trim().max(120).optional().default(""),
  contactPerson: z
    .string({ required_error: "Contact person is required" })
    .trim()
    .min(2, "Contact person must be at least 2 characters")
    .max(80),
  email: z
    .string({ required_error: "Email is required" })
    .trim()
    .email("Please enter a valid email address")
    .transform((val) => val.toLowerCase()),
  phone: z
    .string({ required_error: "Phone number is required" })
    .trim()
    .regex(phonePattern, "Please enter a valid phone number"),
  alternatePhone: optionalPhone,
  address: z.string().trim().max(250).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
  state: z.string().trim().max(80).optional().default(""),
  postalCode: z.string().trim().max(20).optional().default(""),
  gstin: optionalGstin,
  notes: z.string().trim().max(500).optional().default(""),
  isActive: z.boolean().optional().default(true)
});

export const updateSupplierSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    companyName: z.string().trim().max(120).optional(),
    contactPerson: z.string().trim().min(2).max(80).optional(),
    email: z
      .string()
      .trim()
      .email("Please enter a valid email address")
      .transform((val) => val.toLowerCase())
      .optional(),
    phone: z
      .string()
      .trim()
      .regex(phonePattern, "Please enter a valid phone number")
      .optional(),
    alternatePhone: optionalPhone,
    address: z.string().trim().max(250).optional(),
    city: z.string().trim().max(80).optional(),
    state: z.string().trim().max(80).optional(),
    postalCode: z.string().trim().max(20).optional(),
    gstin: optionalGstin,
    notes: z.string().trim().max(500).optional(),
    isActive: z.boolean().optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update"
  });

export const supplierStatusSchema = z.object({
  isActive: z.boolean({ required_error: "isActive boolean is required" })
});

export const supplierQuerySchema = z.object({
  search: z.string().trim().optional().default(""),
  isActive: z.enum(["true", "false", "all"]).optional().default("all"),
  city: z.string().trim().optional().default(""),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(15)
});
