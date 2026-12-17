import { axiosClient } from "./axiosClient";

export const getProfitLossReport = (params = {}) =>
  axiosClient.get("/profit-loss/report", { params });

export const getProfitLossPdf = (params = {}) =>
  axiosClient.get("/profit-loss/pdf", {
    params,
    responseType: "blob"
  });

export const getExpenses = (params = {}) =>
  axiosClient.get("/expenses", { params });

export const createExpense = (payload) =>
  axiosClient.post("/expenses", payload);

export const updateExpense = (expenseId, payload) =>
  axiosClient.put(`/expenses/${expenseId}`, payload);

export const deleteExpense = (expenseId) =>
  axiosClient.delete(`/expenses/${expenseId}`);
