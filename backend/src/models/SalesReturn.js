import mongoose from "mongoose";
import { TAX_TYPES } from "../constants/sales.js";

const returnItemTaxSchema = new mongoose.Schema(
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

const returnBatchAllocationSchema = new mongoose.Schema(
  {
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryBatch",
      required: true
    },
    batchNo: { type: String, required: true, trim: true, uppercase: true },
    quantity: { type: Number, required: true, min: 1 },
    expiryDate: { type: Date, default: null },
    purchasePrice: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const salesReturnItemSchema = new mongoose.Schema({
  saleItemIndex: { type: Number, required: true, min: 0 },
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Product",
    required: true
  },
  productName: { type: String, required: true, trim: true },
  sku: { type: String, required: true, trim: true, uppercase: true },
  unit: { type: String, required: true, trim: true },
  quantity: { type: Number, required: true, min: 1 },
  unitSellingPrice: { type: Number, required: true, min: 0 },
  subtotalAmount: { type: Number, required: true, min: 0 },
  discountAmount: { type: Number, required: true, min: 0 },
  taxableAmount: { type: Number, required: true, min: 0 },
  taxRate: { type: Number, required: true, min: 0 },
  taxBreakdown: { type: returnItemTaxSchema, required: true },
  refundAmount: { type: Number, required: true, min: 0 },
  refundMethod: {
    type: String,
    enum: ["manual", "razorpay"],
    default: "manual",
    required: true
  },
  batchAllocations: {
    type: [returnBatchAllocationSchema],
    required: true,
    default: []
  },
  stockStatus: {
    type: String,
    enum: ["restocked", "quarantined", "approved", "rejected"],
    required: true,
    default: "restocked"
  },
  quarantineStockId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ReturnStockQuarantine",
    default: null
  }
});

const salesReturnSchema = new mongoose.Schema(
  {
    returnNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    saleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Sale",
      required: true,
      index: true
    },
    saleNumber: { type: String, required: true, trim: true, uppercase: true },
    returnDate: { type: Date, required: true, default: Date.now },
    items: {
      type: [salesReturnItemSchema],
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: "A sales return must contain at least one item"
      }
    },
    subtotalAmount: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, required: true, min: 0 },
    taxableAmount: { type: Number, required: true, min: 0 },
    taxTotal: { type: Number, required: true, min: 0 },
    refundAmount: { type: Number, required: true, min: 0 },
    loyaltyDeductionAmount: { type: Number, min: 0, default: 0 },
    loyaltyEarnedPointsReversed: { type: Number, min: 0, default: 0 },
    loyaltyRedeemedPointsRestored: { type: Number, min: 0, default: 0 },
    reason: { type: String, default: "", trim: true, maxlength: 120 },
    refundStatus: {
      type: String,
      enum: ["pending", "processing", "processed", "failed"],
      default: "pending",
      required: true
    },
    refundApprovedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    refundApprovedAt: { type: Date, default: null },
    razorpayRefundId: { type: String, trim: true, default: "" },
    refundProcessedAt: { type: Date, default: null },
    refundFailureReason: { type: String, trim: true, maxlength: 300, default: "" },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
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

salesReturnSchema.index({ saleId: 1, returnDate: -1 });
salesReturnSchema.index({ createdBy: 1, idempotencyKey: 1 }, { unique: true });
salesReturnSchema.index({ returnDate: -1, _id: -1 });

export const SalesReturn = mongoose.model("SalesReturn", salesReturnSchema);
