import mongoose from "mongoose";
import { BATCH_STATUS } from "../constants/orderStatus.js";

const inventoryBatchSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: [true, "Product reference is required"]
    },
    batchNo: {
      type: String,
      required: [true, "Batch number is required"],
      trim: true,
      uppercase: true
    },
    quantity: {
      type: Number,
      required: [true, "Batch quantity is required"],
      min: [0, "Batch quantity cannot be negative"],
      default: 0
    },
    purchasePrice: {
      type: Number,
      min: [0, "Purchase price cannot be negative"],
      default: 0
    },
    manufacturingDate: {
      type: Date,
      default: null
    },
    expiryDate: {
      type: Date,
      default: null
    },
    status: {
      type: String,
      enum: Object.values(BATCH_STATUS),
      default: BATCH_STATUS.ACTIVE
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      }
    }
  }
);

inventoryBatchSchema.index({ productId: 1, batchNo: 1 }, { unique: true });
inventoryBatchSchema.index({ productId: 1, status: 1, expiryDate: 1 });

// Compound index for FEFO queries (First Expired, First Out)
inventoryBatchSchema.index({ productId: 1, expiryDate: 1, status: 1 });

export const InventoryBatch = mongoose.model("InventoryBatch", inventoryBatchSchema);
