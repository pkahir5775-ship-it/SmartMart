import { z } from "zod";

const optionalUrl = z
  .string()
  .trim()
  .refine(
    (val) => val === "" || /^https?:\/\/.+/i.test(val),
    "Image URL must start with http:// or https://"
  )
  .optional()
  .default("");

export const createCategorySchema = z.object({
  name: z
    .string({ required_error: "Category name is required" })
    .trim()
    .min(2, "Category name must be at least 2 characters")
    .max(80, "Category name must not exceed 80 characters"),
  description: z
    .string()
    .trim()
    .max(300, "Description must not exceed 300 characters")
    .optional()
    .default(""),
  imageUrl: optionalUrl,
  isActive: z.boolean().optional().default(true)
});

export const updateCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Category name must be at least 2 characters")
      .max(80, "Category name must not exceed 80 characters")
      .optional(),
    description: z
      .string()
      .trim()
      .max(300, "Description must not exceed 300 characters")
      .optional(),
    imageUrl: optionalUrl,
    isActive: z.boolean().optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update"
  });

export const categoryStatusSchema = z.object({
  isActive: z.boolean({ required_error: "isActive boolean is required" })
});

export const categoryQuerySchema = z.object({
  search: z.string().trim().optional().default(""),
  isActive: z
    .enum(["true", "false", "all"])
    .optional()
    .default("all"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});
