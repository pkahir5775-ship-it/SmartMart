import { Link } from "react-router-dom";
import { CheckCircle2, Eye, Plus, Printer, ReceiptText } from "lucide-react";
import { Button } from "../common/Button";
import { SaleReceipt } from "../sales/SaleReceipt";
import { ThermalReceipt } from "../sales/ThermalReceipt";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDateTime } from "../../utils/formatDateTime";

const SaleTaxBreakdown = ({ entries }) => {
  if (!Array.isArray(entries) || entries.length === 0) {
    return <p className="text-sm text-content-muted">Tax breakdown unavailable.</p>;
  }

  return (
    <div className="space-y-3">
      {entries.map((entry) => {
        const breakdown = entry.taxBreakdown || {};
        return (
          <div
            key={entry.taxRate}
            className="rounded-control border border-outline bg-neutral-50 p-3 text-sm"
          >
            <div className="flex justify-between gap-3 font-medium text-content">
              <span>
                GST {entry.taxRate}% · taxable {formatCurrency(entry.taxableAmount)}
              </span>
              <span>{formatCurrency(breakdown.totalTax)}</span>
            </div>
            {breakdown.cgstAmount !== null &&
              breakdown.cgstAmount !== undefined &&
              breakdown.sgstAmount !== null &&
              breakdown.sgstAmount !== undefined && (
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-neutral-600">
                  <span>CGST {formatCurrency(breakdown.cgstAmount)}</span>
                  <span>SGST {formatCurrency(breakdown.sgstAmount)}</span>
                </div>
              )}
            {breakdown.igstAmount !== null &&
              breakdown.igstAmount !== undefined && (
                <p className="mt-2 text-xs text-neutral-600">
                  IGST {formatCurrency(breakdown.igstAmount)}
                </p>
              )}
            {breakdown.taxType === "unconfigured" && (
              <p className="mt-2 text-xs text-warning-700">
                Store tax jurisdiction is not configured; GST is shown as a total.
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
};

export const SaleConfirmation = ({ sale, cashier, onStartNewSale }) => {
  const saleDate = sale.saleDate || sale.createdAt;
  const payment = sale.payments?.[0];
  const paymentMethodLabel =
    payment?.mode === "razorpay"
      ? "Razorpay"
      : payment?.mode
        ? `${payment.mode[0].toUpperCase()}${payment.mode.slice(1)}`
        : "Unpaid";
  const discountLabel =
    sale.discount?.type === "percentage"
      ? ` (${sale.discount.value}%)`
      : sale.discount?.type === "fixed"
        ? " (fixed)"
        : "";

  const handlePrintReceipt = (type = "a4") => {
    // Set the receipt type on the body for CSS to pick up
    document.body.setAttribute("data-receipt-type", type);
    window.print();
    // Reset after print dialog closes
    setTimeout(() => {
      document.body.removeAttribute("data-receipt-type");
    }, 1000);
  };

  return (
    <>
    <section
      role="status"
      aria-label="Sale confirmation"
      className="mb-5 overflow-hidden rounded-panel border border-success-200 bg-surface shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-success-200/70 bg-gradient-to-r from-success-50 via-emerald-50/60 to-surface px-4 py-4 sm:px-6">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-success-600 text-white shadow-xs ring-4 ring-success-100"
          >
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-success-800">
              Sale {sale.saleNumber} confirmed
            </h2>
            <p className="mt-0.5 text-sm text-success-800/90">
              {formatDateTime(saleDate)} · {sale.customerName}
              {sale.customerMobile ? ` · ${sale.customerMobile}` : ""}
            </p>
            {sale.notes && (
              <p className="mt-1 text-xs text-success-800/80">
                Notes: {sale.notes}
              </p>
            )}
            <p className="mt-1 text-xs text-success-800/75">
              Payment: {paymentMethodLabel}
              {payment?.reference ? ` · Ref ${payment.reference}` : ""}
            </p>
          </div>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {sale._id && (
            <Link
              to={`/sales/${sale._id}`}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-control border border-outline bg-surface px-4 py-2 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <Eye className="h-4 w-4" />
              View receipt
            </Link>
          )}
          <Button variant="outline" onClick={() => handlePrintReceipt("a4")}>
            <Printer className="h-4 w-4" />
            Print A4 receipt
          </Button>
          <Button variant="outline" onClick={() => handlePrintReceipt("thermal")}>
            <ReceiptText className="h-4 w-4" />
            Print thermal receipt
          </Button>
          <Button onClick={onStartNewSale}>
            <Plus className="h-4 w-4" />
            Start new sale
          </Button>
        </div>
      </div>

      <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
        <div>
          <h3 className="mb-3 text-sm font-semibold text-content">
            Sold items
          </h3>
          {Array.isArray(sale.items) && sale.items.length > 0 ? (
            <ul className="divide-y divide-neutral-100">
              {sale.items.map((item) => (
                <li key={item.productId} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-content">{item.productName}</p>
                      <p className="mt-1 text-xs text-content-muted">
                        SKU {item.sku}
                        {item.barcode ? ` · Barcode ${item.barcode}` : ""}
                      </p>
                      <p className="mt-1 text-xs text-neutral-600">
                        {item.quantity} {item.unit} × {formatCurrency(item.unitSellingPrice)}
                      </p>
                    </div>
                    <p className="font-semibold text-content">
                      {formatCurrency(item.lineTotal)}
                    </p>
                  </div>
                  <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-neutral-600 min-[360px]:grid-cols-2 sm:grid-cols-4">
                    <span>Subtotal {formatCurrency(item.lineSubtotal)}</span>
                    <span>Discount {formatCurrency(item.lineDiscount)}</span>
                    <span>Taxable {formatCurrency(item.taxableAmount)}</span>
                    <span>GST {item.taxRate}% · {formatCurrency(item.taxBreakdown?.totalTax)}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-content-muted">Item details were not returned.</p>
          )}
        </div>

        <aside className="rounded-card border border-outline bg-neutral-50/50 p-4">
          <h3 className="mb-3 text-sm font-semibold text-content">
            Confirmed bill
          </h3>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3 text-neutral-600">
              <dt>Quantity</dt>
              <dd>{sale.items?.reduce((total, item) => total + item.quantity, 0) ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-3 text-neutral-600">
              <dt>Payment method</dt>
              <dd>{paymentMethodLabel}</dd>
            </div>
            {payment?.reference && (
              <div className="flex justify-between gap-3 break-all text-xs text-content-muted">
                <dt>Payment reference</dt>
                <dd className="text-right font-mono">{payment.reference}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 text-neutral-600">
              <dt>Subtotal</dt>
              <dd>{formatCurrency(sale.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-3 text-neutral-600">
              <dt>Total discount{discountLabel}</dt>
              <dd>-{formatCurrency(sale.totalDiscount)}</dd>
            </div>
            {sale.discount?.amount > 0 && sale.coupon && (
              <div className="space-y-1 text-xs text-content-muted">
                <div className="flex justify-between gap-3">
                  <dt>Manual discount</dt>
                  <dd>-{formatCurrency(sale.discount.amount)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>
                    Coupon {sale.coupon.code}
                    {sale.coupon.discountType === "percentage"
                      ? ` (${sale.coupon.discountValue}%)`
                      : " (fixed)"}
                  </dt>
                  <dd>-{formatCurrency(sale.coupon.discountAmount)}</dd>
                </div>
              </div>
            )}
            {sale.coupon && !sale.discount?.amount && (
              <div className="flex justify-between gap-3 text-xs text-content-muted">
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
              <p className="text-right text-xs text-content-muted">
                {sale.coupon.description}
              </p>
            )}
            <div className="flex justify-between gap-3 text-neutral-600">
              <dt>Taxable amount</dt>
              <dd>{formatCurrency(sale.taxableAmount)}</dd>
            </div>
          </dl>

          <div className="my-3 border-t border-neutral-200 pt-3">
            <SaleTaxBreakdown entries={sale.taxBreakdown} />
          </div>

          <dl className="space-y-2 border-t border-neutral-200 pt-3 text-sm">
            <div className="flex justify-between gap-3 text-neutral-600">
              <dt>Total tax</dt>
              <dd>{formatCurrency(sale.taxTotal)}</dd>
            </div>
            {sale.loyaltyRedeemedAmount > 0 && (
              <div className="flex justify-between gap-3 text-warning-700">
                <dt>Redeemed loyalty points ({sale.loyaltyRedeemedPoints})</dt>
                <dd>-{formatCurrency(sale.loyaltyRedeemedAmount)}</dd>
              </div>
            )}
            {sale.loyaltyEarnedPoints > 0 && (
              <div className="flex justify-between gap-3 text-success-700">
                <dt>Points earned</dt>
                <dd>+{sale.loyaltyEarnedPoints}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 border-t border-neutral-200 pt-3 text-base font-bold text-content">
              <dt>Final payable amount</dt>
              <dd>{formatCurrency(sale.totalAmount)}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </section>
    {/* A4 Receipt - shown during print when data-receipt-type is "a4" */}
    <div
      className="receipt-print-source a4-receipt"
      aria-hidden="true"
      data-receipt-type="a4"
    >
      <SaleReceipt sale={sale} cashier={cashier} />
    </div>

    {/* Thermal Receipt - shown during print when data-receipt-type is "thermal" */}
    <div
      className="receipt-print-source thermal-receipt-print"
      aria-hidden="true"
      data-receipt-type="thermal"
    >
      <ThermalReceipt sale={sale} cashier={cashier} width="80mm" showQR={true} />
    </div>
    </>
  );
};
