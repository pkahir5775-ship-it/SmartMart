import { sendEmail } from "./email.service.js";
import { Product } from "../models/Product.js";
import { env, isConfiguredValue } from "../config/env.js";

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(amount) || 0);

const formatDate = (date) =>
  date
    ? new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeZone: "Asia/Kolkata"
      }).format(new Date(date))
    : "";

export const isValidSupplierEmail = (email) =>
  typeof email === "string" &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export const getSafeSmtpConfiguration = () => ({
  hostConfigured: isConfiguredValue(env.smtpHost),
  port: env.smtpPort,
  secure: env.smtpSecure,
  userConfigured: isConfiguredValue(env.smtpUser),
  passwordConfigured: isConfiguredValue(env.smtpPassword),
  fromConfigured: isConfiguredValue(env.smtpFrom)
});

const sanitizeDiagnostic = (value) => {
  let sanitized = String(value ?? "");
  for (const secret of [env.smtpPassword, env.smtpUser]) {
    if (secret) sanitized = sanitized.replaceAll(secret, "[redacted]");
  }
  return sanitized
    .replace(/:\/\/[^/\s@]+:[^/\s@]+@/g, "://[redacted]@")
    .slice(0, 200);
};

export const describePurchaseOrderEmailFailure = (error) => {
  const code =
    typeof error?.code === "string" && /^[A-Z0-9_]{1,32}$/.test(error.code)
      ? error.code
      : "SMTP_ERROR";
  const responseCode = Number.isInteger(Number(error?.responseCode))
    ? Number(error.responseCode)
    : null;
  const command =
    typeof error?.command === "string" &&
    /^[A-Z_]{1,20}$/.test(error.command)
      ? error.command
      : undefined;
  const response = sanitizeDiagnostic(error?.response);
  const diagnostic = {
    code,
    ...(responseCode ? { responseCode } : {}),
    ...(command ? { command } : {}),
    ...(response ? { response } : {})
  };

  if (String(error?.message || "").includes("SMTP settings are incomplete")) {
    return {
      message:
        "SMTP settings are incomplete. Verify SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, and SMTP_FROM.",
      diagnostic
    };
  }
  if (code === "EAUTH" || responseCode === 535) {
    return {
      message:
        "SMTP authentication was rejected. Verify the configured SMTP account and authentication method.",
      diagnostic
    };
  }
  if (
    ["ETIMEDOUT", "ESOCKET"].includes(code) ||
    /timeout/i.test(String(error?.message || ""))
  ) {
    return {
      message:
        "The SMTP connection timed out. Verify SMTP_HOST, SMTP_PORT, SMTP_SECURE, and provider availability.",
      diagnostic
    };
  }
  if (
    ["ECONNECTION", "ECONNREFUSED", "ENOTFOUND", "EHOSTUNREACH"].includes(
      code
    )
  ) {
    return {
      message:
        "The SMTP server could not be reached. Verify SMTP_HOST, SMTP_PORT, SMTP_SECURE, and network access.",
      diagnostic
    };
  }
  if (code === "EENVELOPE" || [550, 553].includes(responseCode)) {
    return {
      message:
        "The SMTP server rejected the supplier recipient. Verify the supplier email address.",
      diagnostic
    };
  }

  return {
    message: `Email delivery failed (${code}). Review the sanitized backend SMTP diagnostic and retry.`,
    diagnostic
  };
};

const displayStatus = (status = "") =>
  String(status).replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

const formatAddress = (supplier) =>
  [
    supplier.address,
    [supplier.city, supplier.state].filter(Boolean).join(", "),
    supplier.postalCode
  ].filter(Boolean);

const hasOptionalAmount = (value) =>
  value !== null &&
  value !== undefined &&
  value !== "" &&
  Number.isFinite(Number(value));

export const renderPurchaseOrderEmail = (purchaseOrder, supplier) => {
  const rows = purchaseOrder.items.map((item, index) => `
    <tr style="background:${index % 2 ? "#f8fafc" : "#ffffff"}">
      <td style="padding:12px 10px;border-bottom:1px solid #e8edf4;color:#172554;font-weight:600">${escapeHtml(item.productName)}</td>
      <td style="padding:12px 10px;border-bottom:1px solid #e8edf4;color:#475569;white-space:nowrap">${escapeHtml(item.sku || "—")}</td>
      <td style="padding:12px 10px;border-bottom:1px solid #e8edf4;text-align:right;color:#172554">${escapeHtml(item.quantityOrdered)}</td>
      <td style="padding:12px 10px;border-bottom:1px solid #e8edf4;color:#475569">${escapeHtml(item.unit || "—")}</td>
      <td style="padding:12px 10px;border-bottom:1px solid #e8edf4;text-align:right;white-space:nowrap;color:#172554">${formatCurrency(item.unitCost)}</td>
      <td style="padding:12px 10px;border-bottom:1px solid #e8edf4;text-align:right;white-space:nowrap;color:#475569">${escapeHtml(item.taxRate)}%<br><span style="font-size:11px;color:#64748b">${formatCurrency(item.lineTax)}</span></td>
      <td style="padding:12px 10px;border-bottom:1px solid #e8edf4;text-align:right;white-space:nowrap;color:#172554;font-weight:700">${formatCurrency(item.lineTotal)}</td>
    </tr>`).join("");
  const supplierName =
    supplier.companyName && supplier.companyName !== supplier.name
      ? `${supplier.name} (${supplier.companyName})`
      : supplier.name;
  const subject = `New Purchase Order - ${purchaseOrder.poNumber} - SmartMart`;
  const expectedDelivery = formatDate(purchaseOrder.expectedDeliveryDate);
  const orderDate = formatDate(purchaseOrder.orderDate);
  const status = displayStatus(purchaseOrder.status);
  const statusTone = {
    Approved: { background: "#dcfce7", color: "#166534" },
    Pending: { background: "#fef3c7", color: "#92400e" },
    Draft: { background: "#e2e8f0", color: "#334155" },
    Cancelled: { background: "#fee2e2", color: "#991b1b" },
    "Partially Received": { background: "#dbeafe", color: "#1e40af" },
    Received: { background: "#dcfce7", color: "#166534" }
  }[status] || { background: "#e2e8f0", color: "#334155" };
  const addressLines = formatAddress(supplier);
  const supplierDetails = [
    `Supplier: ${supplierName}`,
    supplier.contactPerson ? `Contact: ${supplier.contactPerson}` : "",
    supplier.email ? `Email: ${supplier.email}` : "",
    supplier.phone ? `Phone: ${supplier.phone}` : "",
    supplier.alternatePhone ? `Alternate phone: ${supplier.alternatePhone}` : "",
    supplier.gstin ? `GSTIN: ${supplier.gstin}` : "",
    ...addressLines
  ].filter(Boolean);
  const discountAmount = purchaseOrder.discountAmount;
  const additionalCharges = purchaseOrder.additionalCharges;
  const deliveryAddress = purchaseOrder.deliveryAddress?.trim();
  const paymentTerms = purchaseOrder.paymentTerms?.trim();
  const notes = purchaseOrder.notes?.trim();
  const textItems = purchaseOrder.items.map((item) =>
    `${item.productName}${item.sku ? ` (SKU: ${item.sku})` : ""} | Qty ${item.quantityOrdered} ${item.unit || ""} | Unit price ${formatCurrency(item.unitCost)} | GST ${item.taxRate}% (${formatCurrency(item.lineTax)}) | Line total ${formatCurrency(item.lineTotal)}`
  );
  const text = [
    "SMARTMART | PURCHASE ORDER",
    "",
    `Purchase Order: ${purchaseOrder.poNumber}`,
    `Order date: ${orderDate}`,
    `Status: ${status}`,
    "",
    `Dear ${supplierName},`,
    "",
    "Please review the purchase order and reply to confirm the order and delivery schedule.",
    "",
    "SUPPLIER",
    ...supplierDetails,
    "",
    "ORDER ITEMS",
    ...textItems,
    "",
    `Subtotal: ${formatCurrency(purchaseOrder.subtotal)}`,
    hasOptionalAmount(discountAmount) ? `Discount: ${formatCurrency(discountAmount)}` : "",
    `GST: ${formatCurrency(purchaseOrder.taxAmount)}`,
    hasOptionalAmount(additionalCharges) ? `Additional charges: ${formatCurrency(additionalCharges)}` : "",
    `Grand total: ${formatCurrency(purchaseOrder.totalAmount)}`,
    expectedDelivery ? `Expected delivery: ${expectedDelivery}` : "",
    deliveryAddress ? `Delivery address: ${deliveryAddress}` : "",
    paymentTerms ? `Payment terms: ${paymentTerms}` : "",
    notes ? `Notes: ${notes}` : "",
    "",
    "Thank you for your continued partnership.",
    "SmartMart Procurement Team",
    "",
    "This email contains a Purchase Order from SmartMart."
  ].filter(Boolean).join("\n");

  const html = `<!doctype html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>
@media only screen and (max-width:640px) {
  .email-shell { width:100% !important; }
  .email-pad { padding-left:16px !important; padding-right:16px !important; }
  .po-table th,.po-table td { padding:8px 5px !important; font-size:11px !important; }
  .po-number { font-size:23px !important; }
}
</style></head>
<body style="margin:0;padding:0;background:#f1f5f9;color:#1e293b;font-family:Arial,Helvetica,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f1f5f9">
    <tr><td align="center" style="padding:24px 10px">
      <table role="presentation" class="email-shell" width="760" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:760px;background:#ffffff;border:1px solid #dfe6ef;border-radius:10px;overflow:hidden">
        <tr><td class="email-pad" style="padding:24px 32px;background:#173b70;color:#ffffff">
          <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:2px">SMARTMART</p>
          <p style="margin:9px 0 0;font-size:22px;font-weight:700">Purchase Order</p>
          <p class="po-number" style="margin:7px 0 0;font-size:27px;font-weight:700;letter-spacing:.3px">${escapeHtml(purchaseOrder.poNumber)}</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:24px 32px 8px">
          <p style="margin:0 0 8px;font-size:16px;line-height:24px">Dear <strong>${escapeHtml(supplierName)}</strong>,</p>
          <p style="margin:0;color:#475569;font-size:14px;line-height:22px">Please review this order and reply to confirm product availability and the delivery schedule.</p>
        </td></tr>
        <tr><td class="email-pad" style="padding:18px 32px 8px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e2e8f0;background:#f8fafc">
            <tr>
              <td style="padding:13px 15px;border-bottom:1px solid #e2e8f0">
                <span style="display:block;color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:.7px">Order date</span>
                <strong style="display:block;margin-top:5px;font-size:14px">${escapeHtml(orderDate)}</strong>
              </td>
              <td align="right" style="padding:13px 15px;border-bottom:1px solid #e2e8f0">
                <span style="display:block;color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:.7px">Status</span>
                <span style="display:inline-block;margin-top:5px;padding:5px 10px;border-radius:14px;background:${statusTone.background};color:${statusTone.color};font-size:12px;font-weight:700">${escapeHtml(status)}</span>
              </td>
            </tr>
            ${expectedDelivery ? `<tr><td colspan="2" style="padding:12px 15px"><span style="color:#64748b;font-size:12px">Expected delivery</span><strong style="margin-left:8px;font-size:13px">${escapeHtml(expectedDelivery)}</strong></td></tr>` : ""}
          </table>
        </td></tr>
        <tr><td class="email-pad" style="padding:20px 32px 4px">
          <p style="margin:0 0 10px;color:#173b70;font-size:13px;font-weight:700;letter-spacing:.6px;text-transform:uppercase">Supplier information</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #e8edf4">
            ${supplierDetails.map((detail) => `<tr><td style="padding:7px 0;border-bottom:1px solid #e8edf4;color:#475569;font-size:13px;line-height:19px">${escapeHtml(detail)}</td></tr>`).join("")}
          </table>
        </td></tr>
        <tr><td class="email-pad" style="padding:22px 32px 4px">
          <p style="margin:0 0 10px;color:#173b70;font-size:13px;font-weight:700;letter-spacing:.6px;text-transform:uppercase">Items in this order</p>
          <div style="width:100%;overflow-x:auto">
          <table role="presentation" class="po-table" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;font-size:12px">
            <thead><tr style="background:#edf3fa;color:#334155;text-align:left">
              <th style="padding:11px 10px;font-size:11px">Product</th>
              <th style="padding:11px 10px;font-size:11px">SKU</th>
              <th style="padding:11px 10px;text-align:right;font-size:11px">Qty</th>
              <th style="padding:11px 10px;font-size:11px">Unit</th>
              <th style="padding:11px 10px;text-align:right;font-size:11px">Purchase price</th>
              <th style="padding:11px 10px;text-align:right;font-size:11px">GST</th>
              <th style="padding:11px 10px;text-align:right;font-size:11px">Line total</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
          </div>
        </td></tr>
        <tr><td class="email-pad" style="padding:18px 32px 8px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr><td valign="top" style="padding:8px 12px 8px 0;color:#475569;font-size:12px;line-height:19px">
              ${deliveryAddress ? `<p style="margin:0 0 9px"><strong style="color:#173b70">Delivery address</strong><br>${escapeHtml(deliveryAddress)}</p>` : ""}
              ${paymentTerms ? `<p style="margin:0 0 9px"><strong style="color:#173b70">Payment terms</strong><br>${escapeHtml(paymentTerms)}</p>` : ""}
              ${notes ? `<p style="margin:0"><strong style="color:#173b70">Purchase notes</strong><br>${escapeHtml(notes).replace(/\n/g, "<br>")}</p>` : ""}
            </td>
            <td valign="top" align="right" style="width:260px;padding:8px 0 8px 12px">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:13px">
                <tr><td style="padding:6px 0;color:#475569">Subtotal</td><td align="right" style="padding:6px 0;color:#172554">${formatCurrency(purchaseOrder.subtotal)}</td></tr>
                ${hasOptionalAmount(discountAmount) ? `<tr><td style="padding:6px 0;color:#475569">Discount</td><td align="right" style="padding:6px 0;color:#172554">${formatCurrency(discountAmount)}</td></tr>` : ""}
                <tr><td style="padding:6px 0;color:#475569">GST</td><td align="right" style="padding:6px 0;color:#172554">${formatCurrency(purchaseOrder.taxAmount)}</td></tr>
                ${hasOptionalAmount(additionalCharges) ? `<tr><td style="padding:6px 0;color:#475569">Additional charges</td><td align="right" style="padding:6px 0;color:#172554">${formatCurrency(additionalCharges)}</td></tr>` : ""}
                <tr><td style="padding:11px 0;border-top:2px solid #173b70;color:#173b70;font-size:14px;font-weight:700">Grand total</td><td align="right" style="padding:11px 0;border-top:2px solid #173b70;color:#173b70;font-size:16px;font-weight:700;white-space:nowrap">${formatCurrency(purchaseOrder.totalAmount)}</td></tr>
              </table>
            </td></tr>
          </table>
        </td></tr>
        <tr><td class="email-pad" style="padding:14px 32px 24px">
          <p style="margin:0;color:#334155;font-size:14px;line-height:22px">Thank you for your continued partnership. We appreciate your prompt confirmation.</p>
          <p style="margin:14px 0 0;color:#172554;font-size:13px;line-height:20px;font-weight:700">Sincerely,<br>SmartMart Procurement Team</p>
        </td></tr>
        <tr><td align="center" class="email-pad" style="padding:16px 32px;background:#f8fafc;border-top:1px solid #e2e8f0;color:#64748b;font-size:11px;line-height:18px">
          This email contains a Purchase Order issued by SmartMart. Please retain it for your records.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  return { subject, html, text };
};

export const sendPurchaseOrderEmail = async (purchaseOrder, supplier) => {
  const email = supplier.email.trim();
  const productIds = purchaseOrder.items
    .map((item) => item.productId?._id || item.productId)
    .filter(Boolean);
  const products = productIds.length
    ? await Product.find({ _id: { $in: productIds } })
        .select("_id unit")
        .lean()
    : [];
  const unitsByProductId = new Map(
    products.map((product) => [String(product._id), product.unit])
  );
  const purchaseOrderData = typeof purchaseOrder.toObject === "function"
    ? purchaseOrder.toObject()
    : purchaseOrder;
  const purchaseOrderWithUnits = {
    ...purchaseOrderData,
    items: purchaseOrderData.items.map((item) => ({
      ...item,
      unit: item.unit || unitsByProductId.get(
        String(item.productId?._id || item.productId)
      )
    }))
  };
  const message = renderPurchaseOrderEmail(purchaseOrderWithUnits, supplier);
  await sendEmail({
    to: email,
    ...message
  });
};
