import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { BATCH_STATUS, PAYMENT_STATUS } from "../constants/orderStatus.js";
import { SALE_STATUS, TAX_TYPES } from "../constants/sales.js";
import { ROLES } from "../constants/roles.js";
import { Customer } from "../models/Customer.js";
import { InventoryBatch } from "../models/InventoryBatch.js";
import { GST_RATES, Product } from "../models/Product.js";
import { Sale } from "../models/Sale.js";
import { Payment } from "../models/Payment.js";
import { CouponRedemption } from "../models/CouponRedemption.js";
import {
  calculateEarnedPoints,
  getLoyaltySettings,
  getMaximumRedeemablePoints,
  recordLoyaltyTransaction
} from "./loyalty.service.js";
import { createCustomer } from "./customer.service.js";
import {
  claimCouponUsage,
  getAvailableCouponsForAmounts,
  validateCouponForAmounts
} from "./coupon.service.js";
import { STOCK_MOVEMENT_TYPES } from "../constants/stockTypes.js";
import { ApiError } from "../utils/ApiError.js";
import { generateSequenceNumber } from "../utils/sequenceGenerator.js";
import { deductStockFromBatches } from "./inventory.service.js";
import { recordStockMovement } from "./stockMovement.service.js";
import { buildAuditChanges, recordAuditLog } from "./auditLog.service.js";
import {
  createNotificationEvent,
  emitNotifications
} from "./notification.service.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";

const round2 = (value) => {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  if (!Number.isFinite(rounded) || !Number.isSafeInteger(Math.round(rounded * 100))) {
    throw new ApiError(400, "Sale amount exceeds the supported currency range.");
  }
  return rounded;
};
const idempotencyKeyPattern = /^[A-Za-z0-9._:-]{8,128}$/;

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isTransactionUnavailable = (error) => {
  const message = error?.message || "";
  return (
    error?.code === 20 ||
    message.includes("Transaction numbers are only allowed on a replica set") ||
    message.includes("does not support transactions") ||
    message.includes("Transaction support is not available")
  );
};

const toPublicSale = (sale) => {
  const result = typeof sale?.toObject === "function" ? sale.toObject() : { ...sale };
  delete result.idempotencyKey;
  delete result.requestFingerprint;
  delete result.__v;
  result.items = (result.items || []).map((item) => {
    const publicItem = { ...item };
    delete publicItem.costOfGoodsSold;
    return publicItem;
  });
  return result;
};

const findSaleByIdempotencyKey = async (soldBy, idempotencyKey, session = null) => {
  let query = Sale.findOne(
    { soldBy, idempotencyKey },
    null,
    session ? { session } : undefined
  );
  if (typeof query.select === "function") {
    query = query.select("+requestFingerprint +idempotencyKey");
  }
  return query.lean();
};

const normalizeCheckoutMetadata = ({
  customerId = "",
  customerName = "",
  customerMobile = "",
  redeemPoints = 0,
  notes = ""
} = {}) => ({
  customerId:
    typeof customerId === "string" && customerId.trim()
      ? customerId.trim().toLowerCase()
      : "",
  customerName:
    typeof customerName === "string" && customerName.trim()
      ? customerName.trim().slice(0, 120)
      : "Walk-in Customer",
  customerMobile:
    typeof customerMobile === "string" ? customerMobile.trim().slice(0, 15) : "",
  redeemPoints,
  notes: typeof notes === "string" ? notes.trim().slice(0, 500) : ""
});

const fingerprintRequest = (
  items,
  discount,
  couponCode,
  metadata,
  paymentMethod = "",
  paymentReference = ""
) => {
  const request = {
    items: items.map(({ productId, quantity }) => ({ productId, quantity })),
    discount: discount || null,
    ...metadata
  };
  if (couponCode) request.couponCode = couponCode;
  if (paymentMethod) request.paymentMethod = paymentMethod;
  if (paymentReference) request.paymentReference = paymentReference;
  return createHash("sha256").update(JSON.stringify(request)).digest("hex");
};

export const calculateTaxBreakdown = ({
  taxableAmount,
  gstRate,
  taxType = TAX_TYPES.UNCONFIGURED
}) => {
  if (!Number.isFinite(taxableAmount) || taxableAmount < 0) {
    throw new ApiError(400, "Taxable amount must be a non-negative number.");
  }
  if (!GST_RATES.includes(gstRate)) {
    throw new ApiError(400, "Product GST rate is invalid.");
  }
  if (!Object.values(TAX_TYPES).includes(taxType)) {
    throw new ApiError(400, "Tax jurisdiction type is invalid.");
  }

  const totalTax = round2((taxableAmount * gstRate) / 100);
  if (taxType === TAX_TYPES.UNCONFIGURED) {
    return {
      taxType,
      cgstAmount: null,
      sgstAmount: null,
      igstAmount: null,
      totalTax
    };
  }
  if (taxType === TAX_TYPES.INTRASTATE) {
    const cgstAmount = round2(totalTax / 2);
    return {
      taxType,
      cgstAmount,
      sgstAmount: round2(totalTax - cgstAmount),
      igstAmount: null,
      totalTax
    };
  }
  return {
    taxType,
    cgstAmount: null,
    sgstAmount: null,
    igstAmount: totalTax,
    totalTax
  };
};

export const calculateSaleAmounts = (
  products,
  requestItems,
  discount = null,
  taxType = TAX_TYPES.UNCONFIGURED,
  coupon = null
) => {
  const productMap = new Map(
    products.map((product) => [product._id.toString().toLowerCase(), product])
  );
  const lines = requestItems.map(({ productId, quantity }) => {
    const product = productMap.get(productId.toString().toLowerCase());
    if (!product) {
      throw new ApiError(400, `Product '${productId}' does not exist.`);
    }
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      throw new ApiError(400, `Quantity for '${product.name}' must be a positive whole number.`);
    }
    if (
      !Number.isFinite(product.sellingPrice) ||
      product.sellingPrice < 0 ||
      !GST_RATES.includes(product.gstRate)
    ) {
      throw new ApiError(400, `Product '${product.name}' has invalid pricing or tax data.`);
    }

    const lineSubtotal = round2(product.sellingPrice * quantity);
    if (!Number.isFinite(lineSubtotal)) {
      throw new ApiError(400, `Sale amount for '${product.name}' is too large.`);
    }

    return {
      product,
      quantity,
      lineSubtotal
    };
  });

  const subtotal = round2(lines.reduce((sum, line) => sum + line.lineSubtotal, 0));
  let discountAmount = 0;
  let discountType = "none";
  let discountValue = 0;

  if (discount) {
    discountType = discount.type;
    discountValue = discount.value;
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      throw new ApiError(400, "Discount value must be positive.");
    }
    if (discountType === "percentage" && discountValue <= 100) {
      discountAmount = round2((subtotal * discountValue) / 100);
    } else if (discountType === "fixed" && discountValue <= subtotal) {
      discountAmount = round2(discountValue);
    } else {
      throw new ApiError(400, "Discount exceeds the applicable sale amount.");
    }
  }

  const eligibleSubtotal = round2(subtotal - discountAmount);
  const couponDiscountAmount = coupon?.discountAmount ?? 0;
  if (
    !Number.isFinite(couponDiscountAmount) ||
    couponDiscountAmount < 0 ||
    couponDiscountAmount > eligibleSubtotal
  ) {
    throw new ApiError(400, "Coupon discount exceeds the eligible sale amount.");
  }

  let allocatedDiscount = 0;
  let allocatedCouponDiscount = 0;
  let taxTotal = 0;
  let taxableAmount = 0;
  const taxGroups = new Map();
  const saleItems = lines.map((line, index) => {
    let manualLineDiscount = 0;
    if (subtotal > 0 && discountAmount > 0) {
      const remainingDiscount = round2(discountAmount - allocatedDiscount);
      manualLineDiscount =
        index === lines.length - 1
          ? remainingDiscount
          : Math.min(
              remainingDiscount,
              round2((discountAmount * line.lineSubtotal) / subtotal)
            );
      manualLineDiscount = Math.max(
        0,
        Math.min(line.lineSubtotal, manualLineDiscount)
      );
      allocatedDiscount = round2(allocatedDiscount + manualLineDiscount);
    }

    const lineEligibleAmount = round2(line.lineSubtotal - manualLineDiscount);
    let lineCouponDiscount = 0;
    if (eligibleSubtotal > 0 && couponDiscountAmount > 0) {
      const remainingCouponDiscount = round2(
        couponDiscountAmount - allocatedCouponDiscount
      );
      lineCouponDiscount =
        index === lines.length - 1
          ? remainingCouponDiscount
          : Math.min(
              remainingCouponDiscount,
              round2(
                (couponDiscountAmount * lineEligibleAmount) / eligibleSubtotal
              )
            );
      lineCouponDiscount = Math.max(
        0,
        Math.min(lineEligibleAmount, lineCouponDiscount)
      );
      allocatedCouponDiscount = round2(
        allocatedCouponDiscount + lineCouponDiscount
      );
    }

    const lineDiscount = round2(manualLineDiscount + lineCouponDiscount);
    const lineTaxableAmount = round2(line.lineSubtotal - lineDiscount);
    const taxBreakdown = calculateTaxBreakdown({
      taxableAmount: lineTaxableAmount,
      gstRate: line.product.gstRate,
      taxType
    });
    const lineTotal = round2(lineTaxableAmount + taxBreakdown.totalTax);
    taxableAmount = round2(taxableAmount + lineTaxableAmount);
    taxTotal = round2(taxTotal + taxBreakdown.totalTax);

    const rate = line.product.gstRate;
    const group = taxGroups.get(rate) || {
      taxRate: rate,
      taxableAmount: 0,
      cgstAmount: taxType === TAX_TYPES.UNCONFIGURED || taxType === TAX_TYPES.INTERSTATE ? null : 0,
      sgstAmount: taxType === TAX_TYPES.UNCONFIGURED || taxType === TAX_TYPES.INTERSTATE ? null : 0,
      igstAmount: taxType === TAX_TYPES.UNCONFIGURED || taxType === TAX_TYPES.INTRASTATE ? null : 0,
      totalTax: 0
    };
    group.taxableAmount = round2(group.taxableAmount + lineTaxableAmount);
    group.totalTax = round2(group.totalTax + taxBreakdown.totalTax);
    if (group.cgstAmount !== null) {
      group.cgstAmount = round2(group.cgstAmount + taxBreakdown.cgstAmount);
      group.sgstAmount = round2(group.sgstAmount + taxBreakdown.sgstAmount);
    }
    if (group.igstAmount !== null) {
      group.igstAmount = round2(group.igstAmount + taxBreakdown.igstAmount);
    }
    taxGroups.set(rate, group);

    return {
      productId: line.product._id,
      productName: line.product.name,
      sku: line.product.sku,
      barcode: line.product.barcode || "",
      unit: line.product.unit,
      quantity: line.quantity,
      unitSellingPrice: line.product.sellingPrice,
      taxRate: rate,
      lineSubtotal: line.lineSubtotal,
      lineDiscount,
      taxableAmount: lineTaxableAmount,
      taxBreakdown,
      lineTotal
    };
  });

  return {
    items: saleItems,
    subtotal,
    discount: { type: discountType, value: discountValue, amount: discountAmount },
    coupon: coupon
      ? {
          couponId: coupon.couponId,
          code: coupon.code,
          description: coupon.description || "",
          discountType: coupon.discountType,
          discountValue: coupon.discountValue,
          discountAmount: couponDiscountAmount
        }
      : null,
    couponDiscountAmount,
    totalDiscount: round2(discountAmount + couponDiscountAmount),
    taxableAmount,
    taxBreakdown: [...taxGroups.values()].map(({ taxRate, ...tax }) => ({
      taxRate,
      taxableAmount: tax.taxableAmount,
      taxBreakdown: {
        taxType,
        cgstAmount: tax.cgstAmount,
        sgstAmount: tax.sgstAmount,
        igstAmount: tax.igstAmount,
        totalTax: tax.totalTax
      }
    })),
    taxTotal,
    totalAmount: round2(taxableAmount + taxTotal)
  };
};

export const getSales = async ({
  search = "",
  dateFrom = "",
  dateTo = "",
  page = 1,
  limit = 20
} = {}) => {
  assertDbConnected();

  const filter = {};
  if (search) {
    filter.saleNumber = new RegExp(escapeRegex(search), "i");
  }
  if (dateFrom || dateTo) {
    filter.saleDate = {};
    if (dateFrom) {
      filter.saleDate.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
    }
    if (dateTo) {
      const exclusiveEnd = new Date(`${dateTo}T00:00:00.000Z`);
      exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
      filter.saleDate.$lt = exclusiveEnd;
    }
  }

  const skip = (page - 1) * limit;
  const [sales, total] = await Promise.all([
    Sale.find(filter)
      .select("saleNumber saleDate soldBy customerName items.quantity subtotal discount coupon totalDiscount taxTotal totalAmount loyaltyEarnedPoints loyaltyRedeemedPoints loyaltyRedeemedAmount status")
      .populate("soldBy", "name role")
      .sort({ saleDate: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Sale.countDocuments(filter)
  ]);

  return {
    sales,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const getSaleById = async (saleId) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(saleId)) {
    throw new ApiError(400, "Invalid sale ID.");
  }

  const sale = await Sale.findById(saleId)
    .select(
      "saleNumber saleDate soldBy customerName customerMobile notes items subtotal discount coupon couponDiscountAmount totalDiscount taxableAmount taxBreakdown taxTotal totalAmount loyaltyTotalBeforeRedemption loyaltyEarnedPoints loyaltyRedeemedPoints loyaltyRedeemedAmount status paymentStatus payments createdAt"
    )
    .populate("soldBy", "name role")
    .lean();
  if (!sale) {
    throw new ApiError(404, "Sale not found.");
  }
  return sale;
};

export const validateDiscountAuthorization = (discount, role) => {
  if (
    discount &&
    ![ROLES.ADMIN, ROLES.STORE_MANAGER].includes(role)
  ) {
    throw new ApiError(403, "Only Admin or StoreManager can apply a sale discount.");
  }
};

const getValidatedCartAmounts = async ({ items, discount = null, role }) => {
  assertDbConnected();
  validateDiscountAuthorization(discount, role);
  const productIds = items.map((item) => new mongoose.Types.ObjectId(item.productId));
  const products = await Product.find({ _id: { $in: productIds } }).lean();
  const productsById = new Map(
    products.map((product) => [product._id.toString().toLowerCase(), product])
  );
  for (const item of items) {
    const product = productsById.get(item.productId.toLowerCase());
    if (!product) throw new ApiError(400, `Product '${item.productId}' does not exist.`);
    if (!product.isActive) {
      throw new ApiError(400, `Product '${product.name}' is inactive and cannot be sold.`);
    }
  }
  const baseAmounts = calculateSaleAmounts(products, items, discount);
  return baseAmounts;
};

export const getAvailableCouponsForCart = async ({
  items,
  discount = null,
  role,
  now = new Date()
}) => {
  const baseAmounts = await getValidatedCartAmounts({ items, discount, role });
  const eligibleAmount = round2(
    baseAmounts.subtotal - baseAmounts.discount.amount
  );
  const coupons = await getAvailableCouponsForAmounts({
    subtotal: baseAmounts.subtotal,
    eligibleAmount,
    now
  });
  return {
    coupons,
    subtotal: baseAmounts.subtotal,
    manualDiscountAmount: baseAmounts.discount.amount,
    eligibleAmount
  };
};

export const previewCoupon = async ({ code, items, discount = null, role }) => {
  const baseAmounts = await getValidatedCartAmounts({ items, discount, role });
  const result = await validateCouponForAmounts({
    code,
    subtotal: baseAmounts.subtotal,
    eligibleAmount: round2(baseAmounts.subtotal - baseAmounts.discount.amount)
  });
  return {
    coupon: {
      code: result.coupon.code,
      description: result.coupon.description || "",
      discountType: result.coupon.discountType,
      discountValue: result.coupon.discountValue
    },
    subtotal: baseAmounts.subtotal,
    manualDiscountAmount: baseAmounts.discount.amount,
    eligibleAmount: result.eligibleAmount,
    couponDiscountAmount: result.discountAmount,
    totalDiscount: round2(baseAmounts.discount.amount + result.discountAmount)
  };
};

export const getCheckoutQuote = async ({
  items,
  discount = null,
  couponCode = "",
  customerName = "",
  customerMobile = "",
  customerId = "",
  redeemPoints = 0,
  notes = "",
  role
}) => {
  const metadata = normalizeCheckoutMetadata({
    customerId,
    customerName,
    customerMobile,
    redeemPoints,
    notes
  });
  const baseAmounts = await getValidatedCartAmounts({ items, discount, role });
  const products = await Product.find({
    _id: { $in: items.map((item) => new mongoose.Types.ObjectId(item.productId)) }
  }).lean();
  const normalizedCouponCode =
    typeof couponCode === "string" && couponCode.trim()
      ? couponCode.trim().toUpperCase()
      : "";
  let couponSnapshot = null;
  if (normalizedCouponCode) {
    const claimed = await validateCouponForAmounts({
      code: normalizedCouponCode,
      subtotal: baseAmounts.subtotal,
      eligibleAmount: round2(baseAmounts.subtotal - baseAmounts.discount.amount)
    });
    couponSnapshot = { discountAmount: claimed.discountAmount };
  }
  const saleAmounts = couponSnapshot
    ? calculateSaleAmounts(
        products,
        items,
        discount,
        TAX_TYPES.UNCONFIGURED,
        couponSnapshot
      )
    : baseAmounts;

  let selectedCustomer = null;
  if (metadata.customerId) {
    selectedCustomer = await Customer.findOne({
      _id: metadata.customerId,
      isActive: true
    }).lean();
    if (!selectedCustomer) {
      throw new ApiError(409, "Selected customer is no longer active.");
    }
  }
  if (!selectedCustomer && metadata.redeemPoints > 0) {
    throw new ApiError(400, "A saved customer is required to redeem loyalty points.");
  }

  const loyaltySettings = selectedCustomer ? await getLoyaltySettings() : null;
  const loyaltyRedeemedAmount = loyaltySettings
    ? round2(metadata.redeemPoints * loyaltySettings.redemptionValuePerPoint)
    : 0;
  if (metadata.redeemPoints > 0) {
    const balance = Number(selectedCustomer.loyaltyPointsBalance) || 0;
    if (metadata.redeemPoints > balance) {
      throw new ApiError(409, "Customer does not have enough loyalty points.");
    }
    if (
      metadata.redeemPoints >
      getMaximumRedeemablePoints(
        saleAmounts.totalAmount,
        balance,
        loyaltySettings
      )
    ) {
      throw new ApiError(400, "Loyalty redemption cannot exceed the payable amount.");
    }
  }

  const amount = round2(saleAmounts.totalAmount - loyaltyRedeemedAmount);
  return {
    amount,
    amountPaise: Math.round(amount * 100),
    currency: "INR",
    checkoutSnapshot: {
      items: items.map(({ productId, quantity }) => ({
        productId: productId.toLowerCase(),
        quantity
      })),
      discount: discount || undefined,
      couponCode: normalizedCouponCode,
      customerId: metadata.customerId,
      customerName,
      customerMobile,
      redeemPoints: metadata.redeemPoints,
      notes: metadata.notes
    }
  };
};

const executeCheckout = async ({
  items,
  discount,
  couponCode,
  metadata,
  soldBy,
  auditActor,
  role,
  persistCustomer,
  idempotencyKey,
  requestFingerprintValue,
  paymentMethod,
  internalPaymentId,
  gatewayPaymentId,
  gatewayMethod,
  expectedAmountPaise,
  session
}) => {
  const existingSale = await findSaleByIdempotencyKey(soldBy, idempotencyKey, session);
  if (existingSale) {
    if (existingSale.requestFingerprint !== requestFingerprintValue) {
      throw new ApiError(
        409,
        "This checkout identifier was already used with different cart data."
      );
    }
    return { sale: toPublicSale(existingSale), idempotentReplay: true };
  }

  let customerName = metadata.customerName;
  let customerMobile = metadata.customerMobile;
  let selectedCustomer = null;
  let customerCreated = false;
  if (metadata.customerId) {
    if (!mongoose.isValidObjectId(metadata.customerId)) {
      throw new ApiError(400, "Selected customer ID is invalid.");
    }
    selectedCustomer = await Customer.findOne(
      { _id: metadata.customerId, isActive: true },
      null,
      session ? { session } : undefined
    ).lean();
    if (!selectedCustomer) {
      throw new ApiError(409, "Selected customer is no longer active.");
    }
    customerName = selectedCustomer.name;
    customerMobile = selectedCustomer.mobile;
  } else if (persistCustomer) {
    const customerByMobile = await Customer.findOne(
      { mobile: metadata.customerMobile },
      null,
      session ? { session } : undefined
    ).lean();
    if (customerByMobile) {
      if (!customerByMobile.isActive) {
        throw new ApiError(409, "A customer with this mobile number is inactive.");
      }
      selectedCustomer = customerByMobile;
    } else {
      selectedCustomer = await createCustomer(
        {
          name: metadata.customerName,
          mobile: metadata.customerMobile
        },
        soldBy,
        { session, emitEvent: false }
      );
      customerCreated = true;
    }
    customerName = selectedCustomer.name;
    customerMobile = selectedCustomer.mobile;
  }
  if (!selectedCustomer && metadata.redeemPoints > 0) {
    throw new ApiError(400, "A saved customer is required to redeem loyalty points.");
  }

  validateDiscountAuthorization(discount, role);

  const productIds = items.map((item) => new mongoose.Types.ObjectId(item.productId));
  const findOptions = session ? { session } : undefined;
  const products = await Product.find(
    { _id: { $in: productIds } },
    null,
    findOptions
  ).lean();
  const productMap = new Map(
    products.map((product) => [product._id.toString().toLowerCase(), product])
  );
  const notifications = [];

  for (const item of items) {
    const product = productMap.get(item.productId.toLowerCase());
    if (!product) {
      throw new ApiError(400, `Product '${item.productId}' does not exist.`);
    }
    if (!product.isActive) {
      throw new ApiError(400, `Product '${product.name}' is inactive and cannot be sold.`);
    }
    if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
      throw new ApiError(400, `Quantity for '${product.name}' must be a positive whole number.`);
    }
    if (!Number.isSafeInteger(product.totalStock) || product.totalStock < 0) {
      throw new ApiError(409, `Stock data for '${product.name}' requires reconciliation.`);
    }
    if (product.totalStock < item.quantity) {
      throw new ApiError(
        400,
        `Insufficient stock for '${product.name}'. Requested ${item.quantity}, available ${product.totalStock}.`
      );
    }
  }

  const batches = await InventoryBatch.find(
    { productId: { $in: productIds }, quantity: { $gt: 0 } },
    null,
    findOptions
  ).lean();
  const batchStock = new Map();
  const sellableBatchStock = new Map();
  const stockCheckTime = new Date();
  for (const batch of batches) {
    const productId = batch.productId.toString();
    batchStock.set(productId, (batchStock.get(productId) || 0) + batch.quantity);
    if (
      batch.status === BATCH_STATUS.ACTIVE &&
      (!batch.expiryDate || new Date(batch.expiryDate) > stockCheckTime)
    ) {
      sellableBatchStock.set(
        productId,
        (sellableBatchStock.get(productId) || 0) + batch.quantity
      );
    }
  }
  for (const item of items) {
    const product = productMap.get(item.productId.toLowerCase());
    const productKey = item.productId.toLowerCase();
    const totalBatchStock = batchStock.get(productKey) || 0;
    const availableBatchStock = sellableBatchStock.get(productKey) || 0;
    if (totalBatchStock !== product.totalStock) {
      throw new ApiError(
        409,
        `Inventory batches for '${product.name}' do not match product stock. Reconcile inventory before checkout.`
      );
    }
    if (availableBatchStock < item.quantity) {
      throw new ApiError(
        400,
        `Insufficient unexpired batch stock for '${product.name}'. Requested ${item.quantity}, available ${availableBatchStock}.`
      );
    }
  }

  const baseAmounts = calculateSaleAmounts(products, items, discount);
  let couponSnapshot = null;
  if (couponCode) {
    const claimed = await claimCouponUsage({
      code: couponCode,
      subtotal: baseAmounts.subtotal,
      eligibleAmount: round2(baseAmounts.subtotal - baseAmounts.discount.amount),
      session
    });
    couponSnapshot = {
      couponId: claimed.coupon._id,
      code: claimed.coupon.code,
      description: claimed.coupon.description,
      discountType: claimed.coupon.discountType,
      discountValue: claimed.coupon.discountValue,
      discountAmount: claimed.discountAmount
    };
  }
  const saleAmounts = couponSnapshot
    ? calculateSaleAmounts(
        products,
        items,
        discount,
        TAX_TYPES.UNCONFIGURED,
        couponSnapshot
      )
    : baseAmounts;
  const loyaltySettings = selectedCustomer
    ? await getLoyaltySettings(session)
    : null;
  const loyaltyTotalBeforeRedemption = saleAmounts.totalAmount;
  const loyaltyRedeemedPoints = metadata.redeemPoints;
  const loyaltyRedeemedAmount = loyaltySettings
    ? round2(loyaltyRedeemedPoints * loyaltySettings.redemptionValuePerPoint)
    : 0;
  if (loyaltyRedeemedPoints > 0) {
    const balance = Number(selectedCustomer.loyaltyPointsBalance) || 0;
    if (loyaltyRedeemedPoints > balance) {
      throw new ApiError(409, "Customer does not have enough loyalty points.");
    }
    if (
      loyaltyRedeemedPoints >
      getMaximumRedeemablePoints(
        loyaltyTotalBeforeRedemption,
        balance,
        loyaltySettings
      )
    ) {
      throw new ApiError(400, "Loyalty redemption cannot exceed the payable amount.");
    }
  }
  const loyaltyEarnedPoints = loyaltySettings
    ? calculateEarnedPoints(saleAmounts.taxableAmount, loyaltySettings)
    : 0;
  const saleTotalAmount = round2(
    loyaltyTotalBeforeRedemption - loyaltyRedeemedAmount
  );
  const saleAmountPaise = Math.round(saleTotalAmount * 100);
  if (
    Number.isSafeInteger(expectedAmountPaise) &&
    saleAmountPaise !== expectedAmountPaise
  ) {
    throw new ApiError(
      409,
      "The payable amount changed after payment. No sale or inventory change was processed."
    );
  }
  const paymentRecords = paymentMethod
    ? [
        {
          mode: paymentMethod,
          amount: saleTotalAmount,
          reference: gatewayPaymentId || "",
          receivedAt: new Date(),
          receivedBy: soldBy
        }
      ]
    : [];
  const saleNumber = await generateSequenceNumber("SALE", session);
  const saleDate = new Date();
  const saleId = new mongoose.Types.ObjectId();
  const batchDeductions = [];
  for (const [itemIndex, item] of items.entries()) {
    const product = productMap.get(item.productId.toLowerCase());
    const deductions = await deductStockFromBatches(
      { productId: product._id, quantity: item.quantity },
      session
    );
    batchDeductions.push(deductions);
    const hasKnownCost =
      deductions.length > 0 &&
      deductions.every(
        ({ purchasePrice }) =>
          Number.isFinite(Number(purchasePrice)) && Number(purchasePrice) > 0
      );
    saleAmounts.items[itemIndex].costOfGoodsSold = hasKnownCost
      ? round2(
          deductions.reduce(
            (total, deduction) =>
              total +
              Number(deduction.purchasePrice) * deduction.quantity,
            0
          )
        )
      : null;
  }
  const [sale] = await Sale.create(
    [
      {
        _id: saleId,
        ...saleAmounts,
        totalAmount: saleTotalAmount,
        saleNumber,
        saleDate,
        soldBy,
        customerId: selectedCustomer?._id || null,
        customerName,
        customerMobile,
        loyaltyTotalBeforeRedemption,
        loyaltyEarnedPoints,
        loyaltyRedeemedPoints,
        loyaltyRedeemedAmount,
        notes: metadata.notes,
        status: SALE_STATUS.COMPLETED,
        paymentStatus: paymentMethod ? PAYMENT_STATUS.PAID : PAYMENT_STATUS.UNPAID,
        payments: paymentRecords,
        idempotencyKey,
        requestFingerprint: requestFingerprintValue
      }
    ],
    session ? { session } : undefined
  );

  if (paymentMethod === "cash") {
    await Payment.create(
      [
        {
          internalOrderId: `CASH${sale._id}`,
          saleId: sale._id,
          createdBy: soldBy,
          actorName: auditActor?.name || "Staff",
          actorRole: role,
          paymentMethod: "cash",
          amount: saleTotalAmount,
          amountPaise: saleAmountPaise,
          currency: "INR",
          status: "captured",
          idempotencyKey,
          requestFingerprint: requestFingerprintValue,
          checkoutSnapshot: {
            items,
            discount: discount || undefined,
            couponCode,
            ...metadata
          },
          verifiedAt: saleDate
        }
      ],
      session ? { session, ordered: true } : { ordered: true }
    );
  } else if (paymentMethod === "razorpay") {
    const updatedPayment = await Payment.findOneAndUpdate(
      {
        _id: internalPaymentId,
        createdBy: soldBy,
        status: "captured",
        razorpayPaymentId: gatewayPaymentId,
        amountPaise: expectedAmountPaise
      },
      {
        $set: {
          saleId: sale._id,
          gatewayMethod: gatewayMethod || "",
          verifiedAt: saleDate
        },
        $unset: {
          reconciliationLeaseUntil: "",
          nextReconciliationAt: ""
        }
      },
      { session, new: true }
    );
    if (!updatedPayment) {
      throw new ApiError(409, "The verified payment is no longer available for checkout.");
    }
  }

  if (couponSnapshot) {
    await CouponRedemption.create(
      [
        {
          couponId: couponSnapshot.couponId,
          couponCode: couponSnapshot.code,
          saleId: sale._id,
          saleNumber,
          subtotal: saleAmounts.subtotal,
          discountAmount: couponSnapshot.discountAmount,
          customerId: selectedCustomer?._id || null,
          customerName,
          cashierId: soldBy,
          cashierName: auditActor?.name || "Cashier",
          redeemedAt: saleDate
        }
      ],
      session ? { session, ordered: true } : { ordered: true }
    );
  }

  if (loyaltyRedeemedPoints > 0) {
    await recordLoyaltyTransaction({
      customerId: selectedCustomer._id,
      points: -loyaltyRedeemedPoints,
      type: "redeemed",
      sourceType: "checkout",
      sourceId: saleId.toString(),
      sourceNumber: saleNumber,
      reason: `Redeemed on sale ${saleNumber}`,
      createdBy: soldBy,
      redeemedTotalDelta: loyaltyRedeemedPoints,
      auditActor,
      session
    });
  }
  if (loyaltyEarnedPoints > 0) {
    await recordLoyaltyTransaction({
      customerId: selectedCustomer._id,
      points: loyaltyEarnedPoints,
      type: "earned",
      sourceType: "checkout",
      sourceId: saleId.toString(),
      sourceNumber: saleNumber,
      reason: `Earned on sale ${saleNumber}`,
      createdBy: soldBy,
      earnedTotalDelta: loyaltyEarnedPoints,
      auditActor,
      session
    });
  }

  for (const [itemIndex, item] of items.entries()) {
    const product = productMap.get(item.productId.toLowerCase());
    const previousStock = product.totalStock;
    const deductions = batchDeductions[itemIndex];
    const updatedProduct = await Product.findOneAndUpdate(
      {
        _id: product._id,
        isActive: true,
        totalStock: { $gte: item.quantity }
      },
      { $inc: { totalStock: -item.quantity } },
      session ? { session, new: true } : { new: true }
    );
    if (!updatedProduct) {
      throw new ApiError(409, "Concurrent stock update detected. Please retry checkout.");
    }
    if (
      product.totalStock > product.minStockLevel &&
      updatedProduct.totalStock <= product.minStockLevel
    ) {
      notifications.push(
        ...(await createNotificationEvent(
          {
            eventKey: `low-stock:sale:${saleId}:${product._id}`,
            type: "low_stock",
            title:
              updatedProduct.totalStock <= 0
                ? "Product out of stock"
                : "Low stock alert",
            message: `${product.name} (${product.sku}) has ${updatedProduct.totalStock} units; threshold is ${product.minStockLevel}.`,
            recordType: "Product",
            recordId: product._id,
            recordReference: product.sku
          },
          session
        ))
      );
    }

    const singleBatch = deductions.length === 1 ? deductions[0] : null;
    await recordStockMovement(
      {
        productId: product._id,
        batchId: singleBatch?.batchId || null,
        batchNo: singleBatch?.batchNo || "",
        movementType: STOCK_MOVEMENT_TYPES.SALE,
        quantity: item.quantity,
        quantityDelta: -item.quantity,
        previousStock,
        updatedStock: updatedProduct.totalStock,
        reason: `Sale ${saleNumber}`,
        referenceType: "Sale",
        referenceId: saleNumber,
        createdBy: soldBy
      },
      session
    );
  }

  if (auditActor) {
    await recordAuditLog({
      actor: auditActor,
      action: "checkout",
      module: "sales",
      recordId: sale._id,
      recordReference: saleNumber,
      summary: "Sale completed at POS",
      changes: buildAuditChanges("sales", {}, {
        saleNumber,
        totalAmount: saleTotalAmount,
        discountAmount: sale.totalDiscount,
        paymentStatus: sale.paymentStatus,
        paymentMethod: paymentMethod || "",
        itemCount: sale.items.length,
        customerId: sale.customerId
      }),
      session
    });
  }

  notifications.push(
    ...(await createNotificationEvent(
      {
        eventKey: `sale:${sale._id}`,
        type: "sale",
        title: "New sale completed",
        message: `Sale ${saleNumber} was completed for ₹${saleTotalAmount.toFixed(2)}.`,
        recordType: "Sale",
        recordId: sale._id,
        recordReference: saleNumber
      },
      session
    ))
  );

  return {
    sale: toPublicSale(sale),
    idempotentReplay: false,
    customerCreated,
    notifications
  };
};

export const checkoutSale = async ({
  items,
  discount = null,
  couponCode = "",
  customerName = "",
  customerMobile = "",
  customerId = "",
  redeemPoints = 0,
  notes = "",
  soldBy,
  auditActor,
  role,
  idempotencyKey,
  paymentMethod = "",
  internalPaymentId = null,
  gatewayPaymentId = "",
  gatewayMethod = "",
  expectedAmountPaise = null
}) => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
  if (typeof idempotencyKey !== "string" || !idempotencyKeyPattern.test(idempotencyKey)) {
    throw new ApiError(
      400,
      "A valid Idempotency-Key header (8-128 letters, digits, or . _ : -) is required."
    );
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, "Checkout requires at least one cart item.");
  }
  if (!mongoose.isValidObjectId(soldBy)) {
    throw new ApiError(400, "A valid authenticated user is required for checkout.");
  }

  const metadata = normalizeCheckoutMetadata({
    customerId,
    customerName,
    customerMobile,
    redeemPoints,
    notes
  });
  const persistCustomer = Boolean(
    typeof customerName === "string" &&
      customerName.trim() &&
      typeof customerMobile === "string" &&
      customerMobile.trim()
  );
  const normalizedCouponCode =
    typeof couponCode === "string" && couponCode.trim()
      ? couponCode.trim().toUpperCase()
      : "";
  if (!["", "cash", "razorpay"].includes(paymentMethod)) {
    throw new ApiError(400, "Unsupported payment method.");
  }
  if (
    paymentMethod === "razorpay" &&
    (!mongoose.isValidObjectId(internalPaymentId) ||
      typeof gatewayPaymentId !== "string" ||
      !gatewayPaymentId.trim() ||
      !Number.isSafeInteger(expectedAmountPaise) ||
      expectedAmountPaise < 1)
  ) {
    throw new ApiError(400, "Verified Razorpay payment details are incomplete.");
  }
  const requestFingerprintValue = fingerprintRequest(
    items,
    discount,
    normalizedCouponCode,
    metadata,
    paymentMethod,
    gatewayPaymentId
  );
  let session;
  try {
    session = await mongoose.startSession();
    let result;
    await session.withTransaction(async () => {
      result = await executeCheckout({
        items,
        discount,
        couponCode: normalizedCouponCode,
        metadata,
        soldBy,
        auditActor,
        role,
        persistCustomer,
        idempotencyKey,
        requestFingerprintValue,
        paymentMethod,
        internalPaymentId,
        gatewayPaymentId,
        gatewayMethod,
        expectedAmountPaise,
        session
      });
    });
    if (result?.customerCreated) {
      emitDashboardEvent(
        DASHBOARD_EVENTS.CUSTOMERS_CHANGED,
        result.sale.customerId
      );
    }
    if (result && !result.idempotentReplay) {
      emitDashboardEvent(DASHBOARD_EVENTS.SALES_CHANGED, result.sale._id);
      emitDashboardEvent(DASHBOARD_EVENTS.INVENTORY_CHANGED, result.sale._id);
      if (normalizedCouponCode) {
        emitDashboardEvent(DASHBOARD_EVENTS.COUPONS_CHANGED, result.sale._id);
        emitDashboardEvent(
          DASHBOARD_EVENTS.COUPON_REDEMPTIONS_CHANGED,
          result.sale._id
        );
      }
      if (
        Number(result.sale.loyaltyEarnedPoints) > 0 ||
        Number(result.sale.loyaltyRedeemedPoints) > 0
      ) {
        emitDashboardEvent(DASHBOARD_EVENTS.LOYALTY_CHANGED, result.sale._id);
      }
      if (auditActor) {
        emitDashboardEvent(DASHBOARD_EVENTS.AUDIT_LOGS_CHANGED, result.sale._id);
      }
    }
    if (result?.notifications?.length) emitNotifications(result.notifications);
    if (result) {
      const {
        notifications: _notifications,
        customerCreated: _customerCreated,
        ...publicResult
      } = result;
      return publicResult;
    }
    return result;
  } catch (error) {
    if (isTransactionUnavailable(error)) {
      throw new ApiError(
        503,
        "Checkout requires a transaction-capable MongoDB deployment. Configure a replica set, sharded cluster, or supported load-balanced cluster; no sale was processed."
      );
    }

    if (error?.code === 11000) {
      const existingSale = await findSaleByIdempotencyKey(soldBy, idempotencyKey);
      if (existingSale) {
        if (existingSale.requestFingerprint !== requestFingerprintValue) {
          throw new ApiError(
            409,
            "This checkout identifier was already used with different cart data."
          );
        }
        return { sale: toPublicSale(existingSale), idempotentReplay: true };
      }
      throw new ApiError(409, "A duplicate checkout request was detected. Please retry.");
    }
    throw error;
  } finally {
    if (session) await session.endSession();
  }
};
