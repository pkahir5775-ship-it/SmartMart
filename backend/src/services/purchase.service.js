import mongoose from "mongoose";
import { Product } from "../models/Product.js";
import { Supplier } from "../models/Supplier.js";
import { PurchaseOrder } from "../models/PurchaseOrder.js";
import { GoodsReceipt } from "../models/GoodsReceipt.js";
import { PO_STATUS } from "../constants/orderStatus.js";
import { ApiError } from "../utils/ApiError.js";
import { generateSequenceNumber } from "../utils/sequenceGenerator.js";
import { createAndEmitNotificationEvent } from "./notification.service.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";
import {
  describePurchaseOrderEmailFailure,
  getSafeSmtpConfiguration,
  isValidSupplierEmail,
  logPurchaseOrderEmailDiagnostic,
  sendPurchaseOrderEmail
} from "./purchaseOrderEmail.service.js";

const STALE_PURCHASE_ORDER_EMAIL_MS = 120_000;
const PURCHASE_ORDER_EMAIL_BATCH_SIZE = 5;

const stalePurchaseOrderEmailFilter = (staleBefore) => ({
  "emailDelivery.status": "sending",
  $or: [
    { "emailDelivery.lastAttemptAt": { $lt: staleBefore } },
    { "emailDelivery.lastAttemptAt": null }
  ]
});

const logPurchaseOrderEmailFailure = (
  stage,
  purchaseOrder,
  error,
  context = {}
) => {
  const { diagnostic } = describePurchaseOrderEmailFailure(error);
  const errorName =
    typeof error?.name === "string" && /^[A-Za-z0-9_]{1,64}$/.test(error.name)
      ? error.name
      : "Error";
  logPurchaseOrderEmailDiagnostic(stage, purchaseOrder, "failed", {
    errorName,
    errorCode:
      (typeof error?.code === "string" &&
        /^[A-Za-z0-9_]{1,32}$/.test(error.code)) ||
      (Number.isInteger(error?.code) && error.code >= 0)
        ? String(error.code)
        : diagnostic.code,
    ...(diagnostic.responseCode
      ? { smtpResponseCode: diagnostic.responseCode }
      : {}),
    ...(diagnostic.command ? { smtpCommand: diagnostic.command } : {}),
    ...context
  });
};

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const round2 = (num) => Math.round((num + Number.EPSILON) * 100) / 100;
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildPoLinesAndTotals = async (rawItems) => {
  const seenIds = new Set();
  for (const item of rawItems) {
    if (seenIds.has(item.productId)) {
      throw new ApiError(400, "Duplicate product lines in a single purchase order are not allowed.");
    }
    seenIds.add(item.productId);
  }

  const productIds = rawItems.map((i) => i.productId);
  const products = await Product.find({ _id: { $in: productIds } }).lean();
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  let subtotal = 0;
  let taxAmount = 0;

  const items = rawItems.map((item) => {
    const product = productMap.get(item.productId);
    if (!product) {
      throw new ApiError(400, `Product '${item.productId}' does not exist.`);
    }

    const lineSubtotal = round2(item.quantityOrdered * item.unitCost);
    const lineTax = round2((lineSubtotal * item.taxRate) / 100);
    const lineTotal = round2(lineSubtotal + lineTax);

    subtotal = round2(subtotal + lineSubtotal);
    taxAmount = round2(taxAmount + lineTax);

    return {
      productId: product._id,
      productName: product.name,
      sku: product.sku,
      quantityOrdered: item.quantityOrdered,
      quantityReceived: 0,
      unitCost: item.unitCost,
      taxRate: item.taxRate,
      lineSubtotal,
      lineTax,
      lineTotal
    };
  });

  return {
    items,
    subtotal,
    taxAmount,
    totalAmount: round2(subtotal + taxAmount)
  };
};

export const createPurchaseOrder = async (
  {
    supplierId,
    items: rawItems,
    status = PO_STATUS.DRAFT,
    expectedDeliveryDate = "",
    notes = "",
    requestKey = "",
    userId
  }
) => {
  assertDbConnected();

  if (requestKey) {
    const existing = await PurchaseOrder.findOne({
      createRequestKey: requestKey,
      createdBy: userId
    });
    if (existing) return loadPopulatedPurchaseOrder(existing._id);
  }

  const supplier = await Supplier.findById(supplierId).lean();
  if (!supplier) {
    throw new ApiError(400, "Selected supplier does not exist.");
  }
  if (!supplier.isActive) {
    throw new ApiError(400, "Cannot create a purchase order for an inactive supplier.");
  }

  const { items, subtotal, taxAmount, totalAmount } =
    await buildPoLinesAndTotals(rawItems);

  const poNumber = await generateSequenceNumber("PO");

  let po;
  try {
    po = await PurchaseOrder.create({
      poNumber,
      supplierId,
      items,
      subtotal,
      taxAmount,
      totalAmount,
      status,
      expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate) : null,
      notes,
      createdBy: userId,
      ...(requestKey ? { createRequestKey: requestKey } : {}),
      ...(status === PO_STATUS.APPROVED
        ? { approvedBy: userId, approvedAt: new Date() }
        : {})
    });
  } catch (error) {
    if (requestKey && error.code === 11000) {
      const existing = await PurchaseOrder.findOne({
        createRequestKey: requestKey,
        createdBy: userId
      });
      if (existing) return loadPopulatedPurchaseOrder(existing._id);
    }
    throw error;
  }
  emitDashboardEvent(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED, po._id);
  await createAndEmitNotificationEvent({
    eventKey: `purchase-order:created:${po._id}`,
    type: "purchase_order",
    title: "Purchase order created",
    message: `Purchase order ${po.poNumber} was created with status ${po.status}.`,
    recordType: "PurchaseOrder",
    recordId: po._id,
    recordReference: po.poNumber
  });

  return loadPopulatedPurchaseOrder(po._id);
};

const loadPopulatedPurchaseOrder = (id) =>
  PurchaseOrder.findById(id)
    .populate("supplierId", "name companyName phone email gstin")
    .populate("createdBy", "name role")
    .populate("approvedBy", "name role");

export const getPurchaseOrderByCreateRequestKey = async (requestKey, userId) => {
  assertDbConnected();
  return PurchaseOrder.findOne({ createRequestKey: requestKey, createdBy: userId })
    .populate("supplierId", "name companyName phone email gstin")
    .populate("createdBy", "name role")
    .populate("approvedBy", "name role");
};

const claimPurchaseOrderEmail = (
  id,
  expectedStatuses,
  staleSendingBefore = null
) => {
  const filter = { _id: id };
  if (staleSendingBefore) {
    filter.$or = [
      { "emailDelivery.status": { $in: expectedStatuses } },
      stalePurchaseOrderEmailFilter(staleSendingBefore)
    ];
  } else {
    filter["emailDelivery.status"] = { $in: expectedStatuses };
  }

  return PurchaseOrder.findOneAndUpdate(
    filter,
    {
      $set: {
        "emailDelivery.status": "sending",
        "emailDelivery.lastAttemptAt": new Date(),
        "emailDelivery.lastError": ""
      },
      $inc: { "emailDelivery.attemptCount": 1 }
    },
    { new: true }
  );
};

const updateClaimedPurchaseOrderEmailStatus = async (
  purchaseOrder,
  statusFields,
  stage
) => {
  let result;
  try {
    result = await PurchaseOrder.updateOne(
      {
        _id: purchaseOrder._id,
        "emailDelivery.status": "sending",
        "emailDelivery.lastAttemptAt":
          purchaseOrder.emailDelivery.lastAttemptAt
      },
      { $set: statusFields }
    );
  } catch (error) {
    logPurchaseOrderEmailFailure(stage, purchaseOrder, error, {
      finalStatus: statusFields["emailDelivery.status"],
      statusPersisted: false
    });
    throw error;
  }

  if (result.matchedCount === 0) {
    logPurchaseOrderEmailDiagnostic(
      "delivery_status_update",
      purchaseOrder,
      "superseded",
      {
        finalStatus: statusFields["emailDelivery.status"],
        matchedCount: result.matchedCount,
        statusPersisted: false
      }
    );
    return false;
  }

  logPurchaseOrderEmailDiagnostic(
    "delivery_status_update",
    purchaseOrder,
    "succeeded",
    {
      finalStatus: statusFields["emailDelivery.status"],
      matchedCount: result.matchedCount,
      statusPersisted: true
    }
  );
  return true;
};

const deliverClaimedPurchaseOrderEmail = async (
  po,
  sendEmail = sendPurchaseOrderEmail
) => {
  const id = po._id;
  const supplier = po.supplierId;

  const supplierEmailValid = isValidSupplierEmail(supplier?.email);
  logPurchaseOrderEmailDiagnostic(
    "supplier_email_validation",
    po,
    supplierEmailValid ? "succeeded" : "failed",
    { supplierEmailValid }
  );
  if (!supplierEmailValid) {
    await updateClaimedPurchaseOrderEmailStatus(
      po,
      {
        "emailDelivery.status": "failed",
        "emailDelivery.recipient": "",
        "emailDelivery.lastError":
          "Supplier email is missing or invalid. Update the supplier record before resending."
      },
      "delivery_status_update"
    );
    emitDashboardEvent(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED, id);
    return loadPopulatedPurchaseOrder(id);
  }

  try {
    await sendEmail(po, supplier);
  } catch (error) {
    const { message } = describePurchaseOrderEmailFailure(error);
    logPurchaseOrderEmailFailure("email_delivery_operation", po, error, {
      smtpConfiguration: getSafeSmtpConfiguration(),
      finalStatus: "failed",
      failureLayer: "delivery_aggregate"
    });
    await updateClaimedPurchaseOrderEmailStatus(
      po,
      {
        "emailDelivery.status": "failed",
        "emailDelivery.recipient": supplier.email.trim(),
        "emailDelivery.lastError": message
      },
      "delivery_status_update"
    );
    emitDashboardEvent(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED, id);
    return loadPopulatedPurchaseOrder(id);
  }

  await updateClaimedPurchaseOrderEmailStatus(
    po,
    {
      "emailDelivery.status": "sent",
      "emailDelivery.recipient": supplier.email.trim(),
      "emailDelivery.sentAt": new Date(),
      "emailDelivery.lastError": ""
    },
    "delivery_status_update"
  );
  emitDashboardEvent(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED, id);
  return loadPopulatedPurchaseOrder(id);
};

const getUnclaimedPurchaseOrderEmailResult = async (id, retryFailed) => {
  const existing = await loadPopulatedPurchaseOrder(id);
  if (!existing) throw new ApiError(404, "Purchase order not found.");
  if (existing.emailDelivery?.status === "sent") return existing;
  if (existing.emailDelivery?.status === "sending") {
    if (!retryFailed) return existing;
    throw new ApiError(
      409,
      "Purchase order email delivery is already in progress. Refresh the order status before retrying."
    );
  }
  if (retryFailed) {
    throw new ApiError(409, "Purchase order email is not ready to be retried.");
  }
  return existing;
};

export const processPurchaseOrderEmail = async (
  id,
  {
    retryFailed = false,
    recoverStale = false,
    sendEmail = sendPurchaseOrderEmail,
    onClaimed
  } = {}
) => {
  const po = await claimPurchaseOrderEmail(
    id,
    retryFailed ? ["pending", "failed"] : ["pending"],
    recoverStale
      ? new Date(Date.now() - STALE_PURCHASE_ORDER_EMAIL_MS)
      : null
  );
  if (!po) {
    return getUnclaimedPurchaseOrderEmailResult(id, retryFailed);
  }

  if (typeof onClaimed === "function") onClaimed(po);
  logPurchaseOrderEmailDiagnostic("delivery_claim", po, "claimed", {
    finalStatus: "sending",
    deliverySource: recoverStale ? "worker" : "direct"
  });
  await po.populate("supplierId", "name companyName email");
  emitDashboardEvent(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED, id);
  return deliverClaimedPurchaseOrderEmail(po, sendEmail);
};

export const processPendingPurchaseOrderEmails = async ({
  sendEmail = sendPurchaseOrderEmail
} = {}) => {
  assertDbConnected();
  const staleBefore = new Date(Date.now() - STALE_PURCHASE_ORDER_EMAIL_MS);
  const candidates = await PurchaseOrder.find({
    $or: [
      { "emailDelivery.status": "pending" },
      stalePurchaseOrderEmailFilter(staleBefore)
    ]
  })
    .select("_id")
    .limit(PURCHASE_ORDER_EMAIL_BATCH_SIZE)
    .lean();

  if (candidates.length > 0) {
    console.info("[PurchaseOrderEmail] Durable delivery candidates found", {
      candidateCount: candidates.length
    });
  }

  const results = [];
  for (const { _id } of candidates) {
    let claimedPurchaseOrder;
    try {
      const purchaseOrder = await processPurchaseOrderEmail(_id, {
        recoverStale: true,
        sendEmail,
        onClaimed: (claimed) => {
          claimedPurchaseOrder = {
            _id: claimed._id,
            emailDelivery: {
              attemptCount: claimed.emailDelivery.attemptCount
            }
          };
        }
      });
      results.push(purchaseOrder?.emailDelivery?.status || "unknown");
    } catch (error) {
      logPurchaseOrderEmailFailure(
        "durable_delivery_attempt",
        claimedPurchaseOrder || { _id },
        error,
        { failureLayer: "worker_aggregate" }
      );
      results.push("error");
    }
  }

  return {
    candidateCount: candidates.length,
    attemptedCount: results.filter((status) =>
      ["sent", "failed"].includes(status)
    ).length
  };
};

export const resendPurchaseOrderEmail = async (id) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid purchase order ID.");
  }

  const staleBefore = new Date(Date.now() - STALE_PURCHASE_ORDER_EMAIL_MS);
  const queued = await PurchaseOrder.findOneAndUpdate(
    {
      _id: id,
      $or: [
        { "emailDelivery.status": { $in: ["pending", "failed"] } },
        stalePurchaseOrderEmailFilter(staleBefore)
      ]
    },
    {
      $set: {
        "emailDelivery.status": "pending",
        "emailDelivery.lastError": ""
      }
    },
    { new: true }
  );
  if (!queued) return getUnclaimedPurchaseOrderEmailResult(id, true);

  emitDashboardEvent(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED, id);
  return loadPopulatedPurchaseOrder(id);
};

export const getPurchaseOrders = async ({
  search = "",
  supplierId = "",
  status = "all",
  page = 1,
  limit = 15
}) => {
  assertDbConnected();

  const filter = {};

  if (supplierId) filter.supplierId = supplierId;
  if (status && status !== "all") filter.status = status;

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    // Use text search if available, fallback to regex
    const matchingSuppliers = await Supplier.find({
      $or: [{ name: regex }, { companyName: regex }]
    })
      .select("_id")
      .lean();

    filter.$or = [
      { poNumber: regex },
      { supplierId: { $in: matchingSuppliers.map((s) => s._id) } }
    ];
  }

  const skip = (page - 1) * limit;

  const [purchaseOrders, total] = await Promise.all([
    PurchaseOrder.find(filter)
      .populate("supplierId", "name companyName phone email")
      .populate("createdBy", "name role")
      .populate("approvedBy", "name role")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    PurchaseOrder.countDocuments(filter)
  ]);

  return {
    purchaseOrders,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const getPurchaseOrderById = async (id) => {
  assertDbConnected();

  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid purchase order ID.");
  }

  const purchaseOrder = await PurchaseOrder.findById(id)
    .populate("supplierId", "name companyName contactPerson phone email gstin address city")
    .populate("createdBy", "name email role")
    .populate("approvedBy", "name email role")
    .lean();

  if (!purchaseOrder) {
    throw new ApiError(404, "Purchase order not found.");
  }

  const goodsReceipts = await GoodsReceipt.find({ purchaseOrderId: id })
    .populate("receivedBy", "name role")
    .sort({ createdAt: -1 })
    .lean();

  return { purchaseOrder, goodsReceipts };
};

export const updateDraftPurchaseOrder = async (id, payload) => {
  assertDbConnected();

  const po = await PurchaseOrder.findById(id);
  if (!po) {
    throw new ApiError(404, "Purchase order not found.");
  }

  if (po.status !== PO_STATUS.DRAFT) {
    throw new ApiError(
      400,
      `Only draft purchase orders can be edited (current status: ${po.status}).`
    );
  }

  if (payload.supplierId) {
    const supplier = await Supplier.findById(payload.supplierId).lean();
    if (!supplier || !supplier.isActive) {
      throw new ApiError(400, "Selected supplier does not exist or is inactive.");
    }
    po.supplierId = payload.supplierId;
  }

  if (payload.items) {
    const computed = await buildPoLinesAndTotals(payload.items);
    po.items = computed.items;
    po.subtotal = computed.subtotal;
    po.taxAmount = computed.taxAmount;
    po.totalAmount = computed.totalAmount;
  }

  if ("expectedDeliveryDate" in payload) {
    po.expectedDeliveryDate = payload.expectedDeliveryDate
      ? new Date(payload.expectedDeliveryDate)
      : null;
  }

  if ("notes" in payload) {
    po.notes = payload.notes;
  }

  if (payload.status) {
    po.status = payload.status;
  }

  await po.save();
  emitDashboardEvent(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED, po._id);
  await createAndEmitNotificationEvent({
    eventKey: `purchase-order:updated:${po._id}:${po.updatedAt.getTime()}`,
    type: "purchase_order",
    title: "Purchase order updated",
    message: `Purchase order ${po.poNumber} was updated.`,
    recordType: "PurchaseOrder",
    recordId: po._id,
    recordReference: po.poNumber
  });

  return PurchaseOrder.findById(po._id)
    .populate("supplierId", "name companyName phone email")
    .populate("createdBy", "name role");
};

export const approvePurchaseOrder = async (id, userId) => {
  assertDbConnected();

  const po = await PurchaseOrder.findById(id);
  if (!po) {
    throw new ApiError(404, "Purchase order not found.");
  }

  if (![PO_STATUS.DRAFT, PO_STATUS.PENDING].includes(po.status)) {
    throw new ApiError(
      400,
      `Cannot approve purchase order from '${po.status}' status.`
    );
  }

  po.status = PO_STATUS.APPROVED;
  po.approvedBy = userId;
  po.approvedAt = new Date();
  await po.save();
  emitDashboardEvent(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED, po._id);
  await createAndEmitNotificationEvent({
    eventKey: `purchase-order:approved:${po._id}`,
    type: "purchase_order",
    title: "Purchase order approved",
    message: `Purchase order ${po.poNumber} was approved.`,
    recordType: "PurchaseOrder",
    recordId: po._id,
    recordReference: po.poNumber
  });

  return PurchaseOrder.findById(po._id)
    .populate("supplierId", "name companyName phone email")
    .populate("createdBy", "name role")
    .populate("approvedBy", "name role");
};

export const cancelPurchaseOrder = async (id) => {
  assertDbConnected();

  const po = await PurchaseOrder.findById(id);
  if (!po) {
    throw new ApiError(404, "Purchase order not found.");
  }

  const anyReceived = po.items.some((item) => item.quantityReceived > 0);
  if (
    anyReceived ||
    ![PO_STATUS.DRAFT, PO_STATUS.PENDING, PO_STATUS.APPROVED].includes(po.status)
  ) {
    throw new ApiError(
      400,
      "Cannot cancel a purchase order that has already received goods or is already closed."
    );
  }

  po.status = PO_STATUS.CANCELLED;
  po.cancelledAt = new Date();
  await po.save();
  emitDashboardEvent(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED, po._id);
  await createAndEmitNotificationEvent({
    eventKey: `purchase-order:cancelled:${po._id}`,
    type: "purchase_order",
    title: "Purchase order cancelled",
    message: `Purchase order ${po.poNumber} was cancelled.`,
    recordType: "PurchaseOrder",
    recordId: po._id,
    recordReference: po.poNumber
  });

  return PurchaseOrder.findById(po._id)
    .populate("supplierId", "name companyName phone email")
    .populate("createdBy", "name role");
};
