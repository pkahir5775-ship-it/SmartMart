export const GST_RATES = Object.freeze([0, 5, 12, 18, 28]);

export const GST_RATE_VALIDATION_MESSAGE =
  "GST rate must be 0, 5, 12, 18, or 28.";

export const isValidGstRate = (value) => {
  if (value == null || (typeof value === "string" && value.trim() === "")) {
    return false;
  }

  const rate = Number(value);
  return Number.isFinite(rate) && GST_RATES.includes(rate);
};
