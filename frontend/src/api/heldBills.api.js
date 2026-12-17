import { axiosClient } from "./axiosClient";

export const getHeldBills = () => axiosClient.get("/held-bills");

export const createHeldBill = (payload) =>
  axiosClient.post("/held-bills", payload);

export const resumeHeldBill = (heldBillId) =>
  axiosClient.post(`/held-bills/${heldBillId}/resume`);

export const deleteHeldBill = (heldBillId) =>
  axiosClient.delete(`/held-bills/${heldBillId}`);
