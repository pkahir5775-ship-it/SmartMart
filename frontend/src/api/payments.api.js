import { axiosClient } from "./axiosClient";

export const createRazorpayOrder = (payload, idempotencyKey) =>
  axiosClient.post("/payments/create-order", payload, {
    headers: { "Idempotency-Key": idempotencyKey }
  });

export const verifyRazorpayPayment = (payload) =>
  axiosClient.post("/payments/verify", payload);

export const recoverRazorpayCheckout = (idempotencyKey) =>
  axiosClient.post(
    "/payments/recover",
    {},
    { headers: { "Idempotency-Key": idempotencyKey } },
  );

export const getPaymentStatus = (paymentId) =>
  axiosClient.get(`/payments/${paymentId}`);
