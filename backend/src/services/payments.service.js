import {
  createHmac,
  timingSafeEqual,
  createHash,
  randomUUID
} from "node:crypto";
import mongoose from "mongoose";
import Razorpay from "razorpay";
import { ROLES } from "../constants/roles.js";
import {
  env,
  isRazorpayGatewayConfigured,
  isRazorpayWebhookConfigured
} from "../config/env.js";
import { Payment } from "../models/Payment.js";
import { PaymentRefund } from "../models/PaymentRefund.js";
import { PaymentWebhookEvent } from "../models/PaymentWebhookEvent.js";
import { SalesReturn } from "../models/SalesReturn.js";
import { Sale } from "../models/Sale.js";
import { checkoutSale, getCheckoutQuote } from "./sales.service.js";
import { recordAuditLog } from "./auditLog.service.js";
import { ApiError } from "../utils/ApiError.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";

const idempotencyKeyPattern = /^[A-Za-z0-9._:-]{8,128}$/;
const managerRoles = [ROLES.ADMIN, ROLES.STORE_MANAGER];
const REFUND_RECONCILE_DELAY_MS = 60 * 1000;
const REFUND_RECONCILE_LEASE_MS = 5 * 60 * 1000;
const AUTOMATIC_REFUND_MAX_ATTEMPTS = 5;
const AUTOMATIC_REFUND_RETRY_BASE_MS = 60 * 1000;
const ORDER_CREATION_LEASE_MS = 5 * 60 * 1000;
const ORDER_CREATION_RETRY_DELAY_MS = 30 * 1000;
const PAYMENT_ORDER_EXPIRY_MS = 24 * 60 * 60 * 1000;
const PAYMENT_RECONCILE_LEASE_MS = 5 * 60 * 1000;
const PAYMENT_RECONCILE_DELAY_MS = 5 * 60 * 1000;
const PAYMENT_RECONCILE_BATCH_SIZE = 50;
const PAYMENT_RECONCILE_BASE_DELAY_MS = 60 * 1000;
const PAYMENT_RECONCILE_MAX_DELAY_MS = 60 * 60 * 1000;

const getGateway = ({ webhook = false } = {}) => {
  if (webhook) {
    if (!isRazorpayWebhookConfigured()) {
      throw new ApiError(503, "Razorpay webhook verification is not configured.");
    }
  } else if (!isRazorpayGatewayConfigured()) {
    throw new ApiError(503, "Razorpay Test Mode credentials are not configured.");
  }
  const gateway = new Razorpay({
    key_id: env.razorpayKeyId,
    key_secret: env.razorpayKeySecret
  });
  gateway.api.rq.defaults.timeout = 30 * 1000;
  return gateway;
};

const safeEqualHex = (received, expected) => {
  if (
    typeof received !== "string" ||
    !/^[a-f0-9]{64}$/i.test(received) ||
    !/^[a-f0-9]{64}$/i.test(expected)
  ) {
    return false;
  }
  const receivedBytes = Buffer.from(received, "hex");
  const expectedBytes = Buffer.from(expected, "hex");
  return (
    receivedBytes.length === expectedBytes.length &&
    timingSafeEqual(receivedBytes, expectedBytes)
  );
};

export const verifyRazorpayPaymentSignature = ({
  orderId,
  paymentId,
  signature,
  secret = env.razorpayKeySecret
}) => {
  if (
    typeof orderId !== "string" ||
    !orderId ||
    typeof paymentId !== "string" ||
    !paymentId ||
    !secret
  ) {
    return false;
  }
  const expected = createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  return safeEqualHex(signature, expected);
};

export const verifyRazorpayWebhookSignature = ({
  rawBody,
  signature,
  secret = env.razorpayWebhookSecret
}) => {
  if (!Buffer.isBuffer(rawBody) || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHex(signature, expected);
};

const toPaise = (amount) => {
  const value = Number(amount);
  const paise = Math.round(value * 100);
  if (!Number.isFinite(value) || !Number.isSafeInteger(paise) || paise < 0) {
    throw new ApiError(400, "Payment amount is outside the supported currency range.");
  }
  return paise;
};

const paymentFingerprint = (checkoutSnapshot) =>
  createHash("sha256")
    .update(JSON.stringify(checkoutSnapshot))
    .digest("hex");

const toPublicPayment = (payment) => {
  const result =
    typeof payment?.toObject === "function" ? payment.toObject() : { ...payment };
  delete result.checkoutSnapshot;
  delete result.idempotencyKey;
  delete result.requestFingerprint;
  delete result.refundsInFlightPaise;
  delete result.reconciliationLeaseUntil;
  delete result.nextReconciliationAt;
  delete result.reconciliationAttempts;
  delete result.orderCreationLeaseUntil;
  delete result.orderCreationClaimId;
  delete result.orderCreationRetryAt;
  delete result.__v;
  return result;
};

const assertPaymentAccess = (payment, actor) => {
  if (
    String(payment.createdBy) !== String(actor._id) &&
    !managerRoles.includes(actor.role)
  ) {
    throw new ApiError(404, "Payment not found.");
  }
};

const readPaymentWithCheckout = (id) =>
  Payment.findById(id)
    .select(
      "+checkoutSnapshot +idempotencyKey +requestFingerprint +reconciliationLeaseUntil +nextReconciliationAt +reconciliationAttempts"
    )
    .lean();

const assertProviderOrderMatchesPayment = (order, payment) => {
  if (
    typeof order?.id !== "string" ||
    !order.id ||
    order.receipt !== payment.internalOrderId ||
    order.amount !== payment.amountPaise ||
    order.currency !== payment.currency
  ) {
    throw new ApiError(409, "Razorpay order does not match the stored payment attempt.");
  }
};

const findProviderOrderByReceipt = async (gateway, payment) => {
  const response = await gateway.orders.all({
    receipt: payment.internalOrderId,
    count: 100
  });
  const orders = (response.items || []).filter(
    (candidate) => candidate.receipt === payment.internalOrderId
  );
  if (!orders.length) return null;
  if (orders.length > 1) {
    throw new ApiError(
      409,
      "Multiple Razorpay orders share this checkout receipt; manual reconciliation is required."
    );
  }
  assertProviderOrderMatchesPayment(orders[0], payment);
  return orders[0];
};

const persistProviderOrder = async (payment, order, claimId = "") => {
  assertProviderOrderMatchesPayment(order, payment);
  const filter = {
    _id: payment._id,
    paymentMethod: "razorpay",
    status: "pending",
    razorpayOrderId: { $in: [null, ""] }
  };
  if (claimId) filter.orderCreationClaimId = claimId;

  const saved = await Payment.findOneAndUpdate(
    filter,
    {
      $set: { razorpayOrderId: order.id },
      $unset: {
        orderCreationClaimId: "",
        orderCreationLeaseUntil: "",
        orderCreationRetryAt: ""
      }
    },
    { new: true }
  )
    .select("+idempotencyKey +requestFingerprint")
    .lean();
  if (saved) return saved;

  const current = await Payment.findById(payment._id)
    .select("+idempotencyKey +requestFingerprint")
    .lean();
  if (current?.razorpayOrderId === order.id) return current;
  throw new ApiError(
    409,
    "The Razorpay order claim changed before the order could be stored."
  );
};

const releaseProviderOrderClaim = (paymentId, claimId, retryAt) =>
  Payment.updateOne(
    {
      _id: paymentId,
      orderCreationClaimId: claimId,
      razorpayOrderId: { $in: [null, ""] }
    },
    {
      $set: { orderCreationRetryAt: retryAt },
      $unset: {
        orderCreationClaimId: "",
        orderCreationLeaseUntil: ""
      }
    }
  );

const orderResult = (payment, order) => ({
  paymentId: String(payment._id),
  internalOrderId: payment.internalOrderId,
  orderId: order.id,
  keyId: env.razorpayKeyId,
  amount: payment.amount,
  amountPaise: payment.amountPaise,
  currency: payment.currency
});

export const createRazorpayOrder = async ({
  checkout,
  createdBy,
  actorName,
  role,
  idempotencyKey,
  gatewayFactory = getGateway
}) => {
  if (!mongoose.isValidObjectId(createdBy)) {
    throw new ApiError(401, "A valid authenticated user is required.");
  }
  if (
    typeof idempotencyKey !== "string" ||
    !idempotencyKeyPattern.test(idempotencyKey)
  ) {
    throw new ApiError(400, "A valid Idempotency-Key header is required.");
  }

  const quote = await getCheckoutQuote({ ...checkout, role });
  if (!Number.isSafeInteger(quote.amountPaise) || quote.amountPaise < 1) {
    throw new ApiError(400, "Razorpay requires a payable amount greater than zero.");
  }
  const fingerprint = paymentFingerprint(quote.checkoutSnapshot);
  let payment = await Payment.findOne({ createdBy, idempotencyKey })
    .select("+idempotencyKey +requestFingerprint")
    .lean();

  if (payment) {
    if (
      payment.paymentMethod !== "razorpay" ||
      payment.requestFingerprint !== fingerprint
    ) {
      throw new ApiError(409, "This checkout identifier was already used for different payment details.");
    }
    if (
      payment.saleId ||
      ["captured", "expired", "refunded"].includes(payment.status)
    ) {
      throw new ApiError(409, "This payment attempt has already been completed.");
    }
  } else {
    const internalOrderId = `SM${new mongoose.Types.ObjectId().toString()}`;
    try {
      payment = await Payment.create({
        internalOrderId,
        createdBy,
        actorName: String(actorName || "Staff").slice(0, 80),
        actorRole: role,
        paymentMethod: "razorpay",
        amount: quote.amount,
        amountPaise: quote.amountPaise,
        currency: quote.currency,
        status: "pending",
        idempotencyKey,
        requestFingerprint: fingerprint,
        checkoutSnapshot: quote.checkoutSnapshot
      });
      payment = payment.toObject();
    } catch (error) {
      if (error?.code !== 11000) throw error;
      payment = await Payment.findOne({ createdBy, idempotencyKey })
        .select("+idempotencyKey +requestFingerprint")
        .lean();
      if (!payment) throw error;
      if (
        payment.paymentMethod !== "razorpay" ||
        payment.requestFingerprint !== fingerprint
      ) {
        throw new ApiError(
          409,
          "This checkout identifier was already used for different payment details."
        );
      }
    }
  }

  const gateway = gatewayFactory();
  if (payment.razorpayOrderId) {
    try {
      const order = await gateway.orders.fetch(payment.razorpayOrderId);
      assertProviderOrderMatchesPayment(order, payment);
      return orderResult(payment, order);
    } catch {
      throw new ApiError(
        502,
        "Unable to retrieve the existing Razorpay order. Retry the same checkout."
      );
    }
  }

  let priorOrder;
  try {
    priorOrder = await findProviderOrderByReceipt(gateway, payment);
  } catch {
    throw new ApiError(
      502,
      "Unable to reconcile the Razorpay order. Retry the same checkout."
    );
  }
  if (priorOrder) {
    const saved = await persistProviderOrder(payment, priorOrder);
    return orderResult(saved, priorOrder);
  }

  const now = new Date();
  const claimId = randomUUID();
  const claimedPayment = await Payment.findOneAndUpdate(
    {
      _id: payment._id,
      paymentMethod: "razorpay",
      status: "pending",
      razorpayOrderId: { $in: [null, ""] },
      $and: [
        {
          $or: [
            { orderCreationLeaseUntil: null },
            { orderCreationLeaseUntil: { $lte: now } }
          ]
        },
        {
          $or: [
            { orderCreationRetryAt: null },
            { orderCreationRetryAt: { $lte: now } }
          ]
        }
      ]
    },
    {
      $set: {
        orderCreationClaimId: claimId,
        orderCreationLeaseUntil: new Date(now.getTime() + ORDER_CREATION_LEASE_MS)
      }
    },
    { new: true }
  )
    .select("+orderCreationClaimId +orderCreationLeaseUntil")
    .lean();

  if (!claimedPayment) {
    const currentPayment = await Payment.findById(payment._id)
      .select("+idempotencyKey +requestFingerprint")
      .lean();
    if (currentPayment?.razorpayOrderId) {
      try {
        const order = await gateway.orders.fetch(currentPayment.razorpayOrderId);
        assertProviderOrderMatchesPayment(order, currentPayment);
        return orderResult(currentPayment, order);
      } catch {
        throw new ApiError(
          502,
          "Unable to retrieve the existing Razorpay order. Retry the same checkout."
        );
      }
    }
    throw new ApiError(
      409,
      "Razorpay order creation is already in progress. Retry this checkout with the same identifier."
    );
  }

  try {
    const discoveredOrder = await findProviderOrderByReceipt(
      gateway,
      claimedPayment
    );
    if (discoveredOrder) {
      const saved = await persistProviderOrder(
        claimedPayment,
        discoveredOrder,
        claimId
      );
      return orderResult(saved, discoveredOrder);
    }

    const order = await gateway.orders.create({
      amount: claimedPayment.amountPaise,
      currency: claimedPayment.currency,
      receipt: claimedPayment.internalOrderId,
      notes: { internalOrderId: claimedPayment.internalOrderId }
    });
    const saved = await persistProviderOrder(claimedPayment, order, claimId);
    return orderResult(saved, order);
  } catch {
    let recoveredOrder = null;
    try {
      recoveredOrder = await findProviderOrderByReceipt(
        gateway,
        claimedPayment
      );
    } catch {
      recoveredOrder = null;
    }
    if (recoveredOrder) {
      const saved = await persistProviderOrder(
        claimedPayment,
        recoveredOrder,
        claimId
      );
      return orderResult(saved, recoveredOrder);
    }

    await releaseProviderOrderClaim(
      claimedPayment._id,
      claimId,
      new Date(Date.now() + ORDER_CREATION_RETRY_DELAY_MS)
    );
    throw new ApiError(
      502,
      "Razorpay order creation could not be confirmed. Retry the same checkout; the existing order will be reconciled first."
    );
  }
};

export const recoverRazorpayCheckout = async ({
  createdBy,
  idempotencyKey,
  gatewayFactory = getGateway,
  checkoutSaleFn = checkoutSale
}) => {
  if (
    typeof idempotencyKey !== "string" ||
    !idempotencyKeyPattern.test(idempotencyKey)
  ) {
    throw new ApiError(400, "A valid Idempotency-Key header is required.");
  }
  const payment = await Payment.findOne({ createdBy, idempotencyKey })
    .select("+checkoutSnapshot +idempotencyKey +requestFingerprint")
    .lean();
  if (!payment || payment.paymentMethod !== "razorpay") {
    throw new ApiError(404, "No Razorpay checkout was found for this checkout identifier.");
  }
  if (payment.saleId) {
    return {
      sale: await Sale.findById(payment.saleId).lean(),
      payment: toPublicPayment(payment)
    };
  }
  if (payment.status === "refunded") {
    return { payment: toPublicPayment(payment) };
  }
  if (!payment.razorpayOrderId) {
    if (payment.status === "expired") {
      return { payment: toPublicPayment(payment) };
    }
    return createRazorpayOrder({
      checkout: payment.checkoutSnapshot,
      createdBy,
      actorName: payment.actorName,
      role: payment.actorRole,
      idempotencyKey,
      gatewayFactory
    });
  }

  const gateway = gatewayFactory();
  let gatewayOrderPayments;
  try {
    gatewayOrderPayments = await gateway.orders.fetchPayments(
      payment.razorpayOrderId
    );
  } catch {
    throw new ApiError(502, "Unable to recover Razorpay checkout status. Retry shortly.");
  }
  const capturedPayment = gatewayOrderPayments.items?.find(
    (candidate) => candidate.status === "captured"
  );
  if (capturedPayment) {
    const verifiedPayment = await getVerifiedGatewayPayment(
      payment,
      capturedPayment.id,
      gatewayFactory
    );
    const result = await finalizeCapturedPayment(payment, verifiedPayment, {
      gatewayFactory,
      checkoutSaleFn
    });
    if (!result.sale && result.payment?.status === "refunded") {
      throw new ApiError(
        409,
        "The full refund was confirmed because checkout could not be completed."
      );
    }
    if (result.sale) return result;
  }
  if (payment.status === "captured") {
    throw new ApiError(
      503,
      "Razorpay has not returned a recoverable captured payment. Checkout is blocked to prevent a duplicate charge."
    );
  }

  if (payment.status === "expired") {
    return { payment: toPublicPayment(payment) };
  }

  return {
    paymentId: String(payment._id),
    internalOrderId: payment.internalOrderId,
    orderId: payment.razorpayOrderId,
    keyId: env.razorpayKeyId,
    amount: payment.amount,
    amountPaise: payment.amountPaise,
    currency: payment.currency,
    payment: toPublicPayment(payment)
  };
};

const getVerifiedGatewayPayment = async (
  payment,
  razorpayPaymentId,
  gatewayFactory = getGateway
) => {
  const gateway = gatewayFactory();
  let gatewayPayment;
  let gatewayOrder;
  try {
    [gatewayPayment, gatewayOrder] = await Promise.all([
      gateway.payments.fetch(razorpayPaymentId),
      gateway.orders.fetch(payment.razorpayOrderId)
    ]);
  } catch {
    throw new ApiError(502, "Unable to confirm payment status with Razorpay. Retry verification.");
  }
  if (
    gatewayPayment.order_id !== payment.razorpayOrderId ||
    gatewayPayment.amount !== payment.amountPaise ||
    gatewayPayment.currency !== payment.currency ||
    gatewayOrder.amount !== payment.amountPaise ||
    gatewayOrder.currency !== payment.currency
  ) {
    throw new ApiError(409, "Razorpay payment details do not match this order.");
  }
  if (gatewayPayment.status !== "captured") {
    if (gatewayPayment.status === "failed") {
      await Payment.updateOne(
        { _id: payment._id, status: { $in: ["pending", "authorized"] } },
        { $set: { status: "failed", razorpayPaymentId: gatewayPayment.id } }
      );
      throw new ApiError(409, "Razorpay reports that this payment failed.");
    }
    throw new ApiError(409, "Razorpay payment is not captured yet.");
  }
  return gatewayPayment;
};

const withPaymentTransaction = async (callback) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await callback(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};

const syncRefundToPayment = async (refund, session = null) => {
  const embeddedRefund = {
    returnId: refund.salesReturnId || null,
    returnNumber: refund.returnNumber || "",
    referenceKey: refund.referenceKey,
    amount: refund.amount,
    amountPaise: refund.amountPaise,
    status: refund.status,
    razorpayRefundId: refund.razorpayRefundId || "",
    approvedBy: refund.approvedBy || null,
    approvedAt: refund.approvedAt || null,
    processedAt: refund.processedAt || null,
    failureReason: refund.failureReason || "",
    reservationActive: refund.reservationActive || false
  };
  const options = session ? { session } : {};
  const inserted = await Payment.updateOne(
    { _id: refund.paymentId, "refunds.referenceKey": { $ne: refund.referenceKey } },
    { $push: { refunds: embeddedRefund } },
    options
  );
  if (!inserted.modifiedCount) {
    await Payment.updateOne(
      { _id: refund.paymentId, "refunds.referenceKey": refund.referenceKey },
      {
        $set: {
          "refunds.$.status": refund.status,
          "refunds.$.razorpayRefundId": refund.razorpayRefundId || "",
          "refunds.$.approvedBy": refund.approvedBy || null,
          "refunds.$.approvedAt": refund.approvedAt || null,
          "refunds.$.processedAt": refund.processedAt || null,
          "refunds.$.failureReason": refund.failureReason || "",
          "refunds.$.reservationActive": refund.reservationActive || false
        }
      },
      options
    );
  }
};

const isAutomaticRefundReference = (referenceKey) =>
  /^(checkout|expired-order):/.test(referenceKey);

const automaticRefundRetryAt = (refund, now) => {
  if (
    !isAutomaticRefundReference(refund.referenceKey) ||
    Number(refund.providerAttempt || 0) >= AUTOMATIC_REFUND_MAX_ATTEMPTS
  ) {
    return null;
  }
  const delay =
    AUTOMATIC_REFUND_RETRY_BASE_MS *
    2 ** Math.max(0, Number(refund.providerAttempt || 1) - 1);
  return new Date(now.getTime() + delay);
};

const applyRefundProviderStatus = async (
  refundId,
  providerRefund,
  now = new Date(),
  { localRejection = false } = {}
) => {
  let finalRefund;
  let changed = false;
  await withPaymentTransaction(async (session) => {
    const existing = await PaymentRefund.findById(refundId).session(session).lean();
    if (!existing) throw new ApiError(404, "Refund record not found.");
    if (existing.status !== "processing") {
      finalRefund = existing;
      return;
    }

    const payment = await Payment.findById(existing.paymentId).session(session).lean();
    if (!payment) throw new ApiError(404, "Payment for refund was not found.");
    if (
      !localRejection &&
      (typeof providerRefund.id !== "string" ||
        !providerRefund.id ||
        (existing.razorpayRefundId &&
          providerRefund.id !== existing.razorpayRefundId) ||
        providerRefund.payment_id !== payment.razorpayPaymentId ||
        providerRefund.amount !== existing.amountPaise ||
        providerRefund.currency !== payment.currency ||
        !["pending", "processed", "failed"].includes(providerRefund.status))
    ) {
      throw new ApiError(409, "Razorpay refund details do not match the stored refund.");
    }

    const status =
      providerRefund.status === "processed"
        ? "processed"
        : providerRefund.status === "failed"
          ? "failed"
          : "processing";
    const nextAutomaticRetryAt =
      status === "failed" ? automaticRefundRetryAt(existing, now) : null;
    const update = {
      status,
      providerState: "confirmed",
      razorpayRefundId: providerRefund.id || existing.razorpayRefundId,
      processedAt: status === "processed" ? now : null,
      failureReason:
        status === "failed"
          ? providerRefund.failureReason || "Razorpay marked the refund as failed."
          : "",
      nextAutomaticRetryAt,
      nextReconcileAt:
        status === "processing"
          ? new Date(now.getTime() + REFUND_RECONCILE_DELAY_MS)
          : null,
      reconciliationLeaseUntil: null,
      reservationActive:
        status === "processing" ? existing.reservationActive : false
    };
    const savedRefund = await PaymentRefund.findOneAndUpdate(
      { _id: refundId, status: "processing" },
      { $set: update },
      { new: true, session }
    ).lean();
    if (!savedRefund) {
      finalRefund = await PaymentRefund.findById(refundId).session(session).lean();
      return;
    }
    changed = true;
    finalRefund = savedRefund;

    if (status !== "processing" && existing.reservationActive) {
      const reservedPayment = await Payment.findById(payment._id)
        .session(session)
        .lean();
      const refundedAmountPaise =
        Number(reservedPayment.refundedAmountPaise || 0) +
        (status === "processed" ? existing.amountPaise : 0);
      const refundsInFlightPaise = Math.max(
        0,
        Number(reservedPayment.refundsInFlightPaise || 0) -
          existing.amountPaise
      );
      const paymentUpdate = {
        refundsInFlightPaise,
        ...(status === "processed"
          ? {
              refundedAmountPaise,
              status:
                refundedAmountPaise >= reservedPayment.amountPaise
                  ? "refunded"
                  : "partially_refunded"
            }
          : {})
      };
      const paymentUpdateOperation = { $set: paymentUpdate };
      if (status === "processed") {
        paymentUpdateOperation.$unset = {
          reconciliationLeaseUntil: "",
          nextReconciliationAt: ""
        };
      }
      const updatedPayment = await Payment.updateOne(
        { _id: payment._id },
        paymentUpdateOperation,
        { session }
      );
      if (!updatedPayment.modifiedCount) {
        throw new ApiError(503, "Unable to update the reserved payment refund balance.");
      }
    }

    await syncRefundToPayment(savedRefund, session);
    if (savedRefund.salesReturnId) {
      await SalesReturn.updateOne(
        { _id: savedRefund.salesReturnId },
        {
          $set: {
            refundStatus: savedRefund.status,
            razorpayRefundId: savedRefund.razorpayRefundId || "",
            refundProcessedAt: savedRefund.processedAt || null,
            refundFailureReason: savedRefund.failureReason || ""
          }
        },
        { session }
      );
    }
  });

  if (changed && finalRefund?.salesReturnId) {
    emitDashboardEvent(
      DASHBOARD_EVENTS.SALES_RETURNS_CHANGED,
      finalRefund.salesReturnId
    );
  }
  return finalRefund;
};

const findGatewayRefund = async (gateway, payment, refund) => {
  if (refund.razorpayRefundId) {
    const fetched = await gateway.payments.fetchRefund(
      payment.razorpayPaymentId,
      refund.razorpayRefundId
    );
    if (fetched) return fetched;
  }
  for (let skip = 0; skip < 1000; skip += 100) {
    const response = await gateway.payments.fetchMultipleRefund(
      payment.razorpayPaymentId,
      { count: 100, skip }
    );
    const matching = response.items?.find(
      (candidate) =>
        candidate.notes?.smartmart_reference === refund.referenceKey
    );
    if (matching) return matching;
    if ((response.items || []).length < 100) break;
  }
  return null;
};

const submitRefundWithIdempotency = async (
  gateway,
  paymentId,
  amountPaise,
  referenceKey,
  providerIdempotencyKey
) => {
  const commonHeaders = gateway.api?.rq?.defaults?.headers?.common;
  if (!commonHeaders) {
    throw new Error("Razorpay SDK client does not support refund idempotency headers.");
  }
  const previousHeader = commonHeaders["X-Refund-Idempotency"];
  commonHeaders["X-Refund-Idempotency"] = providerIdempotencyKey;
  try {
    return await gateway.payments.refund(paymentId, {
      amount: amountPaise,
      speed: "normal",
      notes: { smartmart_reference: referenceKey }
    });
  } finally {
    if (previousHeader === undefined) {
      delete commonHeaders["X-Refund-Idempotency"];
    } else {
      commonHeaders["X-Refund-Idempotency"] = previousHeader;
    }
  }
};

const isDefinitiveRefundRejection = (error) => {
  const status = error?.statusCode || error?.response?.status;
  return status >= 400 && status < 500 && status !== 409 && status !== 429;
};

const scheduleRefundReconciliation = async (refundId, now = new Date()) =>
  PaymentRefund.findOneAndUpdate(
    { _id: refundId, status: "processing" },
    {
      $set: {
        providerState: "uncertain",
        nextReconcileAt: new Date(now.getTime() + REFUND_RECONCILE_DELAY_MS),
        reconciliationLeaseUntil: null
      }
    },
    { new: true }
  )
    .select("+providerIdempotencyKey")
    .lean();

const rejectRefund = (refundId, message) =>
  applyRefundProviderStatus(refundId, {
    status: "failed",
    failureReason: message
  }, new Date(), { localRejection: true });

const reconcileClaimedRefund = async (
  refund,
  { gatewayFactory = getGateway, now = new Date() } = {}
) => {
  const payment = await Payment.findById(refund.paymentId).lean();
  if (!payment?.razorpayPaymentId) {
    await scheduleRefundReconciliation(refund._id, now);
    return null;
  }
  if (!refund.providerIdempotencyKey) {
    await scheduleRefundReconciliation(refund._id, now);
    return null;
  }

  let gateway;
  let existingProviderRefund;
  try {
    gateway = gatewayFactory();
    existingProviderRefund = await findGatewayRefund(gateway, payment, refund);
  } catch {
    await scheduleRefundReconciliation(refund._id, now);
    return null;
  }
  if (existingProviderRefund) {
    return applyRefundProviderStatus(
      refund._id,
      existingProviderRefund,
      now
    );
  }

  try {
    const providerRefund = await submitRefundWithIdempotency(
      gateway,
      payment.razorpayPaymentId,
      refund.amountPaise,
      refund.referenceKey,
      refund.providerIdempotencyKey
    );
    return applyRefundProviderStatus(refund._id, providerRefund, now);
  } catch (error) {
    if (isDefinitiveRefundRejection(error)) {
      return rejectRefund(
        refund._id,
        "Razorpay rejected the refund request."
      );
    }
    await scheduleRefundReconciliation(refund._id, now);
    return null;
  }
};

const reconcileOneRefund = async (
  refundId,
  { gatewayFactory = getGateway, now = new Date() } = {}
) => {
  const claimed = await PaymentRefund.findOneAndUpdate(
    {
      _id: refundId,
      status: "processing",
      reservationActive: true,
      $and: [
        {
          $or: [
            { nextReconcileAt: null },
            { nextReconcileAt: { $lte: now } }
          ]
        },
        {
          $or: [
            { reconciliationLeaseUntil: null },
            { reconciliationLeaseUntil: { $lte: now } }
          ]
        }
      ]
    },
    {
      $set: {
        reconciliationLeaseUntil: new Date(
          now.getTime() + REFUND_RECONCILE_LEASE_MS
        )
      }
    },
    { new: true }
  )
    .select("+providerIdempotencyKey")
    .lean();
  if (claimed) {
    const reconciled = await reconcileClaimedRefund(claimed, {
      gatewayFactory,
      now
    });
    if (reconciled) return reconciled;
  }
  return PaymentRefund.findById(refundId).lean();
};

const claimAndReserveRefund = async ({
  payment,
  refund,
  approvedBy,
  approvedAt,
  now = new Date()
}) =>
  withPaymentTransaction(async (session) => {
    const providerIdempotencyKey = randomUUID();
    const claimed = await PaymentRefund.findOneAndUpdate(
      {
        _id: refund._id,
        status: { $in: ["pending", "failed"] }
      },
      {
        $set: {
          status: "processing",
          providerState: "reserving",
          providerIdempotencyKey,
          reservationActive: false,
          reconciliationLeaseUntil: new Date(
            now.getTime() + REFUND_RECONCILE_LEASE_MS
          ),
          nextReconcileAt: new Date(now.getTime() + REFUND_RECONCILE_LEASE_MS),
          nextAutomaticRetryAt: null,
          failureReason: "",
          approvedBy,
          approvedAt
        },
        $inc: { providerAttempt: 1 }
      },
      { new: true, session }
    )
      .select("+providerIdempotencyKey")
      .lean();
    if (!claimed) {
      return {
        claimed: false,
        refund: await PaymentRefund.findById(refund._id).session(session).lean()
      };
    }

    const reserved = await Payment.updateOne(
      {
        _id: payment._id,
        status: { $in: ["captured", "partially_refunded"] },
        $expr: {
          $lte: [
            {
              $add: [
                { $ifNull: ["$refundedAmountPaise", 0] },
                { $ifNull: ["$refundsInFlightPaise", 0] },
                claimed.amountPaise
              ]
            },
            "$amountPaise"
          ]
        }
      },
      { $inc: { refundsInFlightPaise: claimed.amountPaise } },
      { session }
    );
    if (!reserved.modifiedCount) {
      const failedRefund = await PaymentRefund.findOneAndUpdate(
        { _id: claimed._id, status: "processing" },
        {
          $set: {
            status: "failed",
            providerState: "confirmed",
            reservationActive: false,
            reconciliationLeaseUntil: null,
            nextReconcileAt: null,
            failureReason: "Refund amount exceeds the remaining captured payment."
          }
        },
        { new: true, session }
      ).lean();
      if (failedRefund) {
        await syncRefundToPayment(failedRefund, session);
        if (failedRefund.salesReturnId) {
          await SalesReturn.updateOne(
            { _id: failedRefund.salesReturnId },
            {
              $set: {
                refundStatus: "failed",
                refundFailureReason: failedRefund.failureReason
              }
            },
            { session }
          );
        }
      }
      return { claimed: false, reservationFailed: true, refund: failedRefund };
    }

    const activeRefund = await PaymentRefund.findOneAndUpdate(
      { _id: claimed._id, status: "processing" },
      {
        $set: {
          reservationActive: true,
          providerState: "submitting"
        }
      },
      { new: true, session }
    )
      .select("+providerIdempotencyKey")
      .lean();
    if (!activeRefund) {
      throw new ApiError(503, "Refund submission claim was lost before reservation.");
    }
    await syncRefundToPayment(activeRefund, session);
    return { claimed: true, refund: activeRefund };
  });

const ensureRefundRecord = async ({
  payment,
  referenceKey,
  amount,
  amountPaise,
  salesReturnId,
  returnNumber,
  approvedBy,
  approvedAt
}) => {
  let refund = await PaymentRefund.findOne({ referenceKey }).lean();
  if (refund) return refund;
  try {
    const created = await PaymentRefund.create({
      referenceKey,
      paymentId: payment._id,
      saleId: payment.saleId || null,
      salesReturnId,
      returnNumber,
      amount,
      amountPaise,
      currency: payment.currency,
      status: "pending",
      reservationActive: false,
      approvedBy,
      approvedAt
    });
    return created.toObject();
  } catch (error) {
    if (error?.code !== 11000) throw error;
    return PaymentRefund.findOne({ referenceKey }).lean();
  }
};

const issueRefund = async ({
  payment,
  referenceKey,
  amount,
  salesReturnId = null,
  returnNumber = "",
  approvedBy = null,
  approvedAt = null,
  gatewayFactory = getGateway,
  now = new Date()
}) => {
  const amountPaise = toPaise(amount);
  if (amountPaise < 1) {
    throw new ApiError(400, "A gateway refund must be greater than zero.");
  }
  let refund = await ensureRefundRecord({
    payment,
    referenceKey,
    amount,
    amountPaise,
    salesReturnId,
    returnNumber,
    approvedBy,
    approvedAt
  });
  if (!refund) {
    throw new ApiError(409, "A duplicate refund request is being reconciled.");
  }
  if (
    String(refund.paymentId) !== String(payment._id) ||
    refund.amountPaise !== amountPaise
  ) {
    throw new ApiError(
      409,
      "This refund reference is already associated with different payment details."
    );
  }
  if (refund.status === "processed") return refund;

  if (refund.status === "processing") {
    return reconcileOneRefund(refund._id, { gatewayFactory, now });
  }

  const claim = await claimAndReserveRefund({
    payment,
    refund,
    approvedBy,
    approvedAt,
    now
  });
  if (!claim.claimed) {
    if (claim.reservationFailed) {
      throw new ApiError(
        409,
        "Refund amount exceeds the remaining captured payment."
      );
    }
    if (claim.refund?.status === "processing") {
      return reconcileOneRefund(claim.refund._id, { gatewayFactory, now });
    }
    return claim.refund;
  }

  try {
    const gateway = gatewayFactory();
    const providerRefund = await submitRefundWithIdempotency(
      gateway,
      payment.razorpayPaymentId,
      amountPaise,
      referenceKey,
      claim.refund.providerIdempotencyKey
    );
    return applyRefundProviderStatus(claim.refund._id, providerRefund, now);
  } catch (error) {
    if (isDefinitiveRefundRejection(error)) {
      return rejectRefund(
        claim.refund._id,
        "Razorpay rejected the refund request."
      );
    }
    await scheduleRefundReconciliation(claim.refund._id, now);
    throw new ApiError(
      503,
      "Razorpay refund outcome is uncertain. The amount remains reserved while reconciliation retries safely."
    );
  }
};

const finalizeCapturedPayment = async (
  payment,
  gatewayPayment,
  { gatewayFactory = getGateway, checkoutSaleFn = checkoutSale } = {}
) => {
  if (
    gatewayPayment.order_id !== payment.razorpayOrderId ||
    gatewayPayment.amount !== payment.amountPaise ||
    gatewayPayment.currency !== payment.currency ||
    gatewayPayment.status !== "captured"
  ) {
    throw new ApiError(409, "Captured payment does not match the stored order.");
  }

  if (payment.saleId) {
    const existingSale = await Sale.findById(payment.saleId).lean();
    return {
      sale: existingSale,
      payment: toPublicPayment(payment),
      idempotentReplay: true
    };
  }
  if (payment.status === "refunded") {
    return { sale: null, payment: toPublicPayment(payment), idempotentReplay: true };
  }

  if (payment.status === "expired" || payment.expiredAt) {
    await Payment.updateOne(
      { _id: payment._id, status: "expired" },
      {
        $set: {
          status: "captured",
          razorpayPaymentId: gatewayPayment.id,
          gatewayMethod: gatewayPayment.method || "",
          verifiedAt: new Date()
        }
      }
    );
    const lateCapturedPayment = await readPaymentWithCheckout(payment._id);
    if (lateCapturedPayment.saleId) {
      return {
        sale: await Sale.findById(lateCapturedPayment.saleId).lean(),
        payment: toPublicPayment(lateCapturedPayment),
        idempotentReplay: true
      };
    }
    if (lateCapturedPayment.status === "refunded") {
      return {
        sale: null,
        payment: toPublicPayment(lateCapturedPayment),
        idempotentReplay: true
      };
    }
    const lateRefund = await issueRefund({
      payment: lateCapturedPayment,
      referenceKey: `expired-order:${lateCapturedPayment._id}`,
      amount: lateCapturedPayment.amount,
      gatewayFactory
    });
    if (lateRefund.status === "processed") {
      throw new ApiError(
        409,
        "The order expired before payment was captured. A full refund was confirmed."
      );
    }
    throw new ApiError(
      503,
      "The order expired before payment was captured. The payment will not create a sale; its full refund is being reconciled."
    );
  }

  await Payment.updateOne(
    {
      _id: payment._id,
      paymentMethod: "razorpay",
      amountPaise: gatewayPayment.amount,
      razorpayOrderId: gatewayPayment.order_id,
      status: { $in: ["pending", "authorized", "failed", "captured"] }
    },
    {
      $set: {
        status: "captured",
        razorpayPaymentId: gatewayPayment.id,
        gatewayMethod: gatewayPayment.method || "",
        verifiedAt: new Date()
      }
    }
  );

  const currentPayment = await readPaymentWithCheckout(payment._id);
  if (currentPayment.status === "refunded") {
    return {
      sale: null,
      payment: toPublicPayment(currentPayment),
      idempotentReplay: true
    };
  }
  if (currentPayment.saleId) {
    const existingSale = await Sale.findById(currentPayment.saleId).lean();
    return {
      sale: existingSale,
      payment: toPublicPayment(currentPayment),
      idempotentReplay: true
    };
  }

  const actor = {
    _id: currentPayment.createdBy,
    name: currentPayment.actorName,
    role: currentPayment.actorRole
  };
  try {
    const result = await checkoutSaleFn({
      ...currentPayment.checkoutSnapshot,
      soldBy: currentPayment.createdBy,
      auditActor: actor,
      role: currentPayment.actorRole,
      idempotencyKey: currentPayment.idempotencyKey,
      paymentMethod: "razorpay",
      internalPaymentId: currentPayment._id,
      gatewayPaymentId: gatewayPayment.id,
      gatewayMethod: gatewayPayment.method || "",
      expectedAmountPaise: currentPayment.amountPaise
    });
    const paymentAfterCheckout = await Payment.findById(currentPayment._id).lean();
    return {
      ...result,
      payment: toPublicPayment(paymentAfterCheckout)
    };
  } catch {
    let latestPayment;
    try {
      latestPayment = await Payment.findById(currentPayment._id).lean();
    } catch {
      throw new ApiError(
        503,
        "Checkout outcome is uncertain. No additional payment or refund was submitted; reconcile this order before retrying."
      );
    }
    if (!latestPayment) {
      throw new ApiError(
        503,
        "Checkout outcome is uncertain because the payment record is unavailable. Reconcile this order before retrying."
      );
    }
    if (latestPayment.saleId) {
      let existingSale;
      try {
        existingSale = await Sale.findById(latestPayment.saleId).lean();
      } catch {
        throw new ApiError(
          503,
          "The sale was committed but could not be retrieved. Retry status recovery before taking further payment action."
        );
      }
      if (!existingSale) {
        throw new ApiError(
          503,
          "The sale reference is committed but unavailable. Reconcile this order before taking further payment action."
        );
      }
      return {
        sale: existingSale,
        payment: toPublicPayment(latestPayment),
        idempotentReplay: true
      };
    }
    if (latestPayment.status === "refunded") {
      throw new ApiError(
        409,
        "Payment was captured, checkout could not be completed, and a full refund was confirmed."
      );
    }

    const referenceKey = `checkout:${currentPayment._id}`;
    let refund;
    try {
      refund = await issueRefund({
        payment: {
          ...latestPayment,
          status: "captured",
          razorpayPaymentId: gatewayPayment.id
        },
        referenceKey,
        amount: currentPayment.amount,
        gatewayFactory
      });
    } catch {
      throw new ApiError(
        503,
        "Payment was captured, but checkout could not be completed and its automatic refund is not yet confirmed. Contact an Admin or Store Manager before retrying."
      );
    }
    if (refund.status === "processed") {
      throw new ApiError(
        409,
        "Payment was captured, checkout could not be completed, and a full refund was confirmed."
      );
    }
    throw new ApiError(
      503,
      "Payment was captured, but checkout could not be completed. The full refund is still processing."
    );
  }
};

export const verifyRazorpayPayment = async ({
  internalOrderId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  actor,
  gatewayFactory = getGateway,
  checkoutSaleFn = checkoutSale
}) => {
  const payment = await Payment.findOne({ internalOrderId })
    .select("+checkoutSnapshot +idempotencyKey +requestFingerprint")
    .lean();
  if (!payment || payment.paymentMethod !== "razorpay") {
    throw new ApiError(404, "Payment order not found.");
  }
  assertPaymentAccess(payment, actor);
  if (payment.razorpayOrderId !== razorpayOrderId) {
    throw new ApiError(409, "Razorpay order does not match this payment attempt.");
  }
  if (
    !verifyRazorpayPaymentSignature({
      orderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature
    })
  ) {
    throw new ApiError(400, "Razorpay payment signature is invalid.");
  }
  const gatewayPayment = await getVerifiedGatewayPayment(
    payment,
    razorpayPaymentId,
    gatewayFactory
  );
  const result = await finalizeCapturedPayment(payment, gatewayPayment, {
    gatewayFactory,
    checkoutSaleFn
  });
  if (!result.sale && result.payment?.status === "refunded") {
    throw new ApiError(
      409,
      "The full refund was confirmed because checkout could not be completed."
    );
  }
  return result;
};

export const getPaymentStatus = async ({ paymentId, actor }) => {
  if (!mongoose.isValidObjectId(paymentId)) {
    throw new ApiError(400, "Invalid payment ID.");
  }
  const payment = await Payment.findById(paymentId).lean();
  if (!payment) throw new ApiError(404, "Payment not found.");
  assertPaymentAccess(payment, actor);
  return toPublicPayment(payment);
};

const releasePaymentReconciliationLease = (paymentId) =>
  Payment.updateOne(
    { _id: paymentId, status: "pending" },
    { $unset: { reconciliationLeaseUntil: "" } }
  );

const reconcilePendingPayment = async ({
  paymentId,
  gateway,
  gatewayFactory,
  checkoutSaleFn,
  now
}) => {
  const leaseUntil = new Date(now.getTime() + PAYMENT_RECONCILE_LEASE_MS);
  const payment = await Payment.findOneAndUpdate(
    {
      _id: paymentId,
      paymentMethod: "razorpay",
      status: "pending",
      createdAt: { $lte: new Date(now.getTime() - PAYMENT_ORDER_EXPIRY_MS) },
      $or: [
        { reconciliationLeaseUntil: null },
        { reconciliationLeaseUntil: { $lte: now } }
      ]
    },
    { $set: { reconciliationLeaseUntil: leaseUntil } },
    { new: true }
  )
    .select("+checkoutSnapshot +idempotencyKey +requestFingerprint +reconciliationLeaseUntil")
    .lean();
  if (!payment) return "skipped";

  if (!payment.razorpayOrderId) {
    const expired = await Payment.updateOne(
      {
        _id: payment._id,
        status: "pending",
        reconciliationLeaseUntil: leaseUntil
      },
      {
        $set: {
          status: "expired",
          expiredAt: now,
          nextReconciliationAt: new Date(
            now.getTime() + PAYMENT_RECONCILE_DELAY_MS
          )
        },
        $unset: { reconciliationLeaseUntil: "" }
      }
    );
    return expired.modifiedCount ? "expired" : "skipped";
  }

  try {
    const [order, gatewayPayments] = await Promise.all([
      gateway.orders.fetch(payment.razorpayOrderId),
      gateway.orders.fetchPayments(payment.razorpayOrderId)
    ]);
    if (
      order.id !== payment.razorpayOrderId ||
      order.amount !== payment.amountPaise ||
      order.currency !== payment.currency
    ) {
      await releasePaymentReconciliationLease(payment._id);
      return "unverified";
    }

    const capturedPayment = gatewayPayments.items?.find(
      (candidate) => candidate.status === "captured"
    );
    if (capturedPayment) {
      const verifiedPayment = await getVerifiedGatewayPayment(
        payment,
        capturedPayment.id,
        gatewayFactory
      );
      await finalizeCapturedPayment(payment, verifiedPayment, {
        gatewayFactory,
        checkoutSaleFn
      });
      return "captured";
    }

    const hasAuthorizedPayment = gatewayPayments.items?.some(
      (candidate) => candidate.status === "authorized"
    );
    if (
      hasAuthorizedPayment ||
      order.status === "paid" ||
      !["created", "attempted"].includes(order.status)
    ) {
      await releasePaymentReconciliationLease(payment._id);
      return "still-open";
    }

    const expired = await Payment.updateOne(
      {
        _id: payment._id,
        status: "pending",
        reconciliationLeaseUntil: leaseUntil
      },
      {
        $set: {
          status: "expired",
          expiredAt: now,
          nextReconciliationAt: new Date(
            now.getTime() + PAYMENT_RECONCILE_DELAY_MS
          )
        },
        $unset: { reconciliationLeaseUntil: "" }
      }
    );
    return expired.modifiedCount ? "expired" : "skipped";
  } catch {
    await releasePaymentReconciliationLease(payment._id);
    return "unavailable";
  }
};

const rescheduleUnfinalizedPayment = (payment, now) =>
  Payment.updateOne(
    { _id: payment._id, saleId: null },
    {
      $set: {
        nextReconciliationAt: new Date(now.getTime() + PAYMENT_RECONCILE_DELAY_MS)
      },
      $unset: { reconciliationLeaseUntil: "" }
    }
  );

const reconcileUnfinalizedPayment = async ({
  paymentId,
  gateway,
  gatewayFactory,
  checkoutSaleFn,
  now
}) => {
  const payment = await Payment.findOneAndUpdate(
    {
      _id: paymentId,
      paymentMethod: "razorpay",
      status: { $in: ["captured", "expired"] },
      razorpayOrderId: { $type: "string", $ne: "" },
      saleId: null,
      $or: [
        { nextReconciliationAt: null },
        { nextReconciliationAt: { $lte: now } }
      ],
      $and: [
        {
          $or: [
            { reconciliationLeaseUntil: null },
            { reconciliationLeaseUntil: { $lte: now } }
          ]
        }
      ]
    },
    {
      $set: {
        reconciliationLeaseUntil: new Date(
          now.getTime() + PAYMENT_RECONCILE_LEASE_MS
        )
      }
    },
    { new: true }
  )
    .select(
      "+checkoutSnapshot +idempotencyKey +requestFingerprint +reconciliationLeaseUntil"
    )
    .lean();
  if (!payment || !payment.razorpayOrderId) return "skipped";

  try {
    const automaticRefund = await PaymentRefund.findOne({
      paymentId: payment._id,
      referenceKey: {
        $in: [`checkout:${payment._id}`, `expired-order:${payment._id}`]
      }
    }).lean();
    if (automaticRefund) {
      await rescheduleUnfinalizedPayment(payment, now);
      return "refund-in-progress";
    }

    const [order, gatewayPayments] = await Promise.all([
      gateway.orders.fetch(payment.razorpayOrderId),
      gateway.orders.fetchPayments(payment.razorpayOrderId)
    ]);
    if (
      order.id !== payment.razorpayOrderId ||
      order.amount !== payment.amountPaise ||
      order.currency !== payment.currency
    ) {
      await rescheduleUnfinalizedPayment(payment, now);
      return "unverified";
    }

    const capturedPayment = gatewayPayments.items?.find(
      (candidate) => candidate.status === "captured"
    );
    if (!capturedPayment) {
      await rescheduleUnfinalizedPayment(payment, now);
      return "not-captured";
    }

    const verifiedPayment = await getVerifiedGatewayPayment(
      payment,
      capturedPayment.id,
      gatewayFactory
    );
    await finalizeCapturedPayment(payment, verifiedPayment, {
      gatewayFactory,
      checkoutSaleFn
    });
    return "captured";
  } catch {
    await rescheduleUnfinalizedPayment(payment, now);
    return "unavailable";
  }
};

export const runPaymentReconciliation = async ({
  now = new Date(),
  gatewayFactory = getGateway,
  checkoutSaleFn = checkoutSale,
  limit = PAYMENT_RECONCILE_BATCH_SIZE
} = {}) => {
  const gateway = gatewayFactory();
  const paymentCutoff = new Date(now.getTime() - PAYMENT_ORDER_EXPIRY_MS);
  const stalePayments = await Payment.find({
    paymentMethod: "razorpay",
    status: "pending",
    createdAt: { $lte: paymentCutoff }
  })
    .select("_id")
    .sort({ createdAt: 1 })
    .limit(limit)
    .lean();

  const summary = {
    refundsChecked: 0,
    refundsRetried: 0,
    paymentsExpired: 0,
    paymentsCaptured: 0,
    pendingChecksUnavailable: 0,
    unfinalizedChecksUnavailable: 0
  };
  for (const payment of stalePayments) {
    const result = await reconcilePendingPayment({
      paymentId: payment._id,
      gateway,
      gatewayFactory,
      checkoutSaleFn,
      now
    });
    if (result === "expired") summary.paymentsExpired += 1;
    if (result === "captured") summary.paymentsCaptured += 1;
    if (result === "unavailable") summary.pendingChecksUnavailable += 1;
  }

  const unfinalizedPayments = await Payment.find({
    paymentMethod: "razorpay",
    status: { $in: ["captured", "expired"] },
    razorpayOrderId: { $type: "string", $ne: "" },
    saleId: null,
    $or: [
      { nextReconciliationAt: null },
      { nextReconciliationAt: { $lte: now } }
    ]
  })
    .select("_id")
    .sort({ nextReconciliationAt: 1, updatedAt: 1 })
    .limit(limit)
    .lean();
  for (const payment of unfinalizedPayments) {
    const result = await reconcileUnfinalizedPayment({
      paymentId: payment._id,
      gateway,
      gatewayFactory,
      checkoutSaleFn,
      now
    });
    if (result === "captured") summary.paymentsCaptured += 1;
    if (result === "unavailable") summary.unfinalizedChecksUnavailable += 1;
  }

  const dueRefunds = await PaymentRefund.find({
    status: "processing",
    reservationActive: true,
    $and: [
      {
        $or: [
          { nextReconcileAt: null },
          { nextReconcileAt: { $lte: now } }
        ]
      },
      {
        $or: [
          { reconciliationLeaseUntil: null },
          { reconciliationLeaseUntil: { $lte: now } }
        ]
      }
    ]
  })
    .select("_id")
    .sort({ nextReconcileAt: 1, createdAt: 1 })
    .limit(limit)
    .lean();

  for (const refund of dueRefunds) {
    summary.refundsChecked += 1;
    const before = await PaymentRefund.findById(refund._id).lean();
    const after = await reconcileOneRefund(refund._id, {
      gatewayFactory,
      now
    });
    if (before?.status === "processing" && after?.status === "processed") {
      summary.refundsRetried += 1;
    }
  }

  const failedAutomaticRefunds = await PaymentRefund.find({
    status: "failed",
    referenceKey: /^(checkout|expired-order):/,
    failureReason: { $ne: "Refund amount exceeds the remaining captured payment." },
    providerAttempt: { $lt: AUTOMATIC_REFUND_MAX_ATTEMPTS },
    $or: [
      { nextAutomaticRetryAt: null },
      { nextAutomaticRetryAt: { $lte: now } }
    ]
  })
    .select("_id paymentId referenceKey amount providerAttempt")
    .sort({ nextAutomaticRetryAt: 1, updatedAt: 1 })
    .limit(limit)
    .lean();
  for (const refund of failedAutomaticRefunds) {
    const payment = await Payment.findById(refund.paymentId).lean();
    if (!payment || !["captured", "partially_refunded"].includes(payment.status)) {
      continue;
    }
    try {
      await issueRefund({
        payment,
        referenceKey: refund.referenceKey,
        amount: refund.amount,
        gatewayFactory,
        now
      });
    } catch {
      // The durable refund row is reconciled on the next sweep.
    }
  }

  return summary;
};

const claimWebhookEvent = async ({ eventId, eventType }) => {
  const now = new Date();
  const staleBefore = new Date(now.getTime() - 5 * 60 * 1000);
  const reclaimed = await PaymentWebhookEvent.findOneAndUpdate(
    {
      eventId,
      $or: [
        { status: "failed" },
        { status: "processing", updatedAt: { $lt: staleBefore } }
      ]
    },
    {
      $set: { status: "processing", eventType, failureReason: "" },
      $inc: { attempts: 1 }
    },
    { new: true }
  ).lean();
  if (reclaimed) return { event: reclaimed, duplicate: false };
  try {
    const event = await PaymentWebhookEvent.create({
      eventId,
      eventType,
      status: "processing",
      attempts: 1
    });
    return { event: event.toObject(), duplicate: false };
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const existing = await PaymentWebhookEvent.findOne({ eventId }).lean();
    return {
      event: existing,
      duplicate: ["processing", "processed"].includes(existing?.status)
    };
  }
};

const processPaymentWebhookEvent = async (event, gatewayFactory = getGateway) => {
  const paymentEntity = event.payload?.payment?.entity;
  if (event.event === "payment.failed" && paymentEntity?.order_id) {
    const payment = await Payment.findOne({
      razorpayOrderId: paymentEntity.order_id,
      paymentMethod: "razorpay"
    }).lean();
    if (payment && !["captured", "partially_refunded", "refunded"].includes(payment.status)) {
      await Payment.updateOne(
        { _id: payment._id, status: { $in: ["pending", "authorized", "failed"] } },
        {
          $set: { status: "failed", razorpayPaymentId: paymentEntity.id },
          $addToSet: { webhookEventIds: event.id }
        }
      );
    }
    return payment?._id || null;
  }

  let gatewayPayment = paymentEntity;
  if (event.event === "order.paid") {
    const orderId = event.payload?.order?.entity?.id;
    if (!orderId) return null;
    const localPayment = await Payment.findOne({ razorpayOrderId: orderId }).lean();
    if (!localPayment) return null;
    const gateway = gatewayFactory();
    const result = await gateway.orders.fetchPayments(orderId);
    gatewayPayment = result.items?.find((item) => item.status === "captured");
    if (!gatewayPayment) {
      throw new ApiError(503, "Razorpay order is paid but no captured payment is available yet.");
    }
  }
  if (
    ["payment.captured", "order.paid"].includes(event.event) &&
    gatewayPayment?.order_id
  ) {
    const payment = await Payment.findOne({
      razorpayOrderId: gatewayPayment.order_id,
      paymentMethod: "razorpay"
    })
      .select("_id")
      .lean();
    if (!payment) return null;
    const verifiedPayment = await getVerifiedGatewayPayment(
      await Payment.findById(payment._id).lean(),
      gatewayPayment.id,
      gatewayFactory
    );
    await finalizeCapturedPayment(
      await readPaymentWithCheckout(payment._id),
      verifiedPayment,
      { gatewayFactory }
    );
    await Payment.updateOne(
      { _id: payment._id },
      { $addToSet: { webhookEventIds: event.id } }
    );
    return payment._id;
  }

  if (event.event.startsWith("refund.") && event.payload?.refund?.entity) {
    const providerRefund = event.payload.refund.entity;
    let refund = await PaymentRefund.findOne({
      razorpayRefundId: providerRefund.id
    }).lean();
    if (!refund && providerRefund.notes?.smartmart_reference) {
      refund = await PaymentRefund.findOne({
        referenceKey: providerRefund.notes.smartmart_reference
      }).lean();
    }
    if (refund) {
      await applyRefundProviderStatus(refund._id, providerRefund);
      await Payment.updateOne(
        { _id: refund.paymentId },
        { $addToSet: { webhookEventIds: event.id } }
      );
      return refund.paymentId;
    }
  }
  return null;
};

export const handleRazorpayWebhook = async ({
  rawBody,
  signature,
  eventId,
  gatewayFactory = getGateway
}) => {
  if (!isRazorpayWebhookConfigured()) {
    throw new ApiError(503, "Razorpay webhook verification is not configured.");
  }
  if (
    !verifyRazorpayWebhookSignature({
      rawBody,
      signature
    })
  ) {
    throw new ApiError(400, "Razorpay webhook signature is invalid.");
  }
  if (!eventId || typeof eventId !== "string" || eventId.length > 120) {
    throw new ApiError(400, "Razorpay webhook event ID is missing or invalid.");
  }
  let payload;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new ApiError(400, "Razorpay webhook body is invalid.");
  }
  if (typeof payload.event !== "string") {
    throw new ApiError(400, "Razorpay webhook event type is missing.");
  }

  const { event, duplicate } = await claimWebhookEvent({
    eventId,
    eventType: payload.event
  });
  if (duplicate) {
    if (event.status === "processed") return { duplicate: true };
    throw new ApiError(503, "This Razorpay webhook is already being processed. Retry later.");
  }
  try {
    const paymentId = await processPaymentWebhookEvent({
      ...payload,
      id: eventId
    }, gatewayFactory);
    await PaymentWebhookEvent.updateOne(
      { _id: event._id, status: "processing" },
      { $set: { status: "processed", paymentId, processedAt: new Date() } }
    );
    return { duplicate: false };
  } catch (error) {
    await PaymentWebhookEvent.updateOne(
      { _id: event._id, status: "processing" },
      {
        $set: {
          status: "failed",
          failureReason: "Webhook processing failed; provider retry is safe."
        }
      }
    );
    throw error;
  }
};

export const approveSalesReturnRefund = async ({
  returnId,
  actor,
  gatewayFactory = getGateway
}) => {
  if (!mongoose.isValidObjectId(returnId)) {
    throw new ApiError(400, "Invalid sales return ID.");
  }
  if (!managerRoles.includes(actor.role)) {
    throw new ApiError(403, "Only Admin or StoreManager can approve gateway refunds.");
  }
  const salesReturn = await SalesReturn.findById(returnId).lean();
  if (!salesReturn) throw new ApiError(404, "Sales return not found.");
  if (salesReturn.refundStatus === "processed") {
    return { salesReturn, idempotentReplay: true };
  }
  const sale = await Sale.findById(salesReturn.saleId).select("payments").lean();
  if (!sale?.payments?.some((payment) => payment.mode === "razorpay")) {
    throw new ApiError(409, "This sales return does not have a Razorpay payment to refund.");
  }
  const payment = await Payment.findOne({
    saleId: salesReturn.saleId,
    paymentMethod: "razorpay",
    status: { $in: ["captured", "partially_refunded"] }
  }).lean();
  if (!payment?.razorpayPaymentId) {
    throw new ApiError(409, "The captured Razorpay payment could not be found.");
  }
  const approvedAt = salesReturn.refundApprovedAt || new Date();
  const referenceKey = `return:${salesReturn._id}`;
  let approvalChanged = false;
  if (salesReturn.refundStatus !== "processing") {
    approvalChanged = await withPaymentTransaction(async (session) => {
      const approvalUpdate = await SalesReturn.updateOne(
        { _id: returnId, refundStatus: { $in: ["pending", "failed"] } },
        {
          $set: {
            refundStatus: "processing",
            refundApprovedBy: actor._id,
            refundApprovedAt: approvedAt,
            refundFailureReason: ""
          }
        },
        { session }
      );
      if (!approvalUpdate.modifiedCount) return false;
      await recordAuditLog({
        actor,
        action: "approve",
        module: "sales-returns",
        recordId: returnId,
        recordReference: salesReturn.returnNumber,
        summary: "Razorpay sales-return refund approved",
        changes: [
          {
            field: "refundStatus",
            before: salesReturn.refundStatus,
            after: "processing"
          },
          {
            field: "refundApprovedBy",
            before: salesReturn.refundApprovedBy || "",
            after: actor._id
          }
        ],
        session
      });
      return true;
    });
  }
  if (approvalChanged) {
    emitDashboardEvent(DASHBOARD_EVENTS.AUDIT_LOGS_CHANGED, returnId);
  }
  const refund = await issueRefund({
    payment,
    referenceKey,
    amount: salesReturn.refundAmount,
    salesReturnId: salesReturn._id,
    returnNumber: salesReturn.returnNumber,
    approvedBy: actor._id,
    approvedAt,
    gatewayFactory
  });
  if (refund.status !== "processing") {
    await SalesReturn.updateOne(
      { _id: returnId, refundStatus: { $in: ["pending", "failed", "processing"] } },
      {
        $set: {
          refundStatus: refund.status,
          refundApprovedBy: actor._id,
          refundApprovedAt: approvedAt,
          razorpayRefundId: refund.razorpayRefundId || "",
          refundProcessedAt: refund.processedAt || null,
          refundFailureReason: refund.failureReason || ""
        }
      }
    );
  } else {
    await SalesReturn.updateOne(
      { _id: returnId, refundStatus: { $in: ["pending", "failed", "processing"] } },
      {
        $set: {
          refundStatus: "processing",
          refundApprovedBy: actor._id,
          refundApprovedAt: approvedAt,
          refundFailureReason: ""
        }
      }
    );
  }
  const refreshedReturn = await SalesReturn.findById(returnId).lean();
  emitDashboardEvent(DASHBOARD_EVENTS.SALES_RETURNS_CHANGED, returnId);
  return {
    salesReturn: refreshedReturn,
    refund: {
      id: refund.razorpayRefundId || "",
      status: refund.status,
      amount: refund.amount
    },
    idempotentReplay: false
  };
};
