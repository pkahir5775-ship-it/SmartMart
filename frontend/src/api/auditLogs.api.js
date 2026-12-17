import { axiosClient } from "./axiosClient";

export const getAuditLogs = (params = {}) =>
  axiosClient.get("/audit-logs", { params });

export const getAuditLog = (id) => axiosClient.get(`/audit-logs/${id}`);

export const getAuditLogFilterOptions = () =>
  axiosClient.get("/audit-logs/filters");
