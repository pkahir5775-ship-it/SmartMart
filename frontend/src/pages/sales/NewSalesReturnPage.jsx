import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Search, RotateCcw } from "lucide-react";
import { createSalesReturn, getReturnableSale } from "../../api/salesReturns.api";
import { Button } from "../../components/common/Button";
import { ErrorState } from "../../components/common/ErrorState";
import { LoadingState } from "../../components/common/LoadingState";
import { NoticeBanner } from "../../components/common/NoticeBanner";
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

const inputClassName = "sm-input";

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
          className="sm-filter-bar flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <label className="min-w-0 flex-1">
            <span className="mb-1.5 block text-xs font-medium text-content-muted">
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
          <NoticeBanner
            tone="success"
            message={message}
            onDismiss={() => setMessage("")}
          />
        )}
        {isLoading && <LoadingState label="Loading original sale..." />}

        {sale && !isLoading && (
          <>
            <section className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline pb-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-content-muted">
                    Original completed sale
                  </p>
                  <h2 className="mt-1 font-mono text-lg font-bold text-content">
                    {sale.saleNumber}
                  </h2>
                  <p className="mt-1 text-sm text-content-muted">
                    {formatDateTime(sale.saleDate)} · {sale.customerName || "Walk-in Customer"}
                  </p>
                </div>
                <div className="rounded-card border border-primary-200/70 bg-primary-50 px-4 py-3 text-right">
                  <p className="text-xs font-medium text-primary-700">Original total</p>
                  <p className="text-lg font-bold text-primary-900 tabular-nums">
                    {formatCurrency(sale.totalAmount)}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmitReturn} className="mt-4 space-y-4">
                <div className="sm-table-wrap shadow-none">
                  <table className="sm-table min-w-[900px]">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th className="text-right">Purchased</th>
                        <th className="text-right">Returned</th>
                        <th className="text-right">Remaining</th>
                        <th className="text-right">Unit price</th>
                        <th className="text-right">Line discount</th>
                        <th className="text-right">GST</th>
                        <th className="text-right">Return qty</th>
                        <th>Restock batch</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sale.items.map((item, index) => {
                        const preview = returnPreviews[index];
                        const remaining = getRemainingReturnableQuantity(item);
                        return (
                          <tr key={`${item.productId}-${index}`}>
                            <td>
                              <p className="font-medium text-content">{item.productName}</p>
                              <p className="mt-0.5 font-mono text-xs text-content-muted">{item.sku}</p>
                              {preview?.invalid && (
                                <p className="mt-1 text-xs text-danger-600">
                                  Enter a whole quantity from 1 to {remaining}.
                                </p>
                              )}
                            </td>
                            <td className="text-right tabular-nums">{item.quantity}</td>
                            <td className="text-right tabular-nums">{item.returnedQuantity}</td>
                            <td className="text-right font-semibold tabular-nums">{remaining}</td>
                            <td className="text-right whitespace-nowrap tabular-nums">{formatCurrency(item.unitSellingPrice)}</td>
                            <td className="text-right whitespace-nowrap tabular-nums">{formatCurrency(item.lineDiscount)}</td>
                            <td className="text-right whitespace-nowrap tabular-nums">
                              {formatCurrency(item.taxBreakdown?.totalTax)}
                              <span className="block text-xs text-content-muted">{item.taxRate}%</span>
                              {item.taxBreakdown?.taxType === "intrastate" && (
                                <span className="block text-[10px] text-content-muted">
                                  CGST {formatCurrency(item.taxBreakdown.cgstAmount)} · SGST {formatCurrency(item.taxBreakdown.sgstAmount)}
                                </span>
                              )}
                              {item.taxBreakdown?.taxType === "interstate" && (
                                <span className="block text-[10px] text-content-muted">
                                  IGST {formatCurrency(item.taxBreakdown.igstAmount)}
                                </span>
                              )}
                            </td>
                            <td className="text-right">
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
                            <td>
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
                                    <p className="mt-1 text-xs text-content-muted">
                                      Only eligible batch: {item.returnBatchOptions[0].batchNo}
                                    </p>
                                  )}
                                </>
                              ) : (
                                <p className="max-w-52 text-xs text-danger-700">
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
                    <span className="mb-1.5 block text-xs font-medium text-content-muted">
                      Return reason
                    </span>
                    <textarea
                      className="sm-input min-h-24 py-2"
                      value={reason}
                      maxLength={120}
                      onChange={(event) => setReason(event.target.value)}
                      placeholder="Optional: describe why the items are being returned"
                    />
                  </label>
                  <dl className="space-y-2 rounded-card border border-outline bg-surface-muted/70 p-4 text-sm">
                    {sale.coupon && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-content-muted">
                          Coupon {sale.coupon.code} ({sale.coupon.discountType})
                        </dt>
                        <dd className="font-medium tabular-nums">
                          {formatCurrency(sale.coupon.discountAmount)}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-4">
                      <dt className="text-content-muted">Returned subtotal</dt>
                      <dd className="font-medium tabular-nums">{formatCurrency(totals.subtotalAmount)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-content-muted">Original discounts</dt>
                      <dd className="font-medium tabular-nums">−{formatCurrency(totals.discountAmount)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-content-muted">GST returned</dt>
                      <dd className="font-medium tabular-nums">{formatCurrency(totals.taxTotal)}</dd>
                    </div>
                    <div className="flex justify-between gap-4 border-t border-outline pt-2 text-base">
                      <dt className="font-semibold text-content">Refund amount</dt>
                      <dd className="font-bold text-primary-700 tabular-nums">{formatCurrency(totals.refundAmount)}</dd>
                    </div>
                    <p className="text-xs leading-relaxed text-content-muted">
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

            <section className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5">
              <h2 className="font-semibold text-content">Previous returns</h2>
              {saleData.previousReturns.length === 0 ? (
                <p className="mt-2 text-sm text-content-muted">No returns have been recorded for this sale.</p>
              ) : (
                <div className="mt-3 divide-y divide-outline">
                  {saleData.previousReturns.map((previousReturn) => (
                    <div key={previousReturn._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="font-mono text-sm font-semibold text-content">
                          {previousReturn.returnNumber}
                        </p>
                        <p className="text-xs text-content-muted">
                          {formatDateTime(previousReturn.returnDate)} · {previousReturn.items.map((item) => `${item.productName} × ${item.quantity} (${returnStatusLabel(item)})`).join(", ")}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-content tabular-nums">{formatCurrency(previousReturn.refundAmount)}</p>
                        <p className="text-xs font-medium text-warning-700">Refund {previousReturn.refundStatus}</p>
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
