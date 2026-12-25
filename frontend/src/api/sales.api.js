import { axiosClient } from "./axiosClient";

export const getSales = (params) => axiosClient.get("/sales", { params });

export const getSaleById = (saleId) => axiosClient.get(`/sales/${saleId}`);

export const getSaleInvoicePdf = (saleId) =>
  axiosClient.get(`/sales/${saleId}/invoice`, { responseType: "blob" });

export const getSalesAnalytics = (params = {}) =>
  axiosClient.get("/sales/analytics", { params });

export const getSalesAnalyticsTrends = (params = {}, config = {}) =>
  axiosClient.get("/sales/analytics/trends", { ...config, params });

export const getSalesAnalyticsTopProducts = (params = {}) =>
  axiosClient.get("/sales/analytics/top-products", { params });

export const getSalesAnalyticsCategories = (params = {}) =>
  axiosClient.get("/sales/analytics/categories", { params });

export const getSalesReport = (params = {}, config = {}) =>
  axiosClient.get("/sales/analytics/report", { ...config, params });

export const getGstReport = (params = {}) =>
  axiosClient.get("/sales/analytics/gst-report", { params });

export const getGstReportPdf = (params = {}) =>
  axiosClient.get("/sales/analytics/gst-report/pdf", {
    params,
    responseType: "blob"
  });

export const getCashierSalesReport = (params = {}) =>
  axiosClient.get("/sales/analytics/cashiers", { params });

export const getCashierSalesDetails = ({ cashierId, ...params }) =>
  axiosClient.get(`/sales/analytics/cashiers/${cashierId}`, { params });

export const checkoutSale = (payload, idempotencyKey) =>
  axiosClient.post("/sales/checkout", payload, {
    headers: { "Idempotency-Key": idempotencyKey }
  });
