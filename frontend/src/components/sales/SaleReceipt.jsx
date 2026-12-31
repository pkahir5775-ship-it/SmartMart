import { formatCurrency } from "../../utils/formatCurrency";
import { formatDateTime } from "../../utils/formatDateTime";

const cashierName = (sale, fallback) =>
  sale.soldBy?.name || fallback || "—";

/* Print styles for both A4 and Thermal receipts */
const PrintStyles = () => (
  <style jsx global>{`
    /* A4 Receipt Print Styles */
    @media print {
      body[data-receipt-type="a4"] .a4-receipt {
        display: block !important;
        visibility: visible !important;
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        max-width: none;
        padding: 0;
        margin: 0;
      }

      body[data-receipt-type="a4"] .thermal-receipt-print {
        display: none !important;
        visibility: hidden !important;
      }

      /* Hide everything except the active receipt */
      body[data-receipt-type="a4"] > *:not(.a4-receipt):not(.thermal-receipt-print) {
        display: none !important;
      }

      @page {
        margin: 15mm;
        size: A4;
      }

      .invoice-print {
        box-shadow: none;
        border: none;
        border-radius: 0;
        padding: 0;
        max-width: none;
      }
    }

    /* Thermal Receipt Print Styles (80mm) */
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
    }

    /* Screen styles - hide both print sources by default */
    @media screen {
      .receipt-print-source {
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

const TaxDetails = ({ entries }) => {
  if (!Array.isArray(entries) || entries.length === 0) {
    return <p className="text-sm text-content-muted">Tax breakdown unavailable.</p>;
  }

  return (
    <div className="space-y-2">
      {entries.map((entry, index) => {
        const breakdown = entry.taxBreakdown || {};
        return (
          <div
            key={`${entry.taxRate}-${index}`}
            className="flex flex-col gap-1 border-b border-dashed border-outline pb-2 last:border-b-0"
          >
            <div className="flex justify-between gap-3">
              <span>GST {entry.taxRate}% · taxable</span>
              <span className="tabular-nums">{formatCurrency(entry.taxableAmount)}</span>
            </div>
            {breakdown.cgstAmount != null && (
              <div className="flex justify-between gap-3 text-neutral-600">
                <span>CGST</span>
                <span className="tabular-nums">{formatCurrency(breakdown.cgstAmount)}</span>
              </div>
            )}
            {breakdown.sgstAmount != null && (
              <div className="flex justify-between gap-3 text-neutral-600">
                <span>SGST</span>
                <span className="tabular-nums">{formatCurrency(breakdown.sgstAmount)}</span>
              </div>
            )}
            {breakdown.igstAmount != null && (
              <div className="flex justify-between gap-3 text-neutral-600">
                <span>IGST</span>
                <span className="tabular-nums">{formatCurrency(breakdown.igstAmount)}</span>
              </div>
            )}
            <div className="flex justify-between gap-3 font-medium text-content">
              <span>Total GST</span>
              <span className="tabular-nums">{formatCurrency(breakdown.totalTax)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const SaleReceipt = ({ sale, cashier }) => {
  const items = Array.isArray(sale.items) ? sale.items : [];
  const payment = sale.payments?.[0];
  const paymentMethodLabel =
    payment?.mode === "razorpay"
      ? "Razorpay"
      : payment?.mode
        ? `${payment.mode[0].toUpperCase()}${payment.mode.slice(1)}`
        : "Unpaid";
  const quantity = items.reduce((total, item) => total + item.quantity, 0);

  return (
    <>
      <PrintStyles />
      <article
      className="invoice-print mx-auto w-full max-w-4xl rounded-card border border-outline bg-surface p-4 text-content shadow-card sm:p-8"
      aria-label={`Receipt for sale ${sale.saleNumber}`}
    >
      <header className="border-b border-outline pb-5 text-center">
        <p className="text-2xl font-black tracking-tight">SmartMart</p>
        <p className="mt-1 text-xs uppercase tracking-[0.18em] text-content-muted">
          Sales receipt
        </p>
      </header>

      <section className="grid gap-3 border-b border-outline py-4 text-sm sm:grid-cols-2">
        <div>
          <p>
            <span className="font-semibold">Sale number:</span> {sale.saleNumber}
          </p>
          <p className="mt-1">
            <span className="font-semibold">Date:</span>{" "}
            {formatDateTime(sale.saleDate || sale.createdAt)}
          </p>
        </div>
        <div className="sm:text-right">
          <p>
            <span className="font-semibold">Cashier:</span>{" "}
            {cashierName(sale, cashier)}
          </p>
          <p className="mt-1">
            <span className="font-semibold">Customer:</span>{" "}
            {sale.customerName || "Walk-in Customer"}
          </p>
          {sale.customerMobile && (
            <p className="mt-1">
              <span className="font-semibold">Mobile:</span> {sale.customerMobile}
            </p>
          )}
        </div>
      </section>
      <section className="flex flex-wrap justify-between gap-2 border-b border-outline py-2.5 text-xs">
        <span>
          <strong>Payment method:</strong> {paymentMethodLabel}
        </span>
        {payment?.reference && (
          <span className="font-mono break-all">
            <strong className="font-sans">Payment reference:</strong>{" "}
            {payment.reference}
          </span>
        )}
      </section>

      {sale.notes && (
        <p className="border-b border-outline py-2.5 text-xs text-neutral-600">
          <span className="font-semibold text-content">Order notes:</span>{" "}
          {sale.notes}
        </p>
      )}

      <div className="receipt-table-wrap overflow-x-auto">
        <table className="receipt-table w-full min-w-[620px] border-b border-outline text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-outline text-content-muted">
              <th className="py-3 pr-3 font-semibold">Product</th>
              <th className="px-2 py-3 text-right font-semibold">Qty</th>
              <th className="px-2 py-3 text-right font-semibold">Unit price</th>
              <th className="px-2 py-3 text-right font-semibold">Discount</th>
              <th className="px-2 py-3 text-right font-semibold">Tax</th>
              <th className="py-3 pl-2 text-right font-semibold">Line total</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr
                key={`${item.sku}-${index}`}
                className="border-b border-neutral-100 align-top last:border-b-0"
              >
                <td className="py-3 pr-3">
                  <p className="font-semibold text-content">{item.productName}</p>
                  <p className="mt-1 text-[11px] text-content-muted">
                    SKU {item.sku}
                    {item.barcode ? ` · Barcode ${item.barcode}` : ""}
                  </p>
                </td>
                <td className="px-2 py-3 text-right tabular-nums">
                  {item.quantity} {item.unit}
                </td>
                <td className="px-2 py-3 text-right tabular-nums">
                  {formatCurrency(item.unitSellingPrice)}
                </td>
                <td className="px-2 py-3 text-right tabular-nums">
                  {formatCurrency(item.lineDiscount)}
                </td>
                <td className="px-2 py-3 text-right tabular-nums">
                  {formatCurrency(item.taxBreakdown?.totalTax)}
                  <span className="block text-[11px] text-content-muted">
                    GST {item.taxRate}%
                  </span>
                </td>
                <td className="py-3 pl-2 text-right font-semibold tabular-nums">
                  {formatCurrency(item.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="receipt-thermal-items">
        {items.map((item, index) => (
          <section
            key={`${item.sku}-${index}`}
            className="border-b border-dashed border-neutral-300 py-3 last:border-b-0"
          >
            <p className="font-semibold">{item.productName}</p>
            <p className="text-xs text-content-muted">
              {item.sku}
              {item.barcode ? ` · ${item.barcode}` : ""}
            </p>
            <div className="mt-1 flex justify-between gap-2">
              <span>
                {item.quantity} {item.unit} × {formatCurrency(item.unitSellingPrice)}
              </span>
              <span className="font-semibold tabular-nums">{formatCurrency(item.lineTotal)}</span>
            </div>
            <div className="mt-1 flex justify-between gap-2 text-xs text-neutral-600">
              <span>Discount {formatCurrency(item.lineDiscount)}</span>
              <span>GST {item.taxRate}% · {formatCurrency(item.taxBreakdown?.totalTax)}</span>
            </div>
          </section>
        ))}
      </div>

      <section className="grid gap-6 py-5 sm:grid-cols-2">
        <div className="text-sm">
          <h2 className="mb-2 font-semibold">Tax breakdown</h2>
          <TaxDetails entries={sale.taxBreakdown} />
          {sale.taxBreakdown?.some(
            (entry) => entry.taxBreakdown?.taxType === "unconfigured"
          ) && (
            <p className="mt-2 text-xs text-warning-700">
              Store tax jurisdiction is not configured; GST is shown as a total.
            </p>
          )}
        </div>

        <dl className="ml-auto w-full max-w-sm space-y-2 text-sm tabular-nums">
          <div className="flex justify-between gap-4 text-neutral-600">
            <dt>Total items</dt>
            <dd>{quantity}</dd>
          </div>
          <div className="flex justify-between gap-4 text-neutral-600">
            <dt>Subtotal</dt>
            <dd>{formatCurrency(sale.subtotal)}</dd>
          </div>
          <div className="flex justify-between gap-4 text-neutral-600">
            <dt>Total discount</dt>
            <dd>-{formatCurrency(sale.totalDiscount)}</dd>
          </div>
          {sale.discount?.amount > 0 && (
            <div className="flex justify-between gap-4 text-xs text-content-muted">
              <dt>Manual discount</dt>
              <dd>-{formatCurrency(sale.discount.amount)}</dd>
            </div>
          )}
          {sale.coupon && (
            <div className="flex justify-between gap-4 text-xs text-content-muted">
              <dt>
                Coupon {sale.coupon.code}
                {sale.coupon.discountType === "percentage"
                  ? ` (${sale.coupon.discountValue}%)`
                  : " (fixed)"}
              </dt>
              <dd>-{formatCurrency(sale.coupon.discountAmount)}</dd>
            </div>
          )}
          {sale.coupon?.description && (
            <p className="text-right text-[11px] text-neutral-400">
              {sale.coupon.description}
            </p>
          )}
          <div className="flex justify-between gap-4 text-neutral-600">
            <dt>Taxable amount</dt>
            <dd>{formatCurrency(sale.taxableAmount)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-outline pt-2 text-neutral-600">
            <dt>Total tax</dt>
            <dd>{formatCurrency(sale.taxTotal)}</dd>
          </div>
          <div className="flex justify-between gap-4 text-neutral-600">
            <dt>Payment method</dt>
            <dd>{paymentMethodLabel}</dd>
          </div>
          {payment?.reference && (
            <div className="flex justify-between gap-4 text-xs text-content-muted">
              <dt>Payment reference</dt>
              <dd className="break-all text-right font-mono">
                {payment.reference}
              </dd>
            </div>
          )}
          {sale.loyaltyRedeemedAmount > 0 && (
            <div className="flex justify-between gap-4 text-warning-700">
              <dt>Loyalty points redemption ({sale.loyaltyRedeemedPoints})</dt>
              <dd>-{formatCurrency(sale.loyaltyRedeemedAmount)}</dd>
            </div>
          )}
          {sale.loyaltyEarnedPoints > 0 && (
            <div className="flex justify-between gap-4 text-success-700">
              <dt>Loyalty points earned</dt>
              <dd>{sale.loyaltyEarnedPoints} points</dd>
            </div>
          )}
          <div className="flex justify-between gap-4 border-t-2 border-neutral-900 pt-3 text-base font-bold text-content">
            <dt>Final payable amount</dt>
            <dd>{formatCurrency(sale.totalAmount)}</dd>
          </div>
        </dl>
      </section>

      <footer className="border-t border-dashed border-neutral-300 pt-4 text-center text-sm text-neutral-600">
        Thank you for shopping with us!
      </footer>
    </article>
    </>
  );
};
