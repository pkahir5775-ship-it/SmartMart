import mongoose from "mongoose";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS
} from "../constants/expenses.js";

const expenseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
    },
    category: {
      type: String,
      required: true,
      enum: EXPENSE_CATEGORIES
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
      max: 999999999999.99
    },
    expenseDate: { type: Date, required: true },
    paymentMethod: {
      type: String,
      enum: EXPENSE_PAYMENT_METHODS,
      default: "cash"
    },
    paidTo: { type: String, trim: true, maxlength: 120, default: "" },
    referenceNumber: { type: String, trim: true, maxlength: 80, default: "" },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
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

expenseSchema.index({ expenseDate: -1, _id: -1 });
expenseSchema.index({ category: 1, expenseDate: -1 });

export const Expense = mongoose.model("Expense", expenseSchema);
