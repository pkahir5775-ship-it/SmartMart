import { axiosClient } from "./axiosClient";

export const getInventoryOverview = () =>
  axiosClient.get("/inventory/overview");

export const getInventoryList = (params = {}) =>
  axiosClient.get("/inventory", { params });

export const getStockValuationReport = (params = {}) =>
  axiosClient.get("/inventory/valuation", { params });

export const getStockValuationPdf = (params = {}) =>
  axiosClient.get("/inventory/valuation/pdf", {
    params,
    responseType: "blob"
  });

export const getLowStockProducts = (params = {}) =>
  axiosClient.get("/inventory/low-stock", { params });

export const getOutOfStockProducts = (params = {}) =>
  axiosClient.get("/inventory/out-of-stock", { params });

export const getExpiringBatches = (params = {}) =>
  axiosClient.get("/inventory/expiring", { params });

export const getProductInventory = (productId) =>
  axiosClient.get(`/inventory/product/${productId}`);

export const getStockMovements = (params = {}) =>
  axiosClient.get("/inventory/movements", { params });

export const adjustStock = (payload) =>
  axiosClient.post("/inventory/adjust", payload);
