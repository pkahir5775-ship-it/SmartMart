import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  createRazorpayOrder,
  getPaymentStatus,
  handleRazorpayWebhook,
  recoverRazorpayCheckout,
  verifyRazorpayPayment
} from "../services/payments.service.js";

export const createOrder = asyncHandler(async (req, res) => {
  const result = await createRazorpayOrder({
    checkout: req.body,
    createdBy: req.user._id,
    actorName: req.user.name,
    role: req.user.role,
    idempotencyKey: req.get("Idempotency-Key")
  });
  res
    .status(201)
    .json(new ApiResponse(201, result, "Razorpay order created"));
});

export const verifyPayment = asyncHandler(async (req, res) => {
  const result = await verifyRazorpayPayment({
    ...req.body,
    actor: req.user
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Razorpay payment verified"));
});

export const recoverCheckout = asyncHandler(async (req, res) => {
  const result = await recoverRazorpayCheckout({
    createdBy: req.user._id,
    idempotencyKey: req.get("Idempotency-Key")
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Razorpay checkout status recovered"));
});

export const getPayment = asyncHandler(async (req, res) => {
  const payment = await getPaymentStatus({
    paymentId: req.params.paymentId,
    actor: req.user
  });
  res
    .status(200)
    .json(new ApiResponse(200, { payment }, "Payment status retrieved"));
});

export const receiveWebhook = asyncHandler(async (req, res) => {
  const result = await handleRazorpayWebhook({
    rawBody: req.body,
    signature: req.get("X-Razorpay-Signature"),
    eventId: req.get("X-Razorpay-Event-Id")
  });
  res
    .status(200)
    .json(new ApiResponse(200, result, "Razorpay webhook received"));
});
