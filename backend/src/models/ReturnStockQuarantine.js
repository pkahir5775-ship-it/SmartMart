import mongoose from "mongoose";

const returnStockQuarantineSchema = new mongoose.Schema(
  {
    salesReturnId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesReturn",
      required: true
    },
    returnNumber: { type: String, required: true, trim: true, uppercase: true },
    saleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Sale",
      required: true
    },
    saleNumber: { type: String, required: true, trim: true, uppercase: true },
    salesReturnItemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    saleItemIndex: { type: Number, required: true, min: 0 },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true
    },
    productName: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true, uppercase: true },
    quantity: { type: Number, required: true, min: 1 },
    returnReason: { type: String, required: true, trim: true, maxlength: 120 },
    receivedAt: { type: Date, required: true, default: Date.now },
    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    status: {
      type: String,
      enum: ["quarantined", "approved", "rejected"],
      required: true,
      default: "quarantined"
    },
    decisionReason: { type: String, trim: true, maxlength: 120, default: "" },
    reviewedAt: { type: Date, default: null },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryBatch",
      default: null
    },
    batchNo: { type: String, trim: true, uppercase: true, default: "" },
    expiryDate: { type: Date, default: null },
    noExpiryDate: { type: Boolean, default: false },
    purchasePrice: { type: Number, min: 0, default: null }
  },
  { timestamps: true }
);

returnStockQuarantineSchema.index(
  { salesReturnId: 1, salesReturnItemId: 1 },
  { unique: true }
);
returnStockQuarantineSchema.index({ status: 1, receivedAt: -1 });
returnStockQuarantineSchema.index({ saleId: 1, productId: 1 });

export const ReturnStockQuarantine = mongoose.model(
  "ReturnStockQuarantine",
  returnStockQuarantineSchema
);
