import { axiosClient } from "./axiosClient";

export const getLoyaltySettings = () => axiosClient.get("/loyalty/settings");

export const updateLoyaltySettings = (payload) =>
  axiosClient.put("/loyalty/settings", payload);

export const getCustomerLoyaltyTransactions = (customerId, params = {}) =>
  axiosClient.get(`/loyalty/customers/${customerId}/transactions`, { params });

export const adjustCustomerLoyaltyPoints = (customerId, payload) =>
  axiosClient.post(`/loyalty/customers/${customerId}/adjustments`, payload);
