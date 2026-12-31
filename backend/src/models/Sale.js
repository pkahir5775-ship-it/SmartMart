import mongoose from "mongoose";
import { PAYMENT_MODES } from "../constants/paymentModes.js";
import { PAYMENT_STATUS } from "../constants/orderStatus.js";
import { SALE_STATUS, TAX_TYPES } from "../constants/sales.js";
import { GST_RATES } from "./Product.js";

const taxBreakdownSchema = new mongoose.Schema(
  {
    taxType: {
      type: String,
      enum: Object.values(TAX_TYPES),
      required: true
    },
    cgstAmount: { type: Number, min: 0, default: null },
    sgstAmount: { type: Number, min: 0, default: null },
    igstAmount: { type: Number, min: 0, default: null },
    totalTax: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const saleItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true
    },
    productName: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true, uppercase: true },
    barcode: { type: String, trim: true, default: "" },
    unit: { type: String, required: true, trim: true },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Sale quantity must be a positive whole number"
      }
    },
    returnedQuantity: { type: Number, required: true, min: 0, default: 0 },
    unitSellingPrice: { type: Number, required: true, min: 0 },
    taxRate: { type: Number, required: true, enum: GST_RATES },
    lineSubtotal: { type: Number, required: true, min: 0 },
    lineDiscount: { type: Number, required: true, min: 0 },
    taxableAmount: { type: Number, required: true, min: 0 },
    taxBreakdown: { type: taxBreakdownSchema, required: true },
    lineTotal: { type: Number, required: true, min: 0 },
    costOfGoodsSold: {
      type: Number,
      min: 0,
      default: null,
      select: false
    }
  },
  { _id: false }
);

const saleTaxSummarySchema = new mongoose.Schema(
  {
    taxRate: { type: Number, required: true, enum: GST_RATES },
    taxableAmount: { type: Number, required: true, min: 0 },
    taxBreakdown: { type: taxBreakdownSchema, required: true }
  },
  { _id: false }
);

const saleCouponSnapshotSchema = new mongoose.Schema(
  {
    couponId: { type: mongoose.Schema.Types.ObjectId },
    code: { type: String, required: true, trim: true, uppercase: true },
    description: { type: String, trim: true, default: "" },
    discountType: {
      type: String,
      enum: ["percentage", "fixed"],
      required: true
    },
    discountValue: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const paymentRecordSchema = new mongoose.Schema(
  {
    mode: { type: String, enum: Object.values(PAYMENT_MODES), required: true },
    amount: { type: Number, required: true, min: 0 },
    reference: { type: String, trim: true, default: "" },
    receivedAt: { type: Date, default: Date.now },
    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    }
  },
  { _id: false }
);

const saleSchema = new mongoose.Schema(
  {
    saleNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    saleDate: { type: Date, required: true, default: Date.now },
    soldBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      default: null
    },
    customerName: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "Walk-in Customer"
    },
    customerMobile: {
      type: String,
      trim: true,
      maxlength: 15,
      default: ""
    },
    items: {
      type: [saleItemSchema],
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: "A sale must contain at least one item"
      }
    },
    subtotal: { type: Number, required: true, min: 0 },
    discount: {
      type: {
        type: String,
        enum: ["none", "percentage", "fixed"],
        default: "none"
      },
      value: { type: Number, min: 0, default: 0 },
      amount: { type: Number, required: true, min: 0 }
    },
    coupon: { type: saleCouponSnapshotSchema, default: null },
    couponDiscountAmount: { type: Number, min: 0, default: 0 },
    totalDiscount: { type: Number, required: true, min: 0 },
    taxableAmount: { type: Number, required: true, min: 0 },
    taxBreakdown: { type: [saleTaxSummarySchema], default: [] },
    taxTotal: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    loyaltyTotalBeforeRedemption: { type: Number, min: 0, default: null },
    loyaltyEarnedPoints: { type: Number, min: 0, default: 0 },
    loyaltyRedeemedPoints: { type: Number, min: 0, default: 0 },
    loyaltyRedeemedAmount: { type: Number, min: 0, default: 0 },
    loyaltyReturnedEligibleAmount: { type: Number, min: 0, default: 0 },
    loyaltyEarnedPointsReversed: { type: Number, min: 0, default: 0 },
    loyaltyReturnedGrossAmount: { type: Number, min: 0, default: 0 },
    loyaltyRedeemedPointsRestored: { type: Number, min: 0, default: 0 },
    status: {
      type: String,
      enum: Object.values(SALE_STATUS),
      default: SALE_STATUS.COMPLETED
    },
    paymentStatus: {
      type: String,
      enum: Object.values(PAYMENT_STATUS),
      default: PAYMENT_STATUS.UNPAID
    },
    payments: { type: [paymentRecordSchema], default: [] },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
    idempotencyKey: { type: String, required: true, select: false },
    requestFingerprint: { type: String, required: true, select: false }
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        delete ret.idempotencyKey;
        delete ret.requestFingerprint;
        return ret;
      }
    },
    toObject: {
      transform: (_doc, ret) => {
        delete ret.__v;
        delete ret.idempotencyKey;
        delete ret.requestFingerprint;
        return ret;
      }
    }
  }
);

saleSchema.index({ soldBy: 1, createdAt: -1 });
saleSchema.index({ status: 1, createdAt: -1 });
saleSchema.index({ status: 1, saleDate: -1 });
saleSchema.index({ saleDate: -1, _id: -1 });
saleSchema.index({ customerId: 1, saleDate: -1 });
saleSchema.index({ customerMobile: 1, saleDate: -1 });
saleSchema.index({ soldBy: 1, idempotencyKey: 1 }, { unique: true });
saleSchema.index({ soldBy: 1, status: 1, saleDate: -1, _id: -1 });

// Compound indexes for dashboard analytics queries (date-range + status filtering)
saleSchema.index({ saleDate: -1, status: 1 });
saleSchema.index({ soldBy: 1, saleDate: -1, status: 1 });
saleSchema.index({ status: 1, saleDate: -1, _id: -1 });

export const Sale = mongoose.model("Sale", saleSchema);
