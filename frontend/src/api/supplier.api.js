import { axiosClient } from "./axiosClient";

export const getSuppliers = (params = {}) =>
  axiosClient.get("/suppliers", { params });

export const getSupplierById = (id) => axiosClient.get(`/suppliers/${id}`);

export const getSupplierHistory = (id) =>
  axiosClient.get(`/suppliers/${id}/history`);

export const createSupplier = (payload) =>
  axiosClient.post("/suppliers", payload);

export const updateSupplier = (id, payload) =>
  axiosClient.put(`/suppliers/${id}`, payload);

export const toggleSupplierStatus = (id, isActive) =>
  axiosClient.patch(`/suppliers/${id}/status`, { isActive });

export const getSupplierPaymentOverview = (params = {}) =>
  axiosClient.get("/supplier-payments/overview", { params });

export const getSupplierPaymentHistory = (params = {}) =>
  axiosClient.get("/supplier-payments/history", { params });

export const createSupplierPayment = (payload, idempotencyKey) =>
  axiosClient.post("/supplier-payments", payload, {
    headers: { "Idempotency-Key": idempotencyKey }
  });
