export const PO_STATUS = Object.freeze({
  DRAFT: "draft",
  PENDING: "pending",
  APPROVED: "approved",
  PARTIALLY_RECEIVED: "partially_received",
  RECEIVED: "received",
  CANCELLED: "cancelled"
});

export const INVOICE_STATUS = Object.freeze({
  COMPLETED: "completed",
  PARTIALLY_RETURNED: "partially_returned",
  FULLY_RETURNED: "fully_returned",
  VOID: "void"
});

export const BATCH_STATUS = Object.freeze({
  ACTIVE: "active",
  DEPLETED: "depleted",
  EXPIRED: "expired"
});

export const PAYMENT_STATUS = Object.freeze({
  UNPAID: "unpaid",
  PARTIAL: "partial",
  PAID: "paid"
});
