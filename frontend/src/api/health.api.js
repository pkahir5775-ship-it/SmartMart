import { axiosClient } from "./axiosClient";

export const fetchHealthStatus = () => axiosClient.get("/health");
