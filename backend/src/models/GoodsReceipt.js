import mongoose from "mongoose";

const grnItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true
    },
    productName: {
      type: String,
      required: true,
      trim: true
    },
    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },
    orderedQuantity: {
      type: Number,
      required: true,
      min: 1
    },
    previouslyReceivedQuantity: {
      type: Number,
      required: true,
      min: 0
    },
    receivedQuantity: {
      type: Number,
      required: true,
      min: [1, "Received quantity must be at least 1"]
    },
    acceptedQuantity: {
      type: Number,
      required: true,
      min: [0, "Accepted quantity cannot be negative"]
    },
    damagedQuantity: {
      type: Number,
      required: true,
      min: [0, "Damaged quantity cannot be negative"]
    },
    unitCost: {
      type: Number,
      required: true,
      min: 0
    },
    batchNo: {
      type: String,
      trim: true,
      uppercase: true,
      default: "GENERAL"
    },
    expiryDate: {
      type: Date,
      default: null
    }
  },
  { _id: false }
);

const goodsReceiptSchema = new mongoose.Schema(
  {
    grnNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    purchaseOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PurchaseOrder",
      required: [true, "Purchase order reference is required"]
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      required: [true, "Supplier reference is required"]
    },
    items: {
      type: [grnItemSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: "GRN must include at least one received item"
      }
    },
    totalReceivedQuantity: {
      type: Number,
      required: true,
      min: 1
    },
    totalAcceptedQuantity: {
      type: Number,
      required: true,
      min: 0
    },
    totalDamagedQuantity: {
      type: Number,
      required: true,
      min: 0
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, "Notes must not exceed 500 characters"],
      default: ""
    },
    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    receiptDate: {
      type: Date,
      default: Date.now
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

goodsReceiptSchema.index({ purchaseOrderId: 1, createdAt: -1 });
goodsReceiptSchema.index({ supplierId: 1, createdAt: -1 });

export const GoodsReceipt = mongoose.model("GoodsReceipt", goodsReceiptSchema);
