import axios from "axios";
import { useAuthStore } from "../store/useAuthStore";

const baseURL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV
    ? "http://localhost:9925/api/v1"
    : "https://smartmart-yg1b.onrender.com/api/v1");

// console.log("API BASE URL:", baseURL);

export const axiosClient = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

axiosClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const status = error.response?.status;
    const message =
      error.response?.data?.message ||
      error.message ||
      "Unable to reach SmartMart API";

    const requestUrl = error.config?.url || "";
    const isAuthAttempt =
      requestUrl.includes("/auth/login") ||
      requestUrl.includes("/auth/setup-admin");
    const accountUnavailable =
      message.toLowerCase().includes("inactive") ||
      message.toLowerCase().includes("disabled");
    const activeToken = useAuthStore.getState().token;
    const requestAuthorization = error.config?.headers?.Authorization;
    const requestUsesActiveToken =
      activeToken && requestAuthorization === `Bearer ${activeToken}`;

    if (
      !isAuthAttempt &&
      requestUsesActiveToken &&
      (status === 401 || (status === 403 && accountUnavailable))
    ) {
      useAuthStore.getState().clearAuth();
    }

    const err = new Error(message);
    err.status = status;
    err.errors = error.response?.data?.errors || [];
    err.code = error.code;
    err.requestUrl = requestUrl;
    err.method = error.config?.method?.toUpperCase();
    err.timeout = error.config?.timeout;
    return Promise.reject(err);
  },
);
