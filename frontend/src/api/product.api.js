import { axiosClient } from "./axiosClient";

export const getProducts = (params = {}, config = {}) =>
  axiosClient.get("/products", { ...config, params });

export const getProductById = (id) => axiosClient.get(`/products/${id}`);

export const getProductBySku = (sku) =>
  axiosClient.get(`/products/sku/${encodeURIComponent(sku)}`);

export const createProduct = (payload) =>
  axiosClient.post("/products", payload);

export const updateProduct = (id, payload) =>
  axiosClient.put(`/products/${id}`, payload);

export const uploadProductImage = (file, onUploadProgress) => {
  const formData = new FormData();
  formData.append("image", file);
  return axiosClient.post("/products/images/upload", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress
  });
};

export const deleteUploadedProductImage = (publicId) =>
  axiosClient.delete("/products/images/upload", { data: { publicId } });

export const toggleProductStatus = (id, isActive) =>
  axiosClient.patch(`/products/${id}/status`, { isActive });

export const deleteProduct = (id) => axiosClient.delete(`/products/${id}`);
