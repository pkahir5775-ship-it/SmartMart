import mongoose from "mongoose";

const supplierSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Supplier name is required"],
      trim: true,
      minlength: [2, "Supplier name must be at least 2 characters"],
      maxlength: [100, "Supplier name must not exceed 100 characters"]
    },
    companyName: {
      type: String,
      trim: true,
      maxlength: [120, "Company name must not exceed 120 characters"],
      default: ""
    },
    contactPerson: {
      type: String,
      required: [true, "Contact person is required"],
      trim: true,
      minlength: [2, "Contact person must be at least 2 characters"],
      maxlength: [80, "Contact person must not exceed 80 characters"]
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true
    },
    phone: {
      type: String,
      required: [true, "Phone number is required"],
      unique: true,
      trim: true
    },
    alternatePhone: {
      type: String,
      trim: true,
      default: ""
    },
    address: {
      type: String,
      trim: true,
      maxlength: [250, "Address must not exceed 250 characters"],
      default: ""
    },
    city: {
      type: String,
      trim: true,
      maxlength: [80, "City must not exceed 80 characters"],
      default: ""
    },
    state: {
      type: String,
      trim: true,
      maxlength: [80, "State must not exceed 80 characters"],
      default: ""
    },
    postalCode: {
      type: String,
      trim: true,
      maxlength: [20, "Postal code must not exceed 20 characters"],
      default: ""
    },
    gstin: {
      type: String,
      uppercase: true,
      trim: true,
      default: ""
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, "Notes must not exceed 500 characters"],
      default: ""
    },
    isActive: {
      type: Boolean,
      default: true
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

supplierSchema.index({ name: 1 });
supplierSchema.index({ isActive: 1, city: 1 });

// Compound index for search queries (name + companyName)
supplierSchema.index({ name: "text", companyName: "text" });

export const Supplier = mongoose.model("Supplier", supplierSchema);
