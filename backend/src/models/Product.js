import mongoose from "mongoose";

export const GST_RATES = Object.freeze([0, 5, 12, 18, 28]);
export const PRODUCT_UNITS = Object.freeze([
  "pcs",
  "kg",
  "g",
  "l",
  "ml",
  "pack",
  "box",
  "dozen"
]);

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
      minlength: [2, "Product name must be at least 2 characters"],
      maxlength: [120, "Product name must not exceed 120 characters"]
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, "Description must not exceed 1000 characters"],
      default: ""
    },
    sku: {
      type: String,
      required: [true, "SKU is required"],
      unique: true,
      uppercase: true,
      trim: true
    },
    barcode: {
      type: String,
      unique: true,
      sparse: true,
      trim: true
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: [true, "Category is required"]
    },
    brand: {
      type: String,
      trim: true,
      maxlength: [80, "Brand must not exceed 80 characters"],
      default: ""
    },
    costPrice: {
      type: Number,
      required: [true, "Cost price is required"],
      min: [0, "Cost price cannot be negative"]
    },
    sellingPrice: {
      type: Number,
      required: [true, "Selling price is required"],
      min: [0, "Selling price cannot be negative"]
    },
    gstRate: {
      type: Number,
      required: [true, "GST rate is required"],
      enum: {
        values: GST_RATES,
        message: "GST rate must be 0, 5, 12, 18, or 28"
      },
      default: 0
    },
    unit: {
      type: String,
      required: [true, "Unit is required"],
      enum: {
        values: PRODUCT_UNITS,
        message: "Invalid product unit"
      },
      default: "pcs"
    },
    imageUrl: {
      type: String,
      trim: true,
      default: ""
    },
    cloudinaryPublicId: {
      type: String,
      trim: true,
      maxlength: [255, "Cloudinary public ID must not exceed 255 characters"],
      default: ""
    },
    seedKey: {
      type: String,
      trim: true,
      select: false
    },
    seedState: {
      type: String,
      enum: ["pending", "complete"],
      select: false
    },
    minStockLevel: {
      type: Number,
      required: [true, "Minimum stock threshold is required"],
      min: [0, "Minimum stock threshold cannot be negative"],
      default: 10
    },
    totalStock: {
      type: Number,
      min: [0, "Total stock cannot be negative"],
      default: 0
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
        delete ret.seedKey;
        delete ret.seedState;
        return ret;
      }
    },
    toObject: {
      transform: (_doc, ret) => {
        delete ret.__v;
        delete ret.seedKey;
        delete ret.seedState;
        return ret;
      }
    }
  }
);

productSchema.index({ categoryId: 1, isActive: 1 });
productSchema.index({ sellingPrice: 1 });
productSchema.index({ name: 1 });
productSchema.index({ seedKey: 1 }, { unique: true, sparse: true });

// Compound index for inventory list queries (category + active + stock status)
productSchema.index({ categoryId: 1, isActive: 1, totalStock: 1 });
productSchema.index({ isActive: 1, totalStock: 1, minStockLevel: 1 });

export const Product = mongoose.model("Product", productSchema);
