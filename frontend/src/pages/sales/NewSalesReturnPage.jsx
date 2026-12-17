import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Search, RotateCcw } from "lucide-react";
import { createSalesReturn, getReturnableSale } from "../../api/salesReturns.api";
import { Button } from "../../components/common/Button";
import { ErrorState } from "../../components/common/ErrorState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDateTime } from "../../utils/formatDateTime";
import {
  calculateReturnPreview,
  getRemainingReturnableQuantity,
  getDefaultReturnBatchSelections,
  isReturnBatchSelectionValid,
  isValidReturnQuantity
} from "../../utils/salesReturnCalculations";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const inputClassName =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

const returnStatusLabel = (item) =>
  item.quarantineStockId?.status || item.stockStatus || "restocked";

export const NewSalesReturnPage = () => {
  const [searchParams] = useSearchParams();
  const saleIdFromUrl = searchParams.get("saleId") || "";
  const [saleNumberInput, setSaleNumberInput] = useState("");
  const [saleData, setSaleData] = useState(null);
  const [loadedUrlSaleId, setLoadedUrlSaleId] = useState("");
  const [quantities, setQuantities] = useState({});
  const [batchSelections, setBatchSelections] = useState({});
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const requestKeyRef = useRef(null);
  const loadedUrlSaleIdRef = useRef("");
  const refreshReturnableSale = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.SALES_CHANGED, DASHBOARD_EVENTS.SALES_RETURNS_CHANGED],
    refreshReturnableSale,
  );

  const loadSale = async ({ saleId = "", saleNumber = "" }) => {
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await getReturnableSale(
        saleId ? { saleId } : { saleNumber: saleNumber.trim() }
      );
      setSaleData(response.data);
      setQuantities({});
      setBatchSelections(
        getDefaultReturnBatchSelections(response.data.sale?.items)
      );
    } catch (requestError) {
      setSaleData(null);
      setError(requestError.message || "Unable to find a completed sale.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!saleIdFromUrl) return undefined;
    let active = true;
    getReturnableSale({ saleId: saleIdFromUrl })
      .then((response) => {
        if (!active) return;
        setSaleData(response.data);
        if (loadedUrlSaleIdRef.current !== saleIdFromUrl) {
          setQuantities({});
          setBatchSelections(
            getDefaultReturnBatchSelections(response.data.sale?.items)
          );
          loadedUrlSaleIdRef.current = saleIdFromUrl;
        }
        setLoadedUrlSaleId(saleIdFromUrl);
      })
      .catch((requestError) => {
        if (!active) return;
        setSaleData(null);
        setError(requestError.message || "Unable to find a completed sale.");
        setLoadedUrlSaleId(saleIdFromUrl);
      });
    return () => {
      active = false;
    };
  }, [saleIdFromUrl, refreshKey]);

  useEffect(() => {
    if (saleIdFromUrl || refreshKey === 0 || !saleData?.sale?._id) {
      return undefined;
    }
    let active = true;
    getReturnableSale({ saleId: saleData.sale._id })
      .then((response) => {
        if (active) {
          setSaleData(response.data);
          setError("");
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message || "Unable to refresh return eligibility.");
        }
      });
    return () => {
      active = false;
    };
  }, [refreshKey, saleData?.sale?._id, saleIdFromUrl]);

  const sale = saleData?.sale;
  const loadingSaleFromUrl =
    Boolean(saleIdFromUrl) && loadedUrlSaleId !== saleIdFromUrl;
  const isLoading = loading || loadingSaleFromUrl;
  const returnPreviews = useMemo(() => {
    if (!sale) return [];
    return sale.items.map((item, index) => {
      const rawQuantity = quantities[index] ?? "";
      if (rawQuantity === "") return null;
      const quantity = Number(rawQuantity);
      if (!isValidReturnQuantity(quantity, getRemainingReturnableQuantity(item))) {
        return { invalid: true };
      }
      try {
        return calculateReturnPreview(item, quantity);
      } catch {
        return { invalid: true };
      }
    });
  }, [sale, quantities]);
  const selectedItems = useMemo(
    () =>
      returnPreviews.flatMap((preview, saleItemIndex) =>
        preview && !preview.invalid
          ? [{
              saleItemIndex,
              quantity: preview.quantity,
              batchId: batchSelections[saleItemIndex] || ""
            }]
          : []
      ),
    [returnPreviews, batchSelections]
  );
  const hasInvalidQuantity = returnPreviews.some((preview) => preview?.invalid);
  const hasMissingBatch = selectedItems.some((item) => !item.batchId);
  const totals = returnPreviews.reduce(
    (summary, preview) => {
      if (!preview || preview.invalid) return summary;
      summary.subtotalAmount =
        Math.round((summary.subtotalAmount + preview.subtotalAmount + Number.EPSILON) * 100) / 100;
      summary.discountAmount =
        Math.round((summary.discountAmount + preview.discountAmount + Number.EPSILON) * 100) / 100;
      summary.taxTotal =
        Math.round((summary.taxTotal + preview.taxTotal + Number.EPSILON) * 100) / 100;
      summary.refundAmount =
        Math.round((summary.refundAmount + preview.refundAmount + Number.EPSILON) * 100) / 100;
      return summary;
    },
    { subtotalAmount: 0, discountAmount: 0, taxTotal: 0, refundAmount: 0 }
  );

  const handleSaleSearch = (event) => {
    event.preventDefault();
    if (saleNumberInput.trim()) loadSale({ saleNumber: saleNumberInput });
  };

  const handleSubmitReturn = async (event) => {
    event.preventDefault();
    if (
      !sale ||
      selectedItems.length === 0 ||
      hasInvalidQuantity ||
      hasMissingBatch ||
      saving
    ) return;
    setSaving(true);
    setError("");
    setMessage("");
    const payload = {
      saleId: sale._id,
      items: selectedItems,
      reason: reason.trim()
    };
    const fingerprint = JSON.stringify(payload);
    try {
      if (requestKeyRef.current?.fingerprint !== fingerprint) {
        if (!globalThis.crypto?.randomUUID) {
          throw new Error("This browser cannot create a secure return request key.");
        }
        requestKeyRef.current = {
          fingerprint,
          key: globalThis.crypto.randomUUID()
        };
      }
      const response = await createSalesReturn(
        payload,
        requestKeyRef.current.key
      );
      const createdReturn = response.data.salesReturn;
      requestKeyRef.current = null;
      await loadSale({ saleId: sale._id });
      setMessage(
        `Return ${createdReturn.returnNumber} recorded. Refund tracking is pending/manual; returned stock was added to sellable inventory.`
      );
      setQuantities({});
    } catch (requestError) {
      setError(requestError.message || "Unable to record this sales return.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
        <PageBanner
          title="New sales return"
          subtitle="Find the original completed sale and return eligible quantities at their saved sale values."
          actions={
            <Link
              to="/returns"
              className="inline-flex min-h-10 items-center gap-2 rounded-control border border-outline bg-surface px-4 text-sm font-medium text-neutral-700 shadow-xs transition-colors hover:bg-neutral-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Return history
            </Link>
          }
        />

        <form
          onSubmit={handleSaleSearch}
          className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end"
        >
          <label className="min-w-0 flex-1">
            <span className="mb-1.5 block text-xs font-medium text-slate-600">
              Original sale number
            </span>
            <input
              className={inputClassName}
              value={saleNumberInput}
              onChange={(event) => setSaleNumberInput(event.target.value)}
              placeholder="e.g. SALE-20261210-0001"
              maxLength={40}
            />
          </label>
          <Button type="submit" disabled={!saleNumberInput.trim() || isLoading}>
            <Search className="h-4 w-4" />
            Find sale
          </Button>
        </form>

        {error && <ErrorState message={error} />}
        {message && (
          <p
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {message}
          </p>
        )}
        {isLoading && <LoadingState label="Loading original sale..." />}

        {sale && !isLoading && (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Original completed sale
                  </p>
                  <h2 className="mt-1 font-mono text-lg font-bold text-slate-900">
                    {sale.saleNumber}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {formatDateTime(sale.saleDate)} · {sale.customerName || "Walk-in Customer"}
                  </p>
                </div>
                <div className="rounded-xl bg-indigo-50 px-4 py-3 text-right">
                  <p className="text-xs text-indigo-700">Original total</p>
                  <p className="text-lg font-bold text-indigo-900">
                    {formatCurrency(sale.totalAmount)}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmitReturn} className="mt-4 space-y-4">
                <div className="no-scrollbar overflow-x-auto rounded-xl border border-slate-200/80">
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Product</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Purchased</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Returned</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Remaining</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Unit price</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Line discount</th>
                        <th className="px-3 py-2.5 text-right font-semibold">GST</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Return qty</th>
                        <th className="px-3 py-2.5 font-semibold">Restock batch</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sale.items.map((item, index) => {
                        const preview = returnPreviews[index];
                        const remaining = getRemainingReturnableQuantity(item);
                        return (
                          <tr key={`${item.productId}-${index}`}>
                            <td className="px-3 py-3">
                              <p className="font-medium text-slate-900">{item.productName}</p>
                              <p className="mt-0.5 font-mono text-xs text-slate-500">{item.sku}</p>
                              {preview?.invalid && (
                                <p className="mt-1 text-xs text-rose-600">
                                  Enter a whole quantity from 1 to {remaining}.
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums">{item.quantity}</td>
                            <td className="px-3 py-3 text-right tabular-nums">{item.returnedQuantity}</td>
                            <td className="px-3 py-3 text-right font-semibold tabular-nums">{remaining}</td>
                            <td className="px-3 py-3 text-right whitespace-nowrap">{formatCurrency(item.unitSellingPrice)}</td>
                            <td className="px-3 py-3 text-right whitespace-nowrap">{formatCurrency(item.lineDiscount)}</td>
                            <td className="px-3 py-3 text-right whitespace-nowrap">
                              {formatCurrency(item.taxBreakdown?.totalTax)}
                              <span className="block text-xs text-slate-500">{item.taxRate}%</span>
                              {item.taxBreakdown?.taxType === "intrastate" && (
                                <span className="block text-[10px] text-slate-500">
                                  CGST {formatCurrency(item.taxBreakdown.cgstAmount)} · SGST {formatCurrency(item.taxBreakdown.sgstAmount)}
                                </span>
                              )}
                              {item.taxBreakdown?.taxType === "interstate" && (
                                <span className="block text-[10px] text-slate-500">
                                  IGST {formatCurrency(item.taxBreakdown.igstAmount)}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right">
                              <input
                                aria-label={`Return quantity for ${item.productName}`}
                                className={`${inputClassName} ml-auto w-24 text-right`}
                                type="number"
                                min="1"
                                max={remaining}
                                step="1"
                                value={quantities[index] ?? ""}
                                disabled={remaining === 0}
                                aria-invalid={Boolean(preview?.invalid)}
                                onChange={(event) =>
                                  setQuantities((current) => ({
                                    ...current,
                                    [index]: event.target.value
                                  }))
                                }
                              />
                            </td>
                            <td className="px-3 py-3">
                              {item.returnBatchOptions?.length ? (
                                <>
                                  <select
                                    aria-label={`Restock batch for ${item.productName}`}
                                    className={inputClassName}
                                    value={batchSelections[index] || ""}
                                    disabled={item.returnBatchOptions.length === 1}
                                    onChange={(event) =>
                                      setBatchSelections((current) => ({
                                        ...current,
                                        [index]: event.target.value
                                      }))
                                    }
                                  >
                                    {item.returnBatchOptions.length > 1 && (
                                      <option value="">Select existing batch</option>
                                    )}
                                    {item.returnBatchOptions.map((batch) => (
                                      <option key={batch._id} value={batch._id}>
                                        {batch.batchNo} · {batch.quantity} in stock
                                        {batch.expiryDate
                                          ? ` · expires ${formatDateTime(batch.expiryDate)}`
                                          : " · no expiry"}
                                      </option>
                                    ))}
                                  </select>
                                  {item.returnBatchOptions.length === 1 && (
                                    <p className="mt-1 text-xs text-slate-500">
                                      Only eligible batch: {item.returnBatchOptions[0].batchNo}
                                    </p>
                                  )}
                                </>
                              ) : (
                                <p className="max-w-52 text-xs text-rose-700">
                                  {item.returnBatchError || "No eligible existing batch is available."}
                                </p>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(240px,0.7fr)]">
                  <label>
                    <span className="mb-1.5 block text-xs font-medium text-slate-600">
                      Return reason
                    </span>
                    <textarea
                      className="min-h-24 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"
                      value={reason}
                      maxLength={120}
                      onChange={(event) => setReason(event.target.value)}
                      placeholder="Optional: describe why the items are being returned"
                    />
                  </label>
                  <dl className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
                    {sale.coupon && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-600">
                          Coupon {sale.coupon.code} ({sale.coupon.discountType})
                        </dt>
                        <dd className="font-medium tabular-nums">
                          {formatCurrency(sale.coupon.discountAmount)}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-600">Returned subtotal</dt>
                      <dd className="font-medium tabular-nums">{formatCurrency(totals.subtotalAmount)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-600">Original discounts</dt>
                      <dd className="font-medium tabular-nums">−{formatCurrency(totals.discountAmount)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-600">GST returned</dt>
                      <dd className="font-medium tabular-nums">{formatCurrency(totals.taxTotal)}</dd>
                    </div>
                    <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 text-base">
                      <dt className="font-semibold text-slate-900">Refund amount</dt>
                      <dd className="font-bold text-indigo-700 tabular-nums">{formatCurrency(totals.refundAmount)}</dd>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-500">
                      Amounts are derived from the saved sale. Refunds remain pending/manual. Returned stock is added to the selected existing, non-expired inventory batch.
                    </p>
                  </dl>
                </div>
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={
                      saving ||
                      selectedItems.length === 0 ||
                      hasInvalidQuantity ||
                      hasMissingBatch ||
                      selectedItems.some(({ saleItemIndex, batchId }) =>
                        !isReturnBatchSelectionValid(
                          sale.items[saleItemIndex],
                          batchId
                        )
                      )
                    }
                  >
                    {saving ? (
                      "Recording return..."
                    ) : (
                      <>
                        <RotateCcw className="h-4 w-4" />
                        Record return
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <h2 className="font-semibold text-slate-900">Previous returns</h2>
              {saleData.previousReturns.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No returns have been recorded for this sale.</p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100">
                  {saleData.previousReturns.map((previousReturn) => (
                    <div key={previousReturn._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="font-mono text-sm font-semibold text-slate-800">
                          {previousReturn.returnNumber}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDateTime(previousReturn.returnDate)} · {previousReturn.items.map((item) => `${item.productName} × ${item.quantity} (${returnStatusLabel(item)})`).join(", ")}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-slate-900">{formatCurrency(previousReturn.refundAmount)}</p>
                        <p className="text-xs text-amber-700">Refund {previousReturn.refundStatus}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </PageTransition>
  );
};
