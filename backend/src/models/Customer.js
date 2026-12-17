import mongoose from "mongoose";

const customerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
    },
    mobile: {
      type: String,
      required: true,
      trim: true,
      match: /^[0-9]{10}$/
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 254,
      default: ""
    },
    address: {
      type: String,
      trim: true,
      maxlength: 250,
      default: ""
    },
    loyaltyPointsBalance: {
      type: Number,
      default: 0,
      validate: Number.isSafeInteger
    },
    loyaltyPointsEarnedTotal: { type: Number, min: 0, default: 0 },
    loyaltyPointsRedeemedTotal: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
    createdBy: {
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

customerSchema.index({ mobile: 1 }, { unique: true });
customerSchema.index({ name: 1 });
customerSchema.index({ isActive: 1, name: 1 });

export const Customer = mongoose.model("Customer", customerSchema);
