import { axiosClient } from "./axiosClient";

export const getCategories = (params = {}) =>
  axiosClient.get("/categories", { params });

export const getCategoryById = (id) => axiosClient.get(`/categories/${id}`);

export const createCategory = (payload) =>
  axiosClient.post("/categories", payload);

export const updateCategory = (id, payload) =>
  axiosClient.put(`/categories/${id}`, payload);

export const toggleCategoryStatus = (id, isActive) =>
  axiosClient.patch(`/categories/${id}/status`, { isActive });

export const deleteCategory = (id) => axiosClient.delete(`/categories/${id}`);
