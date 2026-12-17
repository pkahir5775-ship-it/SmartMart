export const STOCK_MOVEMENT_TYPES = Object.freeze({
  STOCK_IN: "stock_in",
  STOCK_OUT: "stock_out",
  ADJUSTMENT: "adjustment",
  PURCHASE_RECEIPT: "purchase_receipt",
  SALE: "sale",
  RETURN: "return",
  DAMAGED: "damaged",
  EXPIRED: "expired"
});

export const ALL_MOVEMENT_TYPES = Object.values(STOCK_MOVEMENT_TYPES);

export const ADJUSTMENT_MODES = Object.freeze({
  ADD: "add",
  SUBTRACT: "subtract",
  SET: "set"
});

export const ADJUSTMENT_REASONS = Object.freeze([
  "Physical stock count",
  "Damaged goods",
  "Expired products",
  "Missing stock",
  "Correction",
  "Other"
]);
