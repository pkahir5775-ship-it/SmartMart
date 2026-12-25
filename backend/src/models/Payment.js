import mongoose from "mongoose";
import { ALL_ROLES } from "../constants/roles.js";

const checkoutItemSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 }
  },
  { _id: false }
);

const checkoutSnapshotSchema = new mongoose.Schema(
  {
    items: { type: [checkoutItemSchema], required: true },
    discount: {
      type: {
        type: String,
        enum: ["percentage", "fixed"]
      },
      value: { type: Number, min: 0 }
    },
    couponCode: { type: String, default: "" },
    customerId: { type: String, default: "" },
    customerName: { type: String, default: "" },
    customerMobile: { type: String, default: "" },
    redeemPoints: { type: Number, min: 0, default: 0 },
    notes: { type: String, default: "" }
  },
  { _id: false, strict: "throw" }
);

const refundSchema = new mongoose.Schema(
  {
    returnId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesReturn",
      default: null
    },
    returnNumber: { type: String, trim: true, default: "" },
    referenceKey: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    amountPaise: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      enum: ["pending", "processing", "processed", "failed"],
      required: true
    },
    razorpayRefundId: { type: String, trim: true, default: "" },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    approvedAt: { type: Date },
    processedAt: { type: Date },
    failureReason: { type: String, trim: true, maxlength: 300, default: "" },
    reservationActive: { type: Boolean, default: false }
  },
  { timestamps: true }
);

const paymentSchema = new mongoose.Schema(
  {
    internalOrderId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 40
    },
    saleId: { type: mongoose.Schema.Types.ObjectId, ref: "Sale", default: null },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    actorName: { type: String, required: true, trim: true, maxlength: 80 },
    actorRole: { type: String, enum: ALL_ROLES, required: true },
    paymentMethod: {
      type: String,
      enum: ["cash", "razorpay"],
      required: true
    },
    amount: { type: Number, required: true, min: 0 },
    amountPaise: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, uppercase: true, default: "INR" },
    status: {
      type: String,
      enum: [
        "pending",
        "authorized",
        "captured",
        "expired",
        "failed",
        "partially_refunded",
        "refunded"
      ],
      required: true,
      default: "pending"
    },
    razorpayOrderId: { type: String, trim: true },
    razorpayPaymentId: { type: String, trim: true },
    gatewayMethod: { type: String, trim: true, default: "" },
    verifiedAt: { type: Date, default: null },
    expiredAt: { type: Date, default: null },
    reconciliationLeaseUntil: { type: Date, default: null, select: false },
    nextReconciliationAt: { type: Date, default: null, select: false },
    reconciliationAttempts: { type: Number, min: 0, default: 0, select: false },
    orderCreationLeaseUntil: { type: Date, default: null, select: false },
    orderCreationClaimId: { type: String, default: "", select: false },
    orderCreationRetryAt: { type: Date, default: null, select: false },
    webhookEventIds: { type: [String], default: [] },
    refunds: { type: [refundSchema], default: [] },
    refundedAmountPaise: { type: Number, min: 0, default: 0 },
    refundsInFlightPaise: { type: Number, min: 0, default: 0 },
    idempotencyKey: { type: String, required: true, select: false },
    requestFingerprint: { type: String, required: true, select: false },
    checkoutSnapshot: {
      type: checkoutSnapshotSchema,
      required: true,
      select: false
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        delete ret.idempotencyKey;
        delete ret.requestFingerprint;
        delete ret.checkoutSnapshot;
        return ret;
      }
    },
    toObject: {
      transform: (_doc, ret) => {
        delete ret.__v;
        delete ret.idempotencyKey;
        delete ret.requestFingerprint;
        delete ret.checkoutSnapshot;
        return ret;
      }
    }
  }
);

paymentSchema.index({ createdBy: 1, idempotencyKey: 1 }, { unique: true });
paymentSchema.index(
  { razorpayOrderId: 1 },
  { unique: true, partialFilterExpression: { razorpayOrderId: { $type: "string" } } }
);
paymentSchema.index(
  { razorpayPaymentId: 1 },
  { unique: true, partialFilterExpression: { razorpayPaymentId: { $type: "string" } } }
);
paymentSchema.index({ saleId: 1 }, { sparse: true });
paymentSchema.index({ paymentMethod: 1, status: 1, createdAt: 1 });
paymentSchema.index({
  paymentMethod: 1,
  status: 1,
  saleId: 1,
  nextReconciliationAt: 1
});

export const Payment = mongoose.model("Payment", paymentSchema);
