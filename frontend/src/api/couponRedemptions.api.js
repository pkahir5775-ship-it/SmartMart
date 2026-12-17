import { axiosClient } from "./axiosClient";

export const getCouponRedemptions = (params = {}) =>
  axiosClient.get("/coupons/redemptions", { params });

export const getCouponRedemption = (id) =>
  axiosClient.get(`/coupons/redemptions/${id}`);

export const getCouponRedemptionAnalytics = (params = {}) =>
  axiosClient.get("/coupons/redemptions/analytics", { params });
