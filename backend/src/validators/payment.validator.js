import { z } from "zod";
import { checkoutRequestSchema } from "./sale.validator.js";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

export const paymentCreateOrderSchema = checkoutRequestSchema;

export const paymentVerifySchema = z
  .object({
    internalOrderId: z.string().trim().min(1).max(40),
    razorpayOrderId: z.string().trim().min(1).max(80),
    razorpayPaymentId: z.string().trim().min(1).max(80),
    razorpaySignature: z.string().trim().regex(/^[a-f0-9]{64}$/i)
  })
  .strict();

export const paymentIdParamsSchema = z.object({
  paymentId: z.string().trim().regex(objectIdPattern, "Invalid payment ID")
});
