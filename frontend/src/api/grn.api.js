import { axiosClient } from "./axiosClient";

export const getGrns = (params = {}) => axiosClient.get("/grns", { params });

export const getGrnById = (id) => axiosClient.get(`/grns/${id}`);

export const createGrn = (payload) => axiosClient.post("/grns", payload);
