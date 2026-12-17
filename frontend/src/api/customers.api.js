import { axiosClient } from "./axiosClient";

export const getCustomers = (params = {}) =>
  axiosClient.get("/customers", { params });

export const searchCustomers = (params) =>
  axiosClient.get("/customers/search", { params });

export const getCustomerPurchaseHistory = (customerId, params = {}) =>
  axiosClient.get(`/customers/${customerId}/purchases`, { params });

export const createCustomer = (payload) =>
  axiosClient.post("/customers", payload);

export const updateCustomer = (customerId, payload) =>
  axiosClient.put(`/customers/${customerId}`, payload);

export const setCustomerStatus = (customerId, isActive) =>
  axiosClient.patch(`/customers/${customerId}/status`, { isActive });

export const deleteCustomer = (customerId) =>
  axiosClient.delete(`/customers/${customerId}`);
