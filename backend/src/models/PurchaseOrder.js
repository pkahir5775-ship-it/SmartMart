import mongoose from "mongoose";
import { PAYMENT_STATUS, PO_STATUS } from "../constants/orderStatus.js";
import { GST_RATES } from "./Product.js";

const purchaseOrderItemSchema = new mongoose.Schema(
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
    quantityOrdered: {
      type: Number,
      required: true,
      min: [1, "Ordered quantity must be at least 1"]
    },
    quantityReceived: {
      type: Number,
      default: 0,
      min: [0, "Received quantity cannot be negative"]
    },
    unitCost: {
      type: Number,
      required: true,
      min: [0, "Unit cost cannot be negative"]
    },
    taxRate: {
      type: Number,
      enum: GST_RATES,
      default: 0
    },
    lineSubtotal: {
      type: Number,
      required: true,
      min: 0
    },
    lineTax: {
      type: Number,
      required: true,
      min: 0
    },
    lineTotal: {
      type: Number,
      required: true,
      min: 0
    }
  },
  { _id: false }
);

const purchaseOrderEmailDeliverySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ["pending", "sending", "sent", "failed"],
      default: "pending"
    },
    recipient: {
      type: String,
      trim: true,
      default: ""
    },
    attemptCount: {
      type: Number,
      min: 0,
      default: 0
    },
    lastAttemptAt: {
      type: Date,
      default: null
    },
    sentAt: {
      type: Date,
      default: null
    },
    lastError: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ""
    }
  },
  { _id: false }
);

const purchaseOrderSchema = new mongoose.Schema(
  {
    poNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    createRequestKey: {
      type: String,
      trim: true,
      select: false
    },
    emailDelivery: {
      type: purchaseOrderEmailDeliverySchema,
      default: () => ({})
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      required: [true, "Supplier is required"]
    },
    items: {
      type: [purchaseOrderItemSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: "Purchase order must contain at least one item"
      }
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0
    },
    taxAmount: {
      type: Number,
      required: true,
      min: 0
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0
    },
    paidAmount: {
      type: Number,
      min: 0,
      default: 0
    },
    paymentStatus: {
      type: String,
      enum: Object.values(PAYMENT_STATUS),
      default: PAYMENT_STATUS.UNPAID
    },
    status: {
      type: String,
      enum: Object.values(PO_STATUS),
      default: PO_STATUS.DRAFT
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, "Notes must not exceed 500 characters"],
      default: ""
    },
    orderDate: {
      type: Date,
      default: Date.now
    },
    expectedDeliveryDate: {
      type: Date,
      default: null
    },
    approvedAt: {
      type: Date,
      default: null
    },
    cancelledAt: {
      type: Date,
      default: null
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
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

purchaseOrderSchema.index({ supplierId: 1, createdAt: -1 });
purchaseOrderSchema.index({ status: 1, createdAt: -1 });
purchaseOrderSchema.index({ supplierId: 1, status: 1, orderDate: -1 });
purchaseOrderSchema.index({
  "emailDelivery.status": 1,
  "emailDelivery.lastAttemptAt": 1
});
purchaseOrderSchema.index(
  { createdBy: 1, createRequestKey: 1 },
  {
    unique: true,
    partialFilterExpression: { createRequestKey: { $type: "string" } }
  }
);

export const PurchaseOrder = mongoose.model("PurchaseOrder", purchaseOrderSchema);
