import mongoose from "mongoose";

const couponRedemptionSchema = new mongoose.Schema(
  {
    couponId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Coupon",
      required: true
    },
    couponCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 32
    },
    saleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Sale",
      required: true,
      unique: true
    },
    saleNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 80
    },
    subtotal: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, required: true, min: 0 },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      default: null
    },
    customerName: { type: String, trim: true, maxlength: 120, default: "" },
    cashierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    cashierName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },
    redeemedAt: { type: Date, required: true }
  },
  {
    timestamps: false,
    versionKey: false
  }
);

couponRedemptionSchema.index({ couponId: 1, redeemedAt: -1 });
couponRedemptionSchema.index({ couponCode: 1, redeemedAt: -1 });
couponRedemptionSchema.index({ cashierId: 1, redeemedAt: -1 });
couponRedemptionSchema.index({ customerId: 1, redeemedAt: -1 });
couponRedemptionSchema.index({ redeemedAt: -1, _id: -1 });
couponRedemptionSchema.index({ saleNumber: 1 });

couponRedemptionSchema.pre("save", function rejectRedemptionUpdates() {
  if (!this.isNew) {
    throw new Error("Coupon redemption records are immutable.");
  }
});

for (const operation of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
  "findOneAndReplace"
]) {
  couponRedemptionSchema.pre(operation, function rejectRedemptionMutation() {
    throw new Error("Coupon redemption records are immutable.");
  });
}

export const CouponRedemption = mongoose.model(
  "CouponRedemption",
  couponRedemptionSchema
);
