import { z } from "zod";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;
const currencyAmount = z
  .number()
  .positive()
  .max(1_000_000_000)
  .refine(
    (value) =>
      Number.isSafeInteger(Math.round(value * 100)) &&
      Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
    {
      message: "Currency values must use at most two decimal places"
    }
  );

export const loyaltySettingsSchema = z
  .object({
    earningSpendAmount: currencyAmount,
    earningPoints: z.number().int().min(1).max(1_000_000),
    redemptionValuePerPoint: z
      .number()
      .positive()
      .max(1_000_000)
      .refine(
        (value) =>
          Number.isSafeInteger(Math.round(value * 100)) &&
          Math.abs(value * 100 - Math.round(value * 100)) < 1e-8,
        "Redemption values must use at most two decimal places"
      )
  })
  .strict();

export const customerLoyaltyParamsSchema = z.object({
  customerId: z.string().regex(objectIdPattern, "Invalid customer ID")
});

export const loyaltyAdjustmentSchema = z
  .object({
    points: z.number().int().min(-1_000_000).max(1_000_000).refine(
      (value) => value !== 0,
      "Adjustment must not be zero"
    ),
    reason: z.string().trim().min(3).max(250)
  })
  .strict();

export const loyaltyTransactionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});
