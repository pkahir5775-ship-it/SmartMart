import mongoose from "mongoose";
import { GST_RATES } from "./Product.js";

export const HELD_BILL_STATUS = Object.freeze({
  HELD: "held",
  RESUMED: "resumed",
  CANCELLED: "cancelled"
});

const heldBillItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true
    },
    productName: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true, uppercase: true },
    barcode: { type: String, trim: true, default: "" },
    imageUrl: { type: String, trim: true, default: "" },
    unit: { type: String, required: true, trim: true },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Held bill quantity must be a positive whole number"
      }
    },
    unitSellingPrice: { type: Number, required: true, min: 0 },
    taxRate: { type: Number, required: true, enum: GST_RATES }
  },
  { _id: false }
);

const heldBillSchema = new mongoose.Schema(
  {
    holdNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    heldBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    note: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ""
    },
    items: {
      type: [heldBillItemSchema],
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: "A held bill must contain at least one item"
      }
    },
    discount: {
      type: {
        type: String,
        enum: ["none", "percentage", "fixed"],
        default: "none"
      },
      value: { type: Number, min: 0, default: 0 },
      amount: { type: Number, required: true, min: 0 }
    },
    subtotal: { type: Number, required: true, min: 0 },
    totalDiscount: { type: Number, required: true, min: 0 },
    taxTotal: { type: Number, required: true, min: 0 },
    estimatedTotal: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: Object.values(HELD_BILL_STATUS),
      default: HELD_BILL_STATUS.HELD
    },
    resumedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null }
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      }
    },
    toObject: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      }
    }
  }
);

heldBillSchema.index({ heldBy: 1, status: 1, createdAt: -1 });

export const HeldBill = mongoose.model("HeldBill", heldBillSchema);
