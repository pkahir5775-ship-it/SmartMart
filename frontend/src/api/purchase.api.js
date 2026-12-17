import { axiosClient } from "./axiosClient";

export const getPurchaseOrders = (params = {}) =>
  axiosClient.get("/purchase-orders", { params });

export const getPurchaseOrderById = (id) =>
  axiosClient.get(`/purchase-orders/${id}`);

export const createPurchaseOrder = (payload) =>
  axiosClient.post("/purchase-orders", payload);

export const updatePurchaseOrder = (id, payload) =>
  axiosClient.put(`/purchase-orders/${id}`, payload);

export const approvePurchaseOrder = (id) =>
  axiosClient.patch(`/purchase-orders/${id}/approve`);

export const cancelPurchaseOrder = (id) =>
  axiosClient.patch(`/purchase-orders/${id}/cancel`);
