import mongoose from "mongoose";
import { ROLES } from "../constants/roles.js";

export const NOTIFICATION_TYPES = Object.freeze([
  "low_stock",
  "expiry",
  "sale",
  "purchase_order",
  "goods_receipt",
  "supplier_payment",
  "employee_signup"
]);

export const NOTIFICATION_ROLES = Object.freeze([
  ROLES.ADMIN,
  ROLES.STORE_MANAGER
]);

const notificationSchema = new mongoose.Schema(
  {
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    eventKey: { type: String, required: true, maxlength: 180 },
    type: { type: String, required: true, enum: NOTIFICATION_TYPES },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 300 },
    recordType: { type: String, required: true, maxlength: 50 },
    recordId: { type: String, required: true, maxlength: 100 },
    recordReference: { type: String, default: "", maxlength: 120 },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null }
  },
  { timestamps: true, versionKey: false }
);

notificationSchema.index(
  { recipientId: 1, eventKey: 1 },
  { unique: true, name: "notification_recipient_event_unique" }
);
notificationSchema.index(
  { recipientId: 1, createdAt: -1, _id: -1 },
  { name: "notification_recipient_created" }
);
notificationSchema.index(
  { recipientId: 1, isRead: 1, createdAt: -1 },
  { name: "notification_recipient_unread" }
);

export const Notification = mongoose.model("Notification", notificationSchema);
