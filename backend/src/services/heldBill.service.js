import mongoose from "mongoose";
import { BATCH_STATUS } from "../constants/orderStatus.js";
import { ROLES } from "../constants/roles.js";
import { HELD_BILL_STATUS, HeldBill } from "../models/HeldBill.js";
import { InventoryBatch } from "../models/InventoryBatch.js";
import { GST_RATES, Product } from "../models/Product.js";
import { ApiError } from "../utils/ApiError.js";
import { generateSequenceNumber } from "../utils/sequenceGenerator.js";
import {
  calculateSaleAmounts,
  validateDiscountAuthorization
} from "./sales.service.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const toPublicHeldBill = (heldBill) => {
  const result =
    typeof heldBill?.toObject === "function"
      ? heldBill.toObject()
      : { ...heldBill };
  delete result.__v;
  return result;
};

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export const listHeldBills = async (heldBy) => {
  assertDbConnected();

  const heldBills = await HeldBill.find({
    heldBy,
    status: HELD_BILL_STATUS.HELD
  })
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  return heldBills.map(toPublicHeldBill);
};

export const createHeldBill = async ({
  items,
  discount,
  note = "",
  heldBy,
  role
}) => {
  assertDbConnected();
  validateDiscountAuthorization(discount, role);

  const productIds = items.map(
    (item) => new mongoose.Types.ObjectId(item.productId)
  );
  const products = await Product.find({ _id: { $in: productIds } }).lean();
  const productMap = new Map(
    products.map((product) => [product._id.toString().toLowerCase(), product])
  );

  for (const item of items) {
    const product = productMap.get(item.productId.toLowerCase());
    if (!product) {
      throw new ApiError(400, `Product '${item.productId}' does not exist.`);
    }
    if (product.isActive === false) {
      throw new ApiError(
        400,
        `Product '${product.name}' is inactive and cannot be held.`
      );
    }
  }

  const amounts = calculateSaleAmounts(products, items, discount);
  const holdNumber = await generateSequenceNumber("HOLD");

  const heldItems = amounts.items.map((item) => {
    const product = productMap.get(item.productId.toString().toLowerCase());
    return {
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      barcode: item.barcode || "",
      imageUrl: product?.imageUrl || "",
      unit: item.unit,
      quantity: item.quantity,
      unitSellingPrice: item.unitSellingPrice,
      taxRate: item.taxRate
    };
  });

  const heldBill = await HeldBill.create({
    holdNumber,
    heldBy,
    note: typeof note === "string" ? note.trim().slice(0, 120) : "",
    items: heldItems,
    discount: amounts.discount,
    subtotal: amounts.subtotal,
    totalDiscount: amounts.totalDiscount,
    taxTotal: amounts.taxTotal,
    estimatedTotal: amounts.totalAmount,
    status: HELD_BILL_STATUS.HELD
  });

  emitDashboardEvent(DASHBOARD_EVENTS.HELD_BILLS_CHANGED, heldBill._id);
  return toPublicHeldBill(heldBill);
};

const buildBatchMaps = (batches, now) => {
  const totalBatchStock = new Map();
  const sellableBatchStock = new Map();

  for (const batch of batches) {
    const quantity = Number(batch.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) continue;

    const key = batch.productId.toString().toLowerCase();
    totalBatchStock.set(key, (totalBatchStock.get(key) || 0) + quantity);

    const expiryTime = batch.expiryDate
      ? new Date(batch.expiryDate).getTime()
      : null;
    if (
      batch.status === BATCH_STATUS.ACTIVE &&
      (expiryTime === null || expiryTime > now)
    ) {
      sellableBatchStock.set(
        key,
        (sellableBatchStock.get(key) || 0) + quantity
      );
    }
  }

  return { totalBatchStock, sellableBatchStock };
};

export const resumeHeldBill = async ({ heldBillId, heldBy, role }) => {
  assertDbConnected();

  if (!mongoose.isValidObjectId(heldBillId)) {
    throw new ApiError(400, "Invalid held bill ID.");
  }

  const heldBill = await HeldBill.findOne({ _id: heldBillId, heldBy }).lean();
  if (!heldBill) {
    throw new ApiError(404, "Held bill not found.");
  }
  if (heldBill.status !== HELD_BILL_STATUS.HELD) {
    throw new ApiError(
      409,
      "This held bill has already been resumed or cancelled."
    );
  }

  const productIds = heldBill.items.map(
    (item) => new mongoose.Types.ObjectId(item.productId)
  );
  const [products, batches] = await Promise.all([
    Product.find({ _id: { $in: productIds } }).lean(),
    InventoryBatch.find({
      productId: { $in: productIds },
      quantity: { $gt: 0 }
    }).lean()
  ]);

  const productMap = new Map(
    products.map((product) => [product._id.toString().toLowerCase(), product])
  );
  const { totalBatchStock, sellableBatchStock } = buildBatchMaps(
    batches,
    Date.now()
  );

  const items = [];
  const removedItems = [];
  const warnings = [];

  for (const heldItem of heldBill.items) {
    const key = heldItem.productId.toString().toLowerCase();
    const product = productMap.get(key);

    if (
      !product ||
      product.isActive === false ||
      !Number.isFinite(product.sellingPrice) ||
      product.sellingPrice < 0 ||
      !GST_RATES.includes(product.gstRate)
    ) {
      removedItems.push({
        productId: heldItem.productId.toString(),
        productName: heldItem.productName,
        reason: !product
          ? "deleted"
          : product.isActive === false
            ? "inactive"
            : "invalid"
      });
      continue;
    }

    const recordedBatchStock = totalBatchStock.get(key) || 0;
    const totalStock = Number(product.totalStock);
    const inventoryConsistent =
      Number.isSafeInteger(totalStock) && recordedBatchStock === totalStock;
    const availableStock = sellableBatchStock.get(key) || 0;

    if (!inventoryConsistent) {
      warnings.push(
        `Inventory records for '${product.name}' need review before checkout.`
      );
    } else if (availableStock < 1) {
      warnings.push(`'${product.name}' is currently out of stock.`);
    } else if (heldItem.quantity > availableStock) {
      warnings.push(
        `Only ${availableStock} ${product.unit || "unit"} available for '${product.name}' (held quantity: ${heldItem.quantity}).`
      );
    }

    items.push({
      _id: product._id.toString(),
      productId: product._id.toString().toLowerCase(),
      name: product.name,
      sku: product.sku,
      barcode: product.barcode || "",
      imageUrl: product.imageUrl || "",
      unit: product.unit || "pcs",
      sellingPrice: Number(product.sellingPrice),
      gstRate: Number(product.gstRate) || 0,
      availableStock,
      totalStock: Number.isFinite(totalStock) ? totalStock : 0,
      isActive: true,
      inventoryConsistent,
      quantity: heldItem.quantity
    });
  }

  if (items.length === 0) {
    throw new ApiError(
      409,
      "All products in this held bill are unavailable or inactive. Cancel this held bill instead."
    );
  }

  let discount = null;
  if (
    heldBill.discount &&
    heldBill.discount.type !== "none" &&
    Number.isFinite(heldBill.discount.value) &&
    heldBill.discount.value > 0
  ) {
    if (![ROLES.ADMIN, ROLES.STORE_MANAGER].includes(role)) {
      warnings.push(
        "The saved discount was removed because your current role cannot apply sale discounts."
      );
    } else if (heldBill.discount.type === "percentage") {
      if (heldBill.discount.value <= 100) {
        discount = { type: "percentage", value: heldBill.discount.value };
      }
    } else if (heldBill.discount.type === "fixed") {
      const restoredSubtotal = round2(
        items.reduce(
          (sum, item) => sum + round2(item.sellingPrice * item.quantity),
          0
        )
      );
      if (heldBill.discount.value > restoredSubtotal) {
        warnings.push(
          "The saved fixed discount exceeded the remaining items subtotal and was removed."
        );
      } else {
        discount = { type: "fixed", value: heldBill.discount.value };
      }
    }
  }

  // Atomically claim the held bill so concurrent requests cannot resume it twice.
  const resumedBill = await HeldBill.findOneAndUpdate(
    { _id: heldBillId, heldBy, status: HELD_BILL_STATUS.HELD },
    { $set: { status: HELD_BILL_STATUS.RESUMED, resumedAt: new Date() } },
    { new: true }
  ).lean();

  if (!resumedBill) {
    throw new ApiError(
      409,
      "This held bill has already been resumed or cancelled."
    );
  }

  emitDashboardEvent(DASHBOARD_EVENTS.HELD_BILLS_CHANGED, resumedBill._id);
  return {
    heldBill: toPublicHeldBill(resumedBill),
    items,
    discount,
    removedItems,
    warnings
  };
};

export const cancelHeldBill = async ({ heldBillId, heldBy }) => {
  assertDbConnected();

  if (!mongoose.isValidObjectId(heldBillId)) {
    throw new ApiError(400, "Invalid held bill ID.");
  }

  const cancelled = await HeldBill.findOneAndUpdate(
    { _id: heldBillId, heldBy, status: HELD_BILL_STATUS.HELD },
    { $set: { status: HELD_BILL_STATUS.CANCELLED, cancelledAt: new Date() } },
    { new: true }
  ).lean();

  if (!cancelled) {
    const existing = await HeldBill.findOne({
      _id: heldBillId,
      heldBy
    }).lean();
    if (existing) {
      throw new ApiError(
        409,
        "This held bill has already been resumed or cancelled."
      );
    }
    throw new ApiError(404, "Held bill not found.");
  }

  emitDashboardEvent(DASHBOARD_EVENTS.HELD_BILLS_CHANGED, cancelled._id);
  return toPublicHeldBill(cancelled);
};
