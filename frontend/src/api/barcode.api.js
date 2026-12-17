import { axiosClient } from "./axiosClient";

export const lookupProductByBarcode = (code, { includeInactive = false } = {}) =>
  axiosClient.get(`/barcodes/lookup/${encodeURIComponent(code)}`, {
    params: includeInactive ? { includeInactive: "true" } : undefined
  });

export const checkBarcodeAvailability = (code, excludeProductId) =>
  axiosClient.get(`/barcodes/check/${encodeURIComponent(code)}`, {
    params: excludeProductId ? { excludeProductId } : undefined
  });
