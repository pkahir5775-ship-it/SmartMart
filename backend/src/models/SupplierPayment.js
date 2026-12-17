import mongoose from "mongoose";

const supplierPaymentSchema = new mongoose.Schema(
  {
    purchaseOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PurchaseOrder",
      required: true
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      required: true
    },
    supplierName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    purchaseInvoiceNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },
    paymentDate: {
      type: Date,
      required: true,
      default: Date.now
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01
    },
    reference: {
      type: String,
      trim: true,
      maxlength: 80,
      default: ""
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 250,
      default: ""
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    recordedByName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },
    idempotencyKey: {
      type: String,
      required: true,
      select: false,
      minlength: 8,
      maxlength: 128
    },
    requestFingerprint: {
      type: String,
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
        return ret;
      }
    }
  }
);

supplierPaymentSchema.index(
  { recordedBy: 1, idempotencyKey: 1 },
  { unique: true }
);
supplierPaymentSchema.index({ supplierId: 1, paymentDate: -1, _id: -1 });
supplierPaymentSchema.index({
  purchaseOrderId: 1,
  paymentDate: -1,
  _id: -1
});

export const SupplierPayment = mongoose.model(
  "SupplierPayment",
  supplierPaymentSchema
);
