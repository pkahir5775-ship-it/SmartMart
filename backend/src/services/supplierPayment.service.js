import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { PAYMENT_STATUS, PO_STATUS } from "../constants/orderStatus.js";
import { PurchaseOrder } from "../models/PurchaseOrder.js";
import { Supplier } from "../models/Supplier.js";
import { SupplierPayment } from "../models/SupplierPayment.js";
import { ApiError } from "../utils/ApiError.js";
import { buildAuditChanges, recordAuditLog } from "./auditLog.service.js";
import {
  createNotificationEvent,
  emitNotifications
} from "./notification.service.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";

const PAYMENT_ELIGIBLE_PO_STATUSES = [
  PO_STATUS.APPROVED,
  PO_STATUS.PARTIALLY_RECEIVED,
  PO_STATUS.RECEIVED
];
const idempotencyKeyPattern = /^[A-Za-z0-9._:-]{8,128}$/;

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const toCents = (value) => Math.round((Number(value) || 0) * 100);
const fromCents = (value) => value / 100;
const round2 = (value) => fromCents(toCents(value));

const makePurchaseDateFilter = ({ dateFrom = "", dateTo = "" }) => {
  if (!dateFrom && !dateTo) return {};
  const orderDate = {};
  if (dateFrom) orderDate.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
  if (dateTo) {
    const exclusiveEnd = new Date(`${dateTo}T00:00:00.000Z`);
    exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
    orderDate.$lt = exclusiveEnd;
  }
  return { orderDate };
};

const makePaymentDateFilter = ({ dateFrom = "", dateTo = "" }) => {
  if (!dateFrom && !dateTo) return {};
  const paymentDate = {};
  if (dateFrom) paymentDate.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
  if (dateTo) {
    const exclusiveEnd = new Date(`${dateTo}T00:00:00.000Z`);
    exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
    paymentDate.$lt = exclusiveEnd;
  }
  return { paymentDate };
};

const makeSupplierPurchaseMatch = ({
  supplierId = "",
  dateFrom = "",
  dateTo = ""
}) => {
  if (supplierId && !mongoose.isValidObjectId(supplierId)) {
    throw new ApiError(400, "Invalid supplier filter.");
  }
  return {
    status: { $in: PAYMENT_ELIGIBLE_PO_STATUSES },
    ...(supplierId
      ? { supplierId: new mongoose.Types.ObjectId(supplierId) }
      : {}),
    ...makePurchaseDateFilter({ dateFrom, dateTo })
  };
};

const outstandingExpression = {
  $gt: ["$totalAmount", { $ifNull: ["$paidAmount", 0] }]
};

const makeOutstandingBillFilter = ({
  supplierId = "",
  dateFrom = "",
  dateTo = "",
  paymentStatus = "outstanding"
}) => {
  const filter = makeSupplierPurchaseMatch({ supplierId, dateFrom, dateTo });
  if (paymentStatus === "outstanding") {
    filter.$expr = outstandingExpression;
  } else if (paymentStatus === "unpaid") {
    filter.$expr = {
      $and: [
        outstandingExpression,
        { $eq: [{ $ifNull: ["$paidAmount", 0] }, 0] }
      ]
    };
  } else if (paymentStatus === "partial") {
    filter.$expr = {
      $and: [
        outstandingExpression,
        { $gt: [{ $ifNull: ["$paidAmount", 0] }, 0] }
      ]
    };
  } else if (paymentStatus === "all") {
    filter.$expr = { $gt: ["$totalAmount", 0] };
  }
  return filter;
};

const makeRequestFingerprint = ({
  purchaseOrderId,
  amount,
  paymentDate = "",
  reference = "",
  notes = ""
}) =>
  createHash("sha256")
    .update(
      JSON.stringify({
        purchaseOrderId: purchaseOrderId.toString(),
        amount: round2(amount),
        paymentDate,
        reference: reference.trim(),
        notes: notes.trim()
      })
    )
    .digest("hex");

const getPaymentByIdempotencyKey = async (
  recordedBy,
  idempotencyKey,
  session = null
) => {
  let query = SupplierPayment.findOne({ recordedBy, idempotencyKey });
  if (session && typeof query.session === "function") {
    query = query.session(session);
  }
  if (typeof query.select === "function") {
    query = query.select("+idempotencyKey +requestFingerprint");
  }
  return query.lean();
};

const assertSameRequest = (existing, fingerprint) => {
  if (existing.requestFingerprint !== fingerprint) {
    throw new ApiError(
      409,
      "This payment identifier was already used with different payment details."
    );
  }
  return existing;
};

const toPublicPayment = (payment) => {
  const result =
    typeof payment?.toObject === "function" ? payment.toObject() : { ...payment };
  delete result.__v;
  delete result.idempotencyKey;
  delete result.requestFingerprint;
  return result;
};

const isTransactionUnavailable = (error) => {
  const message = error?.message || "";
  return (
    error?.code === 20 ||
    message.includes("Transaction numbers are only allowed on a replica set") ||
    message.includes("does not support transactions") ||
    message.includes("Transaction support is not available")
  );
};

const normalizePersistenceValidationError = (error) => {
  if (error?.name === "CastError") {
    return new ApiError(400, `Invalid value for '${error.path}'.`, [
      { field: error.path || "request", message: error.message }
    ]);
  }
  if (error?.name === "ValidationError" || error?.code === 121) {
    const errors = Object.values(error.errors || {}).map((item) => ({
      field: item.path || "request",
      message: item.message || "Value failed database validation."
    }));
    return new ApiError(400, "Supplier payment failed database validation.", errors);
  }
  return null;
};

export const createSupplierPayment = async ({
  purchaseOrderId,
  amount,
  paymentDate = "",
  reference = "",
  notes = "",
  recordedBy,
  recordedByName,
  auditActor,
  idempotencyKey
}) => {
  assertDbConnected();
  if (
    !mongoose.isValidObjectId(purchaseOrderId) ||
    !mongoose.isValidObjectId(recordedBy)
  ) {
    throw new ApiError(400, "A valid purchase order and authenticated user are required.");
  }
  if (
    typeof idempotencyKey !== "string" ||
    !idempotencyKeyPattern.test(idempotencyKey)
  ) {
    throw new ApiError(
      400,
      "A valid Idempotency-Key header (8-128 letters, digits, or . _ : -) is required."
    );
  }
  const amountCents = toCents(amount);
  if (
    !Number.isSafeInteger(amountCents) ||
    amountCents <= 0 ||
    Math.abs(amount * 100 - amountCents) >= 1e-8
  ) {
    throw new ApiError(400, "Payment amount must be positive and use at most two decimal places.");
  }

  const fingerprint = makeRequestFingerprint({
    purchaseOrderId,
    amount: fromCents(amountCents),
    paymentDate,
    reference,
    notes
  });
  let session;

  try {
    session = await mongoose.startSession();
    let result;
    await session.withTransaction(async () => {
      const existing = await getPaymentByIdempotencyKey(
        recordedBy,
        idempotencyKey,
        session
      );
      if (existing) {
        result = {
          payment: toPublicPayment(assertSameRequest(existing, fingerprint)),
          idempotentReplay: true
        };
        return;
      }

      const purchaseOrder = await PurchaseOrder.findById(purchaseOrderId).session(
        session
      );
      if (!purchaseOrder) {
        throw new ApiError(404, "Purchase order not found.");
      }
      if (!PAYMENT_ELIGIBLE_PO_STATUSES.includes(purchaseOrder.status)) {
        throw new ApiError(
          409,
          "Payments can only be recorded for approved or received purchase orders."
        );
      }

      const supplier = await Supplier.findById(purchaseOrder.supplierId)
        .session(session)
        .lean();
      if (!supplier) {
        throw new ApiError(409, "Supplier linked to this purchase order no longer exists.");
      }

      const totalCents = toCents(purchaseOrder.totalAmount);
      const currentPaidCents = toCents(purchaseOrder.paidAmount);
      const outstandingCents = Math.max(0, totalCents - currentPaidCents);
      if (amountCents > outstandingCents) {
        throw new ApiError(
          400,
          `Payment exceeds the outstanding balance of ${fromCents(outstandingCents).toFixed(2)}.`
        );
      }

      const nextPaidCents = currentPaidCents + amountCents;
      purchaseOrder.paidAmount = fromCents(nextPaidCents);
      purchaseOrder.paymentStatus =
        nextPaidCents >= totalCents
          ? PAYMENT_STATUS.PAID
          : PAYMENT_STATUS.PARTIAL;
      await purchaseOrder.save({ session });

      const [createdPayment] = await SupplierPayment.create(
        [
          {
            purchaseOrderId: purchaseOrder._id,
            supplierId: supplier._id,
            supplierName: supplier.name,
            purchaseInvoiceNumber: purchaseOrder.poNumber,
            paymentDate: paymentDate
              ? new Date(`${paymentDate}T00:00:00.000Z`)
              : new Date(),
            amount: fromCents(amountCents),
            reference: reference.trim(),
            notes: notes.trim(),
            recordedBy,
            recordedByName: recordedByName.trim(),
            idempotencyKey,
            requestFingerprint: fingerprint
          }
        ],
        { session, ordered: true }
      );
      if (auditActor) {
        await recordAuditLog({
          actor: auditActor,
          action: "payment",
          module: "supplier-payments",
          recordId: createdPayment._id,
          recordReference: purchaseOrder.poNumber,
          summary: "Supplier payment recorded",
          changes: buildAuditChanges("supplier-payments", {}, {
            purchaseInvoiceNumber: purchaseOrder.poNumber,
            amount: fromCents(amountCents),
            paymentDate: createdPayment.paymentDate,
            paymentStatus: purchaseOrder.paymentStatus
          }),
          session
        });
      }
      const notifications = await createNotificationEvent(
        {
          eventKey: `supplier-payment:${createdPayment._id}`,
          type: "supplier_payment",
          title: "Supplier payment recorded",
          message: `Payment of ${fromCents(amountCents).toFixed(2)} was recorded for purchase order ${purchaseOrder.poNumber}.`,
          recordType: "SupplierPayment",
          recordId: createdPayment._id,
          recordReference: purchaseOrder.poNumber
        },
        session
      );
      result = {
        payment: toPublicPayment(createdPayment),
        idempotentReplay: false,
        purchaseOrderId: purchaseOrder._id,
        notifications
      };
    });
    if (result && !result.idempotentReplay) {
      emitDashboardEvent(
        DASHBOARD_EVENTS.SUPPLIER_PAYMENTS_CHANGED,
        result.payment._id
      );
      emitDashboardEvent(
        DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED,
        result.purchaseOrderId
      );
      if (auditActor) {
        emitDashboardEvent(
          DASHBOARD_EVENTS.AUDIT_LOGS_CHANGED,
          result.payment._id
        );
      }
    }
    if (result?.notifications?.length) emitNotifications(result.notifications);
    if (result) {
      const {
        notifications: _notifications,
        purchaseOrderId: _purchaseOrderId,
        ...publicResult
      } = result;
      return publicResult;
    }
    return result;
  } catch (error) {
    if (isTransactionUnavailable(error)) {
      throw new ApiError(
        503,
        "Supplier payments require a transaction-capable MongoDB deployment. No payment or balance update was processed."
      );
    }
    if (error?.code === 11000) {
      const existing = await getPaymentByIdempotencyKey(
        recordedBy,
        idempotencyKey
      );
      if (existing) {
        return {
          payment: toPublicPayment(assertSameRequest(existing, fingerprint)),
          idempotentReplay: true
        };
      }
      throw new ApiError(409, "A duplicate payment request was detected. Please retry.");
    }
    const validationError = normalizePersistenceValidationError(error);
    if (validationError) throw validationError;
    throw error;
  } finally {
    if (session) await session.endSession();
  }
};

export const getSupplierPaymentOverview = async ({
  dateFrom = "",
  dateTo = "",
  supplierId = "",
  paymentStatus = "outstanding",
  page = 1,
  limit = 15
} = {}) => {
  assertDbConnected();
  const purchaseMatch = makeSupplierPurchaseMatch({
    dateFrom,
    dateTo,
    supplierId
  });
  const billFilter = makeOutstandingBillFilter({
    dateFrom,
    dateTo,
    supplierId,
    paymentStatus
  });
  const skip = (page - 1) * limit;

  const [supplierSummaries, purchaseOrders, totalBills] = await Promise.all([
    PurchaseOrder.aggregate([
      { $match: purchaseMatch },
      {
        $group: {
          _id: "$supplierId",
          totalPurchaseAmount: { $sum: "$totalAmount" },
          totalPaidAmount: { $sum: { $ifNull: ["$paidAmount", 0] } },
          outstandingBalance: {
            $sum: {
              $cond: [
                outstandingExpression,
                {
                  $subtract: [
                    "$totalAmount",
                    { $ifNull: ["$paidAmount", 0] }
                  ]
                },
                0
              ]
            }
          }
        }
      },
      {
        $lookup: {
          from: Supplier.collection.name,
          localField: "_id",
          foreignField: "_id",
          as: "supplier"
        }
      },
      { $unwind: { path: "$supplier", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          supplierId: "$_id",
          supplierName: { $ifNull: ["$supplier.name", "Former supplier"] },
          companyName: { $ifNull: ["$supplier.companyName", ""] },
          totalPurchaseAmount: { $round: ["$totalPurchaseAmount", 2] },
          totalPaidAmount: { $round: ["$totalPaidAmount", 2] },
          outstandingBalance: { $round: ["$outstandingBalance", 2] }
        }
      },
      { $sort: { outstandingBalance: -1, supplierName: 1 } }
    ]),
    PurchaseOrder.find(billFilter)
      .populate("supplierId", "name companyName")
      .sort({ orderDate: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    PurchaseOrder.countDocuments(billFilter)
  ]);

  const bills = purchaseOrders.map((purchaseOrder) => {
    const paidAmount = round2(purchaseOrder.paidAmount);
    const outstandingBalance = round2(
      Math.max(0, purchaseOrder.totalAmount - paidAmount)
    );
    return {
      ...purchaseOrder,
      paidAmount,
      outstandingBalance,
      paymentStatus:
        outstandingBalance <= 0
          ? PAYMENT_STATUS.PAID
          : paidAmount <= 0
            ? PAYMENT_STATUS.UNPAID
            : PAYMENT_STATUS.PARTIAL
    };
  });

  return {
    supplierSummaries,
    bills,
    pagination: {
      page,
      limit,
      total: totalBills,
      totalPages: Math.max(1, Math.ceil(totalBills / limit))
    }
  };
};

export const getSupplierPaymentHistory = async ({
  dateFrom = "",
  dateTo = "",
  supplierId = "",
  paymentId = "",
  page = 1,
  limit = 15
} = {}) => {
  assertDbConnected();
  const filter = {
    ...makePaymentDateFilter({ dateFrom, dateTo }),
    ...(supplierId ? { supplierId } : {}),
    ...(paymentId ? { _id: paymentId } : {})
  };
  const skip = (page - 1) * limit;
  const [payments, total] = await Promise.all([
    SupplierPayment.find(filter)
      .populate("supplierId", "name")
      .populate("purchaseOrderId", "poNumber")
      .populate("recordedBy", "name role")
      .sort({ paymentDate: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    SupplierPayment.countDocuments(filter)
  ]);
  return {
    payments: payments.map((payment) => ({
      ...payment,
      supplierName: payment.supplierId?.name || payment.supplierName,
      purchaseInvoiceNumber:
        payment.purchaseOrderId?.poNumber || payment.purchaseInvoiceNumber,
      recordedByName: payment.recordedBy?.name || payment.recordedByName
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};
