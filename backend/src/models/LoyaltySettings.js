import mongoose from "mongoose";

const loyaltySettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    earningSpendAmount: { type: Number, required: true, min: 0.01, default: 100 },
    earningPoints: { type: Number, required: true, min: 1, default: 1 },
    redemptionValuePerPoint: {
      type: Number,
      required: true,
      min: 0.01,
      default: 1
    }
  },
  { timestamps: true }
);

export const LoyaltySettings = mongoose.model(
  "LoyaltySettings",
  loyaltySettingsSchema
);
