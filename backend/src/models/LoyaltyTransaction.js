import mongoose from "mongoose";

const loyaltyTransactionSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true
    },
    type: {
      type: String,
      enum: ["earned", "redeemed", "adjusted"],
      required: true
    },
    points: {
      type: Number,
      required: true,
      validate: Number.isSafeInteger
    },
    balanceAfter: {
      type: Number,
      required: true,
      validate: Number.isSafeInteger
    },
    sourceType: {
      type: String,
      enum: ["checkout", "sales_return", "manual"],
      required: true
    },
    sourceId: { type: String, default: null },
    sourceNumber: { type: String, trim: true, default: "" },
    reason: { type: String, trim: true, maxlength: 250, default: "" },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    }
  },
  { timestamps: true }
);

loyaltyTransactionSchema.index(
  { customerId: 1, type: 1, sourceId: 1 },
  { unique: true, partialFilterExpression: { sourceId: { $type: "string" } } }
);
loyaltyTransactionSchema.index({ customerId: 1, createdAt: -1, _id: -1 });

export const LoyaltyTransaction = mongoose.model(
  "LoyaltyTransaction",
  loyaltyTransactionSchema
);
