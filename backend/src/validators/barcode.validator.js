import { z } from "zod";

export const barcodeParamSchema = z.object({
  code: z
    .string({ required_error: "Barcode is required" })
    .trim()
    .min(1, "Barcode is required")
    .max(64, "Barcode is too long")
});
