import mongoose from "mongoose";
import { ALL_MOVEMENT_TYPES } from "../constants/stockTypes.js";

const stockMovementSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: [true, "Product reference is required"]
    },
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InventoryBatch",
      default: null
    },
    batchNo: {
      type: String,
      trim: true,
      default: ""
    },
    movementType: {
      type: String,
      enum: {
        values: ALL_MOVEMENT_TYPES,
        message: "Invalid stock movement type"
      },
      required: [true, "Movement type is required"]
    },
    quantity: {
      type: Number,
      required: [true, "Movement quantity is required"],
      min: [1, "Movement quantity must be at least 1"]
    },
    quantityDelta: {
      type: Number,
      required: [true, "Quantity delta is required"]
    },
    previousStock: {
      type: Number,
      required: [true, "Previous stock is required"],
      min: 0
    },
    updatedStock: {
      type: Number,
      required: [true, "Updated stock is required"],
      min: 0
    },
    reason: {
      type: String,
      trim: true,
      maxlength: [120, "Reason must not exceed 120 characters"],
      default: ""
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [400, "Notes must not exceed 400 characters"],
      default: ""
    },
    referenceType: {
      type: String,
      enum: ["Manual", "Purchase", "Sale", "Return", "Batch"],
      default: "Manual"
    },
    referenceId: {
      type: String,
      trim: true,
      default: ""
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required"]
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

stockMovementSchema.index({ productId: 1, createdAt: -1 });
stockMovementSchema.index({ movementType: 1, createdAt: -1 });
stockMovementSchema.index({ createdAt: -1 });

// Compound index for product history pagination
stockMovementSchema.index({ productId: 1, createdAt: -1, _id: -1 });

export const StockMovement = mongoose.model("StockMovement", stockMovementSchema);
