import { axiosClient } from "./axiosClient";

export const getReturnableSale = (params) =>
  axiosClient.get("/sales-returns/sale", { params });

export const createSalesReturn = (payload, idempotencyKey) =>
  axiosClient.post("/sales-returns", payload, {
    headers: { "Idempotency-Key": idempotencyKey }
  });

export const getSalesReturns = (params) =>
  axiosClient.get("/sales-returns", { params });

export const getSalesReturnById = (returnId) =>
  axiosClient.get(`/sales-returns/${returnId}`);

export const approveSalesReturnRefund = (returnId) =>
  axiosClient.post(`/sales-returns/${returnId}/refund`);
