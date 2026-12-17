import { axiosClient } from "./axiosClient";

export const getCoupons = (params = {}) =>
  axiosClient.get("/coupons", { params });

export const createCoupon = (payload) => axiosClient.post("/coupons", payload);

export const updateCoupon = (couponId, payload) =>
  axiosClient.put(`/coupons/${couponId}`, payload);

export const setCouponStatus = (couponId, isActive) =>
  axiosClient.patch(`/coupons/${couponId}/status`, { isActive });

export const deleteCoupon = (couponId) =>
  axiosClient.delete(`/coupons/${couponId}`);

export const validateCoupon = (payload) =>
  axiosClient.post("/coupons/validate", payload);

export const getAvailableCoupons = (payload) =>
  axiosClient.post("/coupons/available", payload);
