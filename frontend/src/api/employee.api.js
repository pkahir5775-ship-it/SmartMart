import { axiosClient } from "./axiosClient";

export const getEmployees = (params = {}) =>
  axiosClient.get("/employees", { params });

export const approveEmployee = (id) =>
  axiosClient.post(`/employees/${id}/approve`);

export const rejectEmployee = (id) =>
  axiosClient.post(`/employees/${id}/reject`);

export const disableEmployee = (id) =>
  axiosClient.post(`/employees/${id}/disable`);

export const enableEmployee = (id) =>
  axiosClient.post(`/employees/${id}/enable`);
