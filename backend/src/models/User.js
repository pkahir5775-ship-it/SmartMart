import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { env } from "../config/env.js";
import {
  ALL_ROLES,
  ALL_USER_STATUSES,
  ROLES,
  USER_STATUSES
} from "../constants/roles.js";

const userStatusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ALL_USER_STATUSES,
      required: true
    },
    changedAt: {
      type: Date,
      required: true,
      default: Date.now
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [80, "Name must not exceed 80 characters"]
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true
    },
    mobile: {
      type: String,
      unique: true,
      sparse: true,
      match: [/^[0-9]{10}$/, "Mobile number must be exactly 10 digits"]
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters"],
      select: false
    },
    role: {
      type: String,
      enum: {
        values: ALL_ROLES,
        message: "Role must be Admin, StoreManager, or Cashier"
      },
      required: [true, "Role is required"],
      default: ROLES.CASHIER
    },
    isActive: {
      type: Boolean,
      default: true
    },
    status: {
      type: String,
      enum: ALL_USER_STATUSES,
      default: USER_STATUSES.ACTIVE
    },
    statusHistory: {
      type: [userStatusHistorySchema],
      default: []
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.password;
        delete ret.__v;
        return ret;
      }
    },
    toObject: {
      transform: (_doc, ret) => {
        delete ret.password;
        delete ret.__v;
        return ret;
      }
    }
  }
);

userSchema.pre("save", async function hashPasswordIfModified() {
  if (!this.isModified("password")) {
    return;
  }

  this.password = await bcrypt.hash(this.password, env.bcryptSaltRounds);
});

userSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.index({ role: 1, status: 1, createdAt: -1 });

export const User = mongoose.model("User", userSchema);
