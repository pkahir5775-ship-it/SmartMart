import mongoose from "mongoose";

const paymentWebhookEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true, trim: true },
    eventType: { type: String, required: true, trim: true },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: "Payment", default: null },
    status: {
      type: String,
      enum: ["processing", "processed", "failed"],
      required: true,
      default: "processing"
    },
    attempts: { type: Number, min: 1, default: 1 },
    processedAt: { type: Date, default: null },
    failureReason: { type: String, trim: true, maxlength: 300, default: "" }
  },
  { timestamps: true }
);

export const PaymentWebhookEvent = mongoose.model(
  "PaymentWebhookEvent",
  paymentWebhookEventSchema
);
