import { formatCurrency } from "../../utils/formatCurrency";
import { formatDateTime } from "../../utils/formatDateTime";

const cashierName = (sale, fallback) =>
  sale.soldBy?.name || fallback || "—";

const TaxDetails = ({ entries }) => {
  if (!Array.isArray(entries) || entries.length === 0) {
    return <p className="text-sm text-slate-500">Tax breakdown unavailable.</p>;
  }

  return (
    <div className="space-y-2">
      {entries.map((entry, index) => {
        const breakdown = entry.taxBreakdown || {};
        return (
          <div
            key={`${entry.taxRate}-${index}`}
            className="flex flex-col gap-1 border-b border-dashed border-slate-200 pb-2 last:border-b-0"
          >
            <div className="flex justify-between gap-3">
              <span>GST {entry.taxRate}% · taxable</span>
              <span>{formatCurrency(entry.taxableAmount)}</span>
            </div>
            {breakdown.cgstAmount != null && (
              <div className="flex justify-between gap-3 text-slate-600">
                <span>CGST</span>
                <span>{formatCurrency(breakdown.cgstAmount)}</span>
              </div>
            )}
            {breakdown.sgstAmount != null && (
              <div className="flex justify-between gap-3 text-slate-600">
                <span>SGST</span>
                <span>{formatCurrency(breakdown.sgstAmount)}</span>
              </div>
            )}
            {breakdown.igstAmount != null && (
              <div className="flex justify-between gap-3 text-slate-600">
                <span>IGST</span>
                <span>{formatCurrency(breakdown.igstAmount)}</span>
              </div>
            )}
            <div className="flex justify-between gap-3 font-medium">
              <span>Total GST</span>
              <span>{formatCurrency(breakdown.totalTax)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const SaleReceipt = ({ sale, cashier }) => {
  const items = Array.isArray(sale.items) ? sale.items : [];
  const quantity = items.reduce((total, item) => total + item.quantity, 0);

  return (
    <article
      className="invoice-print mx-auto w-full max-w-4xl rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm sm:p-8"
      aria-label={`Receipt for sale ${sale.saleNumber}`}
    >
      <header className="border-b border-slate-200 pb-5 text-center">
        <p className="text-2xl font-black tracking-tight">SmartMart</p>
        <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500">
          Sales receipt
        </p>
      </header>

      <section className="grid gap-3 border-b border-slate-200 py-4 text-sm sm:grid-cols-2">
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

      {sale.notes && (
        <p className="border-b border-slate-200 py-2.5 text-xs text-slate-600">
          <span className="font-semibold text-slate-800">Order notes:</span>{" "}
          {sale.notes}
        </p>
      )}

      <div className="receipt-table-wrap overflow-x-auto">
        <table className="receipt-table w-full min-w-[620px] border-b border-slate-200 text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-600">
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
                className="border-b border-slate-100 align-top last:border-b-0"
              >
                <td className="py-3 pr-3">
                  <p className="font-semibold">{item.productName}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    SKU {item.sku}
                    {item.barcode ? ` · Barcode ${item.barcode}` : ""}
                  </p>
                </td>
                <td className="px-2 py-3 text-right">
                  {item.quantity} {item.unit}
                </td>
                <td className="px-2 py-3 text-right">
                  {formatCurrency(item.unitSellingPrice)}
                </td>
                <td className="px-2 py-3 text-right">
                  {formatCurrency(item.lineDiscount)}
                </td>
                <td className="px-2 py-3 text-right">
                  {formatCurrency(item.taxBreakdown?.totalTax)}
                  <span className="block text-[11px] text-slate-500">
                    GST {item.taxRate}%
                  </span>
                </td>
                <td className="py-3 pl-2 text-right font-semibold">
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
            className="border-b border-dashed border-slate-300 py-3 last:border-b-0"
          >
            <p className="font-semibold">{item.productName}</p>
            <p className="text-xs text-slate-500">
              {item.sku}
              {item.barcode ? ` · ${item.barcode}` : ""}
            </p>
            <div className="mt-1 flex justify-between gap-2">
              <span>
                {item.quantity} {item.unit} × {formatCurrency(item.unitSellingPrice)}
              </span>
              <span className="font-semibold">{formatCurrency(item.lineTotal)}</span>
            </div>
            <div className="mt-1 flex justify-between gap-2 text-xs text-slate-600">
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
            <p className="mt-2 text-xs text-amber-700">
              Store tax jurisdiction is not configured; GST is shown as a total.
            </p>
          )}
        </div>

        <dl className="ml-auto w-full max-w-sm space-y-2 text-sm">
          <div className="flex justify-between gap-4 text-slate-600">
            <dt>Total items</dt>
            <dd>{quantity}</dd>
          </div>
          <div className="flex justify-between gap-4 text-slate-600">
            <dt>Subtotal</dt>
            <dd>{formatCurrency(sale.subtotal)}</dd>
          </div>
          <div className="flex justify-between gap-4 text-slate-600">
            <dt>Total discount</dt>
            <dd>-{formatCurrency(sale.totalDiscount)}</dd>
          </div>
          {sale.discount?.amount > 0 && (
            <div className="flex justify-between gap-4 text-xs text-slate-500">
              <dt>Manual discount</dt>
              <dd>-{formatCurrency(sale.discount.amount)}</dd>
            </div>
          )}
          {sale.coupon && (
            <div className="flex justify-between gap-4 text-xs text-slate-500">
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
            <p className="text-right text-[11px] text-slate-400">
              {sale.coupon.description}
            </p>
          )}
          <div className="flex justify-between gap-4 text-slate-600">
            <dt>Taxable amount</dt>
            <dd>{formatCurrency(sale.taxableAmount)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 text-slate-600">
            <dt>Total tax</dt>
            <dd>{formatCurrency(sale.taxTotal)}</dd>
          </div>
          {sale.loyaltyRedeemedAmount > 0 && (
            <div className="flex justify-between gap-4 text-amber-700">
              <dt>Loyalty points redemption ({sale.loyaltyRedeemedPoints})</dt>
              <dd>-{formatCurrency(sale.loyaltyRedeemedAmount)}</dd>
            </div>
          )}
          {sale.loyaltyEarnedPoints > 0 && (
            <div className="flex justify-between gap-4 text-emerald-700">
              <dt>Loyalty points earned</dt>
              <dd>{sale.loyaltyEarnedPoints} points</dd>
            </div>
          )}
          <div className="flex justify-between gap-4 border-t-2 border-slate-900 pt-3 text-base font-bold">
            <dt>Final payable amount</dt>
            <dd>{formatCurrency(sale.totalAmount)}</dd>
          </div>
        </dl>
      </section>

      <footer className="border-t border-dashed border-slate-300 pt-4 text-center text-sm text-slate-600">
        Thank you for shopping with us!
      </footer>
    </article>
  );
};
