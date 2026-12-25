import mongoose from "mongoose";

const paymentRefundSchema = new mongoose.Schema(
  {
    referenceKey: { type: String, required: true, unique: true, trim: true },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      required: true,
      index: true
    },
    saleId: { type: mongoose.Schema.Types.ObjectId, ref: "Sale", default: null },
    salesReturnId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesReturn",
      default: null,
      index: true
    },
    amount: { type: Number, required: true, min: 0 },
    amountPaise: { type: Number, required: true, min: 1 },
    currency: { type: String, required: true, uppercase: true, default: "INR" },
    status: {
      type: String,
      enum: ["pending", "processing", "processed", "failed"],
      required: true,
      default: "pending"
    },
    providerAttempt: { type: Number, min: 0, default: 0 },
    providerIdempotencyKey: { type: String, trim: true, select: false, default: "" },
    providerState: {
      type: String,
      enum: ["reserving", "submitting", "uncertain", "confirmed"],
      default: "reserving"
    },
    nextReconcileAt: { type: Date, default: null },
    nextAutomaticRetryAt: { type: Date, default: null, select: false },
    reconciliationLeaseUntil: { type: Date, default: null, select: false },
    razorpayRefundId: { type: String, trim: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt: { type: Date, default: null },
    processedAt: { type: Date, default: null },
    failureReason: { type: String, trim: true, maxlength: 300, default: "" },
    reservationActive: { type: Boolean, default: false }
  },
  { timestamps: true }
);

paymentRefundSchema.index(
  { razorpayRefundId: 1 },
  { unique: true, partialFilterExpression: { razorpayRefundId: { $type: "string" } } }
);
paymentRefundSchema.index({ status: 1, nextReconcileAt: 1, reconciliationLeaseUntil: 1 });
paymentRefundSchema.index({ status: 1, nextAutomaticRetryAt: 1, providerAttempt: 1 });

export const PaymentRefund = mongoose.model("PaymentRefund", paymentRefundSchema);
