import { axiosClient } from "./axiosClient";

export const getSetupStatus = () => axiosClient.get("/auth/setup-status");

export const setupInitialAdmin = (payload) =>
  axiosClient.post("/auth/setup-admin", payload);

export const signupUser = (payload) => axiosClient.post("/auth/signup", payload);

export const loginUser = (payload) => axiosClient.post("/auth/login", payload);

export const logoutUser = (token) =>
  axiosClient.post(
    "/auth/logout",
    {},
    { headers: token ? { Authorization: `Bearer ${token}` } : {} }
  );

export const getCurrentUser = () => axiosClient.get("/auth/me");

export const changePassword = (payload) =>
  axiosClient.patch("/auth/change-password", payload);
