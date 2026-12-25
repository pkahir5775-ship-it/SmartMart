import mongoose from "mongoose";
import { ALL_ROLES } from "../constants/roles.js";

export const AUDIT_MODULES = Object.freeze([
  "auth",
  "users",
  "products",
  "categories",
  "inventory",
  "purchase-orders",
  "goods-receipts",
  "suppliers",
  "supplier-payments",
  "sales",
  "sales-returns",
  "customers",
  "loyalty",
  "coupons",
  "expenses",
  "settings"
]);

export const AUDIT_ACTIONS = Object.freeze([
  "login",
  "logout",
  "create",
  "update",
  "delete",
  "adjust",
  "approve",
  "reject",
  "activate",
  "deactivate",
  "status_change",
  "receive",
  "payment",
  "checkout",
  "return",
  "earn",
  "redeem",
  "settings_update",
  "role_change"
]);

export const AUDIT_SAFE_CHANGE_FIELDS = Object.freeze({
  products: [
    "name",
    "sku",
    "barcode",
    "categoryId",
    "costPrice",
    "sellingPrice",
    "mrp",
    "gstRate",
    "minStockLevel",
    "isActive"
  ],
  categories: ["name", "isActive"],
  inventory: [
    "productId",
    "batchNo",
    "quantity",
    "mode",
    "previousStock",
    "updatedStock"
  ],
  "purchase-orders": [
    "poNumber",
    "supplierId",
    "status",
    "totalAmount",
    "itemCount",
    "expectedDeliveryDate"
  ],
  "goods-receipts": [
    "grnNumber",
    "purchaseOrderId",
    "itemCount",
    "acceptedQuantity",
    "damagedQuantity",
    "totalAmount"
  ],
  suppliers: ["supplierId", "isActive"],
  "supplier-payments": [
    "purchaseInvoiceNumber",
    "amount",
    "paymentDate",
    "paymentStatus"
  ],
  sales: [
    "saleNumber",
    "totalAmount",
    "discountAmount",
    "paymentStatus",
    "paymentMethod",
    "itemCount",
    "customerId"
  ],
  "sales-returns": [
    "returnNumber",
    "saleNumber",
    "refundAmount",
    "refundStatus",
    "razorpayRefundId",
    "refundApprovedBy",
    "itemCount"
  ],
  expenses: [
    "title",
    "category",
    "amount",
    "expenseDate",
    "paymentMethod",
    "paidTo",
    "referenceNumber"
  ],
  customers: [
    "isActive",
    "loyaltyPointsBalance",
    "hasMobile",
    "hasEmail",
    "hasAddress",
    "nameChanged",
    "mobileChanged",
    "emailChanged",
    "addressChanged"
  ],
  loyalty: ["points", "balanceAfter", "type", "sourceNumber"],
  users: ["role", "status", "isActive"],
  coupons: ["couponCode", "discountType", "discountValue", "isActive", "usageLimit"],
  settings: ["earningSpendAmount", "earningPoints", "redemptionValuePerPoint"]
});

const auditChangeSchema = new mongoose.Schema(
  {
    field: { type: String, required: true, maxlength: 80 },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null }
  },
  { _id: false }
);

const auditLogSchema = new mongoose.Schema(
  {
    actor: {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
      },
      name: { type: String, required: true, trim: true, maxlength: 80 },
      role: { type: String, required: true, enum: ALL_ROLES }
    },
    action: { type: String, required: true, enum: AUDIT_ACTIONS },
    module: { type: String, required: true, enum: AUDIT_MODULES },
    recordId: { type: String, required: true, maxlength: 100 },
    recordReference: { type: String, default: "", maxlength: 120 },
    summary: { type: String, required: true, trim: true, maxlength: 300 },
    changes: { type: [auditChangeSchema], default: [] }
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false
  }
);

auditLogSchema.index({ createdAt: -1, _id: -1 });
auditLogSchema.index({ "actor.userId": 1, createdAt: -1 });
auditLogSchema.index({ "actor.role": 1, createdAt: -1 });
auditLogSchema.index({ module: 1, action: 1, createdAt: -1 });
auditLogSchema.index(
  { summary: "text", recordReference: "text", "actor.name": "text" },
  { name: "audit_log_search" }
);

auditLogSchema.pre("save", function rejectAuditLogUpdates() {
  if (!this.isNew) {
    throw new Error("Audit logs are append-only.");
  }
});

auditLogSchema.pre("validate", function validateSafeChangeFields() {
  const allowedFields = new Set(AUDIT_SAFE_CHANGE_FIELDS[this.module] || []);
  if (this.changes.some((change) => !allowedFields.has(change.field))) {
    throw new Error("Audit log contains a non-allowlisted change field.");
  }
});

for (const operation of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "replaceOne",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
  "findOneAndReplace"
]) {
  auditLogSchema.pre(operation, function rejectAuditLogMutation() {
    throw new Error("Audit logs are append-only.");
  });
}

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);
