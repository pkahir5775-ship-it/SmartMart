import mongoose from "mongoose";

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      minlength: 3,
      maxlength: 32,
      match: /^[A-Z0-9_-]+$/
    },
    description: { type: String, trim: true, maxlength: 300, default: "" },
    discountType: {
      type: String,
      enum: ["percentage", "fixed"],
      required: true
    },
    discountValue: { type: Number, required: true, min: 0.01 },
    minPurchaseAmount: { type: Number, min: 0, default: null },
    maxDiscount: { type: Number, min: 0, default: null },
    startDate: { type: Date, required: true },
    expiryDate: { type: Date, required: true },
    usageLimit: { type: Number, min: 1, default: null },
    usageCount: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    }
  },
  { timestamps: true }
);

couponSchema.index({ code: 1 }, { unique: true });
couponSchema.index({ isActive: 1, startDate: 1, expiryDate: 1 });

export const Coupon = mongoose.model("Coupon", couponSchema);
