import { formatCurrency } from "../../utils/formatCurrency";

/**
 * ThermalReceipt - Professional 80mm/58mm thermal receipt component
 * Generates supermarket-style receipts (D-Mart, Reliance Smart, Big Bazaar format)
 *
 * Props:
 * - sale: Sale object from checkoutSale API response
 * - cashier: Cashier name (optional, falls back to sale.soldBy)
 * - width: "80mm" | "58mm" - thermal paper width
 * - showQR: boolean - show QR code placeholder for UPI/digital receipt
 */

// Print styles for thermal receipts (global) - defined outside component
const ThermalPrintStyles = () => (
  <style jsx global>{`
    /* Thermal Receipt Print Styles (80mm/58mm) */
    @media print {
      body[data-receipt-type="thermal"] .thermal-receipt-print {
        display: block !important;
        visibility: visible !important;
        position: absolute;
        left: 0;
        top: 0;
        width: 80mm;
        max-width: 80mm;
        padding: 0;
        margin: 0;
      }

      body[data-receipt-type="thermal"] .a4-receipt {
        display: none !important;
        visibility: hidden !important;
      }

      body[data-receipt-type="thermal"] > *:not(.thermal-receipt-print):not(.a4-receipt) {
        display: none !important;
      }

      @page {
        margin: 0;
        size: 80mm auto;
      }

      .thermal-receipt {
        width: 80mm;
        max-width: 80mm;
        font-size: 10px;
        line-height: 1.3;
      }

      .thermal-receipt.w-58mm {
        width: 58mm;
        max-width: 58mm;
        font-size: 9px;
      }

      @page {
        size: 58mm auto;
      }
    }

    /* Screen preview styles */
    @media screen {
      .thermal-receipt-print {
        display: none !important;
        visibility: hidden !important;
        position: absolute;
        left: -9999px;
        top: -9999px;
        height: 0;
        width: 0;
        overflow: hidden;
        pointer-events: none;
      }
    }
  `}</style>
);

// Barcode pattern - deterministic heights for stable rendering
const BARCODE_PATTERN = [
  16, 12, 14, 10, 15, 11, 13, 16, 12, 14,
  10, 15, 11, 13, 16, 12, 14, 10, 15, 11,
  13, 16, 12, 14, 10, 15, 11, 13, 16, 12, 14, 10
];
const BARCODE_OPACITY = [
  0.9, 0.85, 0.95, 0.88, 0.92, 0.87, 0.93, 0.9, 0.85, 0.95,
  0.88, 0.92, 0.87, 0.93, 0.9, 0.85, 0.95, 0.88, 0.92, 0.87,
  0.93, 0.9, 0.85, 0.95, 0.88, 0.92, 0.87, 0.93, 0.9, 0.85, 0.95, 0.88
];

// Helper function for rounding
const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export const ThermalReceipt = ({
  sale,
  cashier = "",
  width = "80mm",
  showQR = true,
}) => {
  if (!sale) return null;

  // Format date/time in Indian format
  const formatDateTime = (dateString) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "UTC",
    }).format(date);
  };

  // Get store info from sale or use defaults
  const storeName = sale.storeName || "SmartMart";
  const storeAddress = sale.storeAddress || "SmartMart Store";
  const storePhone = sale.storePhone || "";
  const storeGSTIN = sale.storeGSTIN || "";
  const invoiceNumber = sale.saleNumber || sale._id?.toString().slice(-8).toUpperCase() || "—";
  const invoiceDate = formatDateTime(sale.saleDate);
  const cashierName = cashier || sale.soldBy?.name || "Cashier";
  const customerName = sale.customerName || "Walk-in Customer";
  const customerMobile = sale.customerMobile || "";
  const notes = sale.notes || "";

  // Payment info
  const payment = sale.payments?.[0] || {};
  const paymentMode = payment.mode || "cash";
  const paymentRef = payment.reference || "";
  const paidAmount = Number.isFinite(payment.amount) ? payment.amount : sale.totalAmount;

  // Calculate change for cash payments
  const changeAmount = paymentMode === "cash" && Number.isFinite(payment.amount)
    ? Math.max(0, round2(payment.amount - sale.totalAmount))
    : 0;

  const items = sale.items || [];

  // Group tax breakdown by rate for display
  const taxBreakdown = sale.taxBreakdown || [];
  const totalTax = sale.taxTotal || 0;

  // Subtotal before any discounts
  const subtotal = sale.subtotal || 0;
  const manualDiscountAmount = sale.discount?.amount || 0;
  const couponDiscountAmount = sale.couponDiscountAmount || 0;
  const loyaltyRedeemedAmount = sale.loyaltyRedeemedAmount || 0;
  const loyaltyEarnedPoints = sale.loyaltyEarnedPoints || 0;
  const couponCode = sale.coupon?.code || "";
  const totalAmount = sale.totalAmount || 0;

  return (
    <>
      <ThermalPrintStyles />
      <div
        id="thermal-receipt"
        className={`thermal-receipt ${width === "58mm" ? "w-[58mm] w-58mm" : "w-[80mm]"} mx-auto`}
        role="contentinfo"
        aria-label="Thermal receipt"
      >
        <style jsx>{`
          /* Thermal Receipt Base Styles (Screen & Print) */
          .thermal-receipt {
            font-family: 'JetBrains Mono', 'Fira Code', 'Consolas', 'Monospace', monospace;
            font-size: 11px;
            line-height: 1.35;
            color: #1a1a1a;
            background: #fff;
            padding: 0;
            margin: 0;
          }

          /* Screen preview styles */
          @media screen {
            .thermal-receipt {
              box-shadow: 0 2px 12px rgba(0,0,0,0.1);
              border-radius: 4px;
              max-width: 100%;
            }
          }

          /* Print styles within component scope */
          @media print {
            .thermal-receipt {
              width: 100%;
              max-width: none;
              padding: 0;
              margin: 0;
              font-size: 10px;
            }

            .thermal-receipt.w-58mm {
              font-size: 9px;
            }
          }

          /* Layout sections */
          .section { margin-bottom: 4px; }
          .section-divider {
            border-top: 1px dashed #666;
            margin: 4px 0;
            height: 0;
          }
          .section-divider-bold {
            border-top: 2px solid #333;
            margin: 4px 0;
            height: 0;
          }

          /* Text alignment */
          .text-center { text-align: center; }
          .text-right { text-align: right; }
          .text-left { text-align: left; }

          /* Font sizes */
          .fs-title { font-size: 14px; font-weight: 700; }
          .fs-subtitle { font-size: 11px; font-weight: 600; }
          .fs-body { font-size: 10px; }
          .fs-small { font-size: 9px; }
          .fs-tiny { font-size: 8px; }

          /* Font weights */
          .fw-bold { font-weight: 700; }
          .fw-medium { font-weight: 500; }
          .fw-normal { font-weight: 400; }

          /* Spacing */
          .mb-1 { margin-bottom: 2px; }
          .mb-2 { margin-bottom: 4px; }
          .mt-1 { margin-top: 2px; }
          .mt-2 { margin-top: 4px; }
          .py-1 { padding-top: 2px; padding-bottom: 2px; }

          /* Flex utilities */
          .flex { display: flex; }
          .flex-col { flex-direction: column; }
          .justify-between { justify-content: space-between; }
          .items-center { align-items: center; }
          .gap-1 { gap: 4px; }
          .gap-2 { gap: 8px; }

          /* Item row */
          .item-row {
            display: flex;
            flex-wrap: wrap;
            gap: 2px;
            margin-bottom: 2px;
          }
          .item-name {
            flex: 1;
            min-width: 0;
            word-break: break-word;
            overflow-wrap: anywhere;
          }
          .item-qty-price {
            white-space: nowrap;
            font-variant-numeric: tabular-nums;
          }
          .item-total {
            white-space: nowrap;
            font-variant-numeric: tabular-nums;
            text-align: right;
            min-width: 48px;
          }

          /* Totals row */
          .total-row {
            display: flex;
            justify-content: space-between;
            margin: 2px 0;
            font-variant-numeric: tabular-nums;
          }
          .total-row.grand {
            font-weight: 700;
            font-size: 12px;
            border-top: 1px dashed #333;
            border-bottom: 1px dashed #333;
            padding: 4px 0;
            margin: 4px 0;
          }
          .total-row.highlight {
            font-weight: 600;
          }

          /* QR Code placeholder */
          .qr-placeholder {
            width: 32mm;
            height: 32mm;
            border: 1px solid #ccc;
            display: flex;
            align-items: center;
            justify-content: center;
            margin: 4px auto;
            background: #fafafa;
          }
          .qr-placeholder svg { width: 28mm; height: 28mm; }

          /* Barcode placeholder */
          .barcode-placeholder {
            height: 16px;
            display: flex;
            gap: 1px;
            justify-content: center;
            margin: 4px 0;
          }
          .barcode-bar {
            width: 2px;
            background: #000;
          }

          /* Dashed line utility */
          .dashed { border-top: 1px dashed #666; margin: 4px 0; }
          .dashed-bold { border-top: 2px solid #333; margin: 4px 0; }

          /* Color utilities */
          .text-success { color: #22c55e; }
          .text-warning { color: #f59e0b; }

          /* 58mm adjustments */
          @media (max-width: 60mm) {
            .thermal-receipt { font-size: 9px; }
            .fs-title { font-size: 12px; }
            .fs-subtitle { font-size: 10px; }
            .fs-body { font-size: 9px; }
            .fs-small { font-size: 8px; }
            .fs-tiny { font-size: 7px; }
            .item-total { min-width: 40px; }
          }
        `}</style>

        {/* ===== HEADER SECTION ===== */}
        <div className="section text-center">
          <div className="fs-title fw-bold mb-1">{storeName}</div>
          <div className="fs-body text-center">{storeAddress}</div>
          {storePhone && <div className="fs-small mt-1">Tel: {storePhone}</div>}
          {storeGSTIN && <div className="fs-small mt-1">GSTIN: {storeGSTIN}</div>}
        </div>

        <div className="section-divider-bold" />

        {/* ===== INVOICE INFO ===== */}
        <div className="section fs-body">
          <div className="flex justify-between">
            <span>Invoice No:</span>
            <span className="fw-bold">{invoiceNumber}</span>
          </div>
          <div className="flex justify-between mt-1">
            <span>Date:</span>
            <span className="fw-bold">{invoiceDate}</span>
          </div>
          <div className="flex justify-between mt-1">
            <span>Cashier:</span>
            <span className="fw-bold">{cashierName}</span>
          </div>
          {customerName !== "Walk-in Customer" && (
            <div className="flex justify-between mt-1">
              <span>Customer:</span>
              <span className="fw-bold text-right" style={{ maxWidth: "60%" }}>{customerName}</span>
            </div>
          )}
          {customerMobile && (
            <div className="fs-small flex justify-between mt-1" style={{ color: "#666" }}>
              <span>Mobile:</span>
              <span>{customerMobile}</span>
            </div>
          )}
        </div>

        <div className="section-divider" />

        {/* ===== ITEMS HEADER ===== */}
        <div className="section fs-small fw-bold">
          <div className="flex justify-between">
            <span className="item-name">Item</span>
            <span className="item-qty-price">Qty × Rate</span>
            <span className="item-total">Amount</span>
          </div>
        </div>

        <div className="section-divider" />

        {/* ===== ITEMS LIST ===== */}
        <div className="section fs-body">
          {items.map((item, index) => (
            <div key={index} className="item-row">
              <div className="item-name fw-medium">
                {item.productName || item.name}
              </div>
              {item.sku && (
                <div className="fs-small item-name" style={{ color: "#666" }}>
                  SKU: {item.sku}
                </div>
              )}
              <div className="item-qty-price">
                {item.quantity} {item.unit || "pcs"} × {formatCurrency(item.unitSellingPrice || item.sellingPrice || 0)}
              </div>
              <div className="item-total fw-medium">
                {formatCurrency(item.lineTotal || 0)}
              </div>

              {/* Line discount display */}
              {(item.lineDiscount > 0 || item.manualLineDiscount > 0 || item.lineCouponDiscount > 0) && (
                <div className="fs-small item-name text-success" style={{ width: "100%", marginTop: "1px" }}>
                  Less Discount: -{formatCurrency(item.lineDiscount || (item.manualLineDiscount || 0) + (item.lineCouponDiscount || 0))}
                </div>
              )}

              {/* Tax breakdown per item (compact) */}
              {item.taxBreakdown && item.taxBreakdown.totalTax > 0 && (
                <div className="fs-tiny item-name" style={{ color: "#666", width: "100%" }}>
                  GST {item.taxRate}%: {formatCurrency(item.taxBreakdown.totalTax)}
                  {item.taxBreakdown.cgstAmount && (
                    <> (CGST: {formatCurrency(item.taxBreakdown.cgstAmount)}, SGST: {formatCurrency(item.taxBreakdown.sgstAmount)}) </>
                  )}
                  {item.taxBreakdown.igstAmount && (
                    <> (IGST: {formatCurrency(item.taxBreakdown.igstAmount)}) </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="section-divider-bold" />

        {/* ===== TOTALS SECTION ===== */}
        <div className="section fs-body">
          <div className="total-row">
            <span>Subtotal ({items.length} items)</span>
            <span>{formatCurrency(subtotal)}</span>
          </div>

          {manualDiscountAmount > 0 && (
            <div className="total-row highlight text-success">
              <span>Manual Discount{typeof sale.discount?.value === "number" ? ` (${sale.discount.type === "percentage" ? sale.discount.value + "%" : "Fixed"})` : ""}</span>
              <span>-{formatCurrency(manualDiscountAmount)}</span>
            </div>
          )}

          {couponDiscountAmount > 0 && (
            <div className="total-row highlight text-success">
              <span>Coupon Discount {couponCode ? `(${couponCode})` : ""}</span>
              <span>-{formatCurrency(couponDiscountAmount)}</span>
            </div>
          )}

          {loyaltyRedeemedAmount > 0 && (
            <div className="total-row highlight text-warning">
              <span>Loyalty Redeemed ({sale.loyaltyRedeemedPoints || 0} pts)</span>
              <span>-{formatCurrency(loyaltyRedeemedAmount)}</span>
            </div>
          )}

          <div className="total-row">
            <span>Taxable Amount</span>
            <span>{formatCurrency(sale.taxableAmount || 0)}</span>
          </div>

          {/* Tax breakdown */}
          {taxBreakdown.length > 0 && taxBreakdown.map((tax, idx) => (
            <div key={idx} className="total-row fs-small" style={{ color: "#444", paddingLeft: "8px" }}>
              <span>GST {tax.taxRate}% on {formatCurrency(tax.taxableAmount)}</span>
              <span>{formatCurrency(tax.totalTax)}</span>
            </div>
          ))}

          {taxBreakdown.length === 0 && totalTax > 0 && (
            <div className="total-row fs-small" style={{ color: "#444", paddingLeft: "8px" }}>
              <span>Total Tax</span>
              <span>{formatCurrency(totalTax)}</span>
            </div>
          )}

          <div className="total-row grand">
            <span>TOTAL PAYABLE</span>
            <span>{formatCurrency(totalAmount)}</span>
          </div>
        </div>

        <div className="section-divider-bold" />

        {/* ===== PAYMENT SECTION ===== */}
        <div className="section fs-body">
          <div className="total-row">
            <span>Mode</span>
            <span className="fw-bold capitalize">{paymentMode}</span>
          </div>

          {paymentRef && (
            <div className="total-row fs-small" style={{ color: "#666" }}>
              <span>Ref</span>
              <span>{paymentRef}</span>
            </div>
          )}

          <div className="total-row">
            <span>Amount Paid</span>
            <span className="fw-bold">{formatCurrency(paidAmount)}</span>
          </div>

          {changeAmount > 0 && (
            <div className="total-row highlight">
              <span>Change</span>
              <span className="fw-bold">{formatCurrency(changeAmount)}</span>
            </div>
          )}

          {paymentMode !== "cash" && Number.isFinite(sale.totalAmount) && paidAmount < sale.totalAmount && (
            <div className="total-row highlight" style={{ color: "#ef4444" }}>
              <span>Balance Due</span>
              <span className="fw-bold">{formatCurrency(round2(sale.totalAmount - paidAmount))}</span>
            </div>
          )}
        </div>

        {notes && (
          <>
            <div className="section-divider" />
            <div className="section fs-small" style={{ color: "#666" }}>
              <div className="fw-bold mb-1">Remarks:</div>
              <div className="text-left">{notes}</div>
            </div>
          </>
        )}

        <div className="section-divider-bold" />

        {/* ===== LOYALTY & FOOTER ===== */}
        {loyaltyEarnedPoints > 0 && (
          <div className="section text-center fs-small text-success">
            <div className="fw-bold">You earned {loyaltyEarnedPoints} loyalty points!</div>
          </div>
        )}

        {/* ===== QR CODE PLACEHOLDER ===== */}
        {showQR && width !== "58mm" && (
          <div className="section text-center qr-section">
            <div className="fs-tiny mb-1" style={{ color: "#999" }}>Scan for digital copy</div>
            <div className="qr-placeholder" aria-label="QR code for digital receipt">
              <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
                <rect width="100" height="100" fill="white"/>
                <g fill="#000">
                  {/* Quiet zone + finder patterns (simplified visual) */}
                  <rect x="10" y="10" width="28" height="28"/>
                  <rect x="14" y="14" width="20" height="20" fill="white"/>
                  <rect x="18" y="18" width="12" height="12"/>

                  <rect x="62" y="10" width="28" height="28"/>
                  <rect x="66" y="14" width="20" height="20" fill="white"/>
                  <rect x="70" y="18" width="12" height="12"/>

                  <rect x="10" y="62" width="28" height="28"/>
                  <rect x="14" y="66" width="20" height="20" fill="white"/>
                  <rect x="18" y="70" width="12" height="12"/>

                  {/* Timing patterns */}
                  <rect x="38" y="10" width="24" height="2"/>
                  <rect x="10" y="38" width="2" height="24"/>

                  {/* Data modules (random pattern for visual) */}
                  <rect x="38" y="14" width="2" height="2"/>
                  <rect x="42" y="14" width="2" height="2"/>
                  <rect x="46" y="14" width="2" height="2"/>
                  <rect x="50" y="14" width="2" height="2"/>
                  <rect x="54" y="14" width="2" height="2"/>
                  <rect x="58" y="14" width="2" height="2"/>

                  <rect x="38" y="18" width="2" height="2"/>
                  <rect x="46" y="18" width="2" height="2"/>
                  <rect x="54" y="18" width="2" height="2"/>

                  <rect x="40" y="22" width="2" height="2"/>
                  <rect x="44" y="22" width="2" height="2"/>
                  <rect x="48" y="22" width="2" height="2"/>
                  <rect x="52" y="22" width="2" height="2"/>
                  <rect x="56" y="22" width="2" height="2"/>
                </g>
              </svg>
            </div>
            <div className="fs-tiny mt-1" style={{ color: "#999" }}>
              {sale.saleNumber || sale._id?.toString().slice(-12)}
            </div>
          </div>
        )}

        {/* ===== BARCODE PLACEHOLDER ===== */}
        <div className="section text-center">
          <div className="barcode-placeholder" aria-label="Barcode for invoice number">
            {BARCODE_PATTERN.map((height, i) => (
              <div key={i} className="barcode-bar" style={{
                height: `${height}px`,
                opacity: BARCODE_OPACITY[i]
              }} />
            ))}
          </div>
          <div className="fs-tiny text-center" style={{ color: "#666", marginTop: "2px" }}>
            {invoiceNumber}
          </div>
        </div>

        <div className="section-divider" />

        {/* ===== THANK YOU / FOOTER ===== */}
        <div className="section text-center fs-small">
          <div className="fw-bold mb-1">Thank You for Shopping!</div>
          <div className="fs-tiny" style={{ color: "#666" }}>Visit Again</div>

          <div className="fs-tiny mt-2" style={{ color: "#999" }}>
            Goods once sold will not be taken back<br/>
            or exchanged without valid bill.
          </div>

          <div className="fs-tiny mt-2" style={{ color: "#999" }}>
            For queries: support@smartmart.com
          </div>

          <div className="fs-tiny mt-2" style={{ color: "#ccc" }}>
            Powered by SmartMart POS
          </div>
        </div>

        {/* Cut line for thermal printer */}
        <div className="section text-center" style={{ marginTop: "8px" }}>
          <div className="dashed" />
          <div className="fs-tiny text-center" style={{ color: "#ccc", letterSpacing: "4px" }}>
            ✂ ✂ ✂ CUT HERE ✂ ✂ ✂
          </div>
          <div className="dashed" />
        </div>
      </div>
    </>
  );
};

export default ThermalReceipt;