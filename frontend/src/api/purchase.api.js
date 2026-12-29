import { axiosClient } from "./axiosClient";

export const getPurchaseOrders = (params = {}) =>
  axiosClient.get("/purchase-orders", { params });

export const getPurchaseOrderById = (id) =>
  axiosClient.get(`/purchase-orders/${id}`);

export const getPurchaseOrderByRequestKey = (requestKey) =>
  axiosClient.get(`/purchase-orders/requests/${encodeURIComponent(requestKey)}`);

export const createPurchaseOrder = (payload, requestKey) => {
  if (!requestKey) {
    throw new Error("A purchase order request key is required.");
  }
  return axiosClient.post("/purchase-orders", payload, {
    headers: { "Idempotency-Key": requestKey }
  });
};

export const updatePurchaseOrder = (id, payload) =>
  axiosClient.put(`/purchase-orders/${id}`, payload);

export const approvePurchaseOrder = (id) =>
  axiosClient.patch(`/purchase-orders/${id}/approve`);

export const cancelPurchaseOrder = (id) =>
  axiosClient.patch(`/purchase-orders/${id}/cancel`);

export const resendPurchaseOrderEmail = (id) =>
  axiosClient.patch(`/purchase-orders/${id}/email/resend`);
