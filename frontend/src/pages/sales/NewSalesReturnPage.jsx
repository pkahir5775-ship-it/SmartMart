import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  History,
  Info,
  LoaderCircle,
  Package,
  Receipt,
  RotateCcw,
  Search,
  Tag,
  UserRound,
  X,
} from "lucide-react";
import { createSalesReturn, getReturnableSale } from "../../api/salesReturns.api";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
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

  const submitDisabled =
    saving ||
    selectedItems.length === 0 ||
    hasInvalidQuantity ||
    hasMissingBatch ||
    (sale
      ? selectedItems.some(({ saleItemIndex, batchId }) =>
          !isReturnBatchSelectionValid(
            sale.items[saleItemIndex],
            batchId
          )
        )
      : true);

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
        <PageBanner
          title="New sales return"
          subtitle="Look up a completed sale invoice and return eligible quantities at their saved historical values."
          actions={
            <Link
              to="/returns"
              className="inline-flex min-h-10 items-center gap-2 rounded-control border border-outline bg-surface px-4 text-sm font-medium text-neutral-700 shadow-xs transition-colors hover:border-neutral-300 hover:bg-neutral-50 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Return history
            </Link>
          }
        />

        {/* Invoice Lookup Card */}
        <form
          onSubmit={handleSaleSearch}
          className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5"
        >
          <div className="mb-3 flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-100">
              <Receipt className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-content">
                Find completed sale invoice
              </h2>
              <p className="text-xs text-content-muted">
                Enter the exact sale number printed on the customer receipt.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="min-w-0 flex-1">
              <span className="mb-1.5 block text-xs font-medium text-neutral-700">
                Original sale number
              </span>
              <span className="relative block">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400"
                  aria-hidden="true"
                />
                <input
                  className={`${inputClassName} pl-10 font-mono ${saleNumberInput ? "pr-9" : ""}`}
                  value={saleNumberInput}
                  onChange={(event) => setSaleNumberInput(event.target.value)}
                  placeholder="e.g. SALE-20261210-0001"
                  maxLength={40}
                />
                {saleNumberInput && (
                  <button
                    type="button"
                    onClick={() => setSaleNumberInput("")}
                    aria-label="Clear sale number"
                    className="absolute top-1/2 right-2.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </span>
            </label>
            <Button
              type="submit"
              disabled={!saleNumberInput.trim() || isLoading}
              className="h-11 px-5"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Find sale
            </Button>
          </div>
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

        {!sale && !isLoading && !error && (
          <EmptyState
            icon={Receipt}
            title="Search for an invoice to start a return"
            description="Once you find a completed sale, you can select eligible items, choose restock batches, and calculate the exact refund amount."
          />
        )}

        {sale && !isLoading && (
          <>
            <section className="overflow-hidden rounded-card border border-outline bg-surface shadow-card">
              {/* Invoice Header & Customer Details */}
              <div className="flex flex-col gap-4 border-b border-outline bg-surface-muted/50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-content-muted">
                      Original completed sale
                    </span>
                    <Badge tone="success" className="min-h-5 px-2 text-[10px]">
                      Completed
                    </Badge>
                    {sale.coupon && (
                      <Badge tone="info" className="min-h-5 px-2 text-[10px]">
                        <Tag className="h-3 w-3" aria-hidden="true" />
                        {sale.coupon.code}
                      </Badge>
                    )}
                  </div>
                  <h2 className="font-mono text-xl font-bold tracking-tight text-content sm:text-2xl">
                    {sale.saleNumber}
                  </h2>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-content-muted sm:text-sm">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4 text-neutral-400" aria-hidden="true" />
                      {formatDateTime(sale.saleDate)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <UserRound className="h-4 w-4 text-neutral-400" aria-hidden="true" />
                      {sale.customerName || "Walk-in Customer"}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 rounded-card border border-primary-200 bg-primary-50 px-5 py-3.5 text-left sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary-700">
                    Original total
                  </p>
                  <p className="mt-0.5 text-2xl font-bold tracking-tight text-primary-900 tabular-nums">
                    {formatCurrency(sale.totalAmount)}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmitReturn} className="space-y-5 p-4 sm:p-5">
                {/* Item Selection Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary-700" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-content">
                      Select items to return
                    </h3>
                    <Badge tone={selectedItems.length > 0 ? "info" : "neutral"} className="min-h-5 px-2 text-[11px]">
                      {selectedItems.length} selected
                    </Badge>
                  </div>
                  <p className="text-xs text-content-muted">
                    Enter quantities within remaining eligible units.
                  </p>
                </div>

                {/* Product Selection Table (responsive card layout on mobile/tablet, single DOM inputs) */}
                <div className="sm-table-wrap overflow-x-auto shadow-none max-xl:border-0 max-xl:bg-transparent max-xl:shadow-none">
                  <table className="sm-table block w-full xl:table xl:min-w-[920px]">
                    <thead className="hidden xl:table-header-group">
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
                    <tbody className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:table-row-group">
                      {sale.items.map((item, index) => {
                        const preview = returnPreviews[index];
                        const remaining = getRemainingReturnableQuantity(item);
                        const isSelected = Boolean(preview && !preview.invalid);
                        return (
                          <tr
                            key={`${item.productId}-${index}`}
                            className={`flex flex-col gap-2 rounded-card border border-outline bg-surface p-3.5 shadow-card xl:table-row xl:rounded-none xl:border-0 xl:p-0 xl:shadow-none ${
                              preview?.invalid
                                ? "bg-danger-50/40 border-danger-200"
                                : isSelected
                                  ? "bg-primary-50/35 border-primary-200"
                                  : remaining === 0
                                    ? "bg-neutral-50/60 opacity-75"
                                    : ""
                            }`}
                          >
                            <td className="block border-b border-outline p-0! pb-2.5! xl:table-cell xl:border-b xl:px-4! xl:py-3.5!">
                              <p className="font-semibold text-content">
                                {item.productName}
                              </p>
                              <p className="mt-0.5 font-mono text-xs text-content-muted">
                                {item.sku}
                              </p>
                              {preview?.invalid && (
                                <p className="mt-1 flex items-center gap-1 text-xs font-medium text-danger-700" role="alert">
                                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  Enter a whole quantity from 1 to {remaining}.
                                </p>
                              )}
                              {remaining === 0 && (
                                <span className="mt-1 inline-flex items-center rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-600">
                                  Fully returned
                                </span>
                              )}
                              {isSelected && (
                                <p className="mt-1 text-[11px] font-semibold text-primary-700 tabular-nums">
                                  Est. refund: {formatCurrency(preview.refundAmount)}
                                </p>
                              )}
                            </td>
                            <td className="flex items-center justify-between gap-2 border-0 p-0! text-right font-medium tabular-nums before:text-xs before:font-medium before:text-content-muted before:content-['Purchased'] xl:table-cell xl:border-b xl:px-4! xl:py-3.5! xl:before:content-none">
                              {item.quantity}
                            </td>
                            <td className="flex items-center justify-between gap-2 border-0 p-0! text-right text-content-muted tabular-nums before:text-xs before:font-medium before:text-content-muted before:content-['Returned'] xl:table-cell xl:border-b xl:px-4! xl:py-3.5! xl:before:content-none">
                              {item.returnedQuantity}
                            </td>
                            <td className="flex items-center justify-between gap-2 border-0 p-0! text-right tabular-nums before:text-xs before:font-medium before:text-content-muted before:content-['Remaining'] xl:table-cell xl:border-b xl:px-4! xl:py-3.5! xl:before:content-none">
                              <span
                                className={`inline-flex min-w-7 items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold ${
                                  remaining > 0
                                    ? "bg-success-50 text-success-700"
                                    : "bg-neutral-100 text-neutral-500"
                                }`}
                              >
                                {remaining}
                              </span>
                            </td>
                            <td data-label="Unit price" className="flex items-center justify-between gap-2 border-0 p-0! text-right whitespace-nowrap tabular-nums before:text-xs before:font-medium before:text-content-muted before:content-[attr(data-label)] xl:table-cell xl:border-b xl:px-4! xl:py-3.5! xl:before:content-none">
                              {formatCurrency(item.unitSellingPrice)}
                            </td>
                            <td data-label="Line discount" className="flex items-center justify-between gap-2 border-0 p-0! text-right whitespace-nowrap text-success-700 tabular-nums before:text-xs before:font-medium before:text-content-muted before:content-[attr(data-label)] xl:table-cell xl:border-b xl:px-4! xl:py-3.5! xl:before:content-none">
                              {formatCurrency(item.lineDiscount)}
                            </td>
                            <td className="flex items-start justify-between gap-2 border-0 p-0! text-right whitespace-nowrap tabular-nums before:text-xs before:font-medium before:text-content-muted before:content-['GST'] xl:table-cell xl:border-b xl:px-4! xl:py-3.5! xl:before:content-none">
                              <div className="text-right">
                                <span className="font-medium text-content">
                                  {formatCurrency(item.taxBreakdown?.totalTax)}
                                </span>
                                <span className="block text-xs text-content-muted">
                                  {item.taxRate}%
                                </span>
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
                              </div>
                            </td>
                            <td data-label="Return qty" className="flex items-center justify-between gap-3 border-t border-outline p-0! pt-2.5! text-right before:text-xs before:font-semibold before:text-content before:content-[attr(data-label)] xl:table-cell xl:border-b xl:border-t-0 xl:px-4! xl:py-3.5! xl:before:content-none">
                              <input
                                aria-label={`Return quantity for ${item.productName}`}
                                className={`${inputClassName} w-28 text-right font-semibold tabular-nums xl:ml-auto xl:w-24 ${
                                  preview?.invalid
                                    ? "border-danger-600 focus:border-danger-600"
                                    : isSelected
                                      ? "border-primary-500 bg-surface"
                                      : ""
                                }`}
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
                            <td data-label="Restock batch" className="block border-0 p-0! pt-1! before:mb-1 before:block before:text-xs before:font-semibold before:text-content before:content-[attr(data-label)] xl:table-cell xl:border-b xl:px-4! xl:py-3.5! xl:before:content-none">
                              {item.returnBatchOptions?.length ? (
                                <>
                                  <select
                                    aria-label={`Restock batch for ${item.productName}`}
                                    className={`${inputClassName} w-full xl:min-w-[200px]`}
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
                                    <p className="mt-1 text-[11px] text-content-muted">
                                      Only eligible batch:{" "}
                                      <span className="font-mono font-medium text-neutral-700">
                                        {item.returnBatchOptions[0].batchNo}
                                      </span>
                                    </p>
                                  )}
                                </>
                              ) : (
                                <p className="flex items-start gap-1.5 text-xs font-medium text-danger-700 xl:max-w-56">
                                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span>
                                    {item.returnBatchError || "No eligible existing batch is available."}
                                  </span>
                                </p>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Return Reason + Refund Summary Grid */}
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
                  <div className="flex flex-col gap-3 rounded-card border border-outline bg-surface-muted/50 p-4">
                    <label className="block flex-1">
                      <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-neutral-700">
                        <span>Return reason</span>
                        <span className="font-normal text-content-muted tabular-nums">
                          {reason.length}/120
                        </span>
                      </span>
                      <textarea
                        className="sm-input min-h-28 resize-y py-2.5"
                        value={reason}
                        maxLength={120}
                        onChange={(event) => setReason(event.target.value)}
                        placeholder="Optional: describe why the items are being returned"
                      />
                    </label>
                    <p className="flex items-start gap-2 rounded-control border border-primary-100 bg-primary-50/60 px-3 py-2.5 text-xs leading-relaxed text-primary-800">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden="true" />
                      <span>
                        Amounts are derived from the saved sale. Refunds remain pending/manual. Returned stock is added to the selected existing, non-expired inventory batch.
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-col justify-between rounded-card border border-outline bg-surface p-4 shadow-xs">
                    <div>
                      <div className="mb-3 flex items-center justify-between gap-2 border-b border-neutral-100 pb-2.5">
                        <h3 className="text-sm font-bold text-content">
                          Return summary
                        </h3>
                        <Badge tone={selectedItems.length > 0 ? "info" : "neutral"} className="min-h-5 px-2 text-[11px]">
                          {selectedItems.length} {selectedItems.length === 1 ? "item" : "items"}
                        </Badge>
                      </div>

                      <dl className="space-y-2.5 text-sm">
                        {sale.coupon && (
                          <div className="flex justify-between gap-4 rounded-control bg-surface-muted px-2.5 py-2 text-xs">
                            <dt className="text-content-muted">
                              Coupon <span className="font-mono font-semibold text-neutral-700">{sale.coupon.code}</span> ({sale.coupon.discountType})
                            </dt>
                            <dd className="font-semibold text-neutral-700 tabular-nums">
                              {formatCurrency(sale.coupon.discountAmount)}
                            </dd>
                          </div>
                        )}
                        <div className="flex justify-between gap-4">
                          <dt className="text-content-muted">Returned subtotal</dt>
                          <dd className="font-semibold text-content tabular-nums">
                            {formatCurrency(totals.subtotalAmount)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-4">
                          <dt className="text-content-muted">Original discounts</dt>
                          <dd className="font-semibold text-success-700 tabular-nums">
                            −{formatCurrency(totals.discountAmount)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-4">
                          <dt className="text-content-muted">GST returned</dt>
                          <dd className="font-semibold text-content tabular-nums">
                            {formatCurrency(totals.taxTotal)}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-4 rounded-card border border-primary-200 bg-primary-50 px-3.5 py-3">
                          <dt className="text-xs font-semibold uppercase tracking-wide text-primary-700">
                            Refund amount
                          </dt>
                          <dd className="text-2xl font-bold tracking-tight text-primary-800 tabular-nums">
                            {formatCurrency(totals.refundAmount)}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="mt-4">
                      <Button
                        type="submit"
                        size="lg"
                        className="h-12 w-full text-sm font-semibold shadow-sm shadow-primary-600/20 sm:text-base"
                        disabled={submitDisabled}
                      >
                        {saving ? (
                          <>
                            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                            Recording return...
                          </>
                        ) : (
                          <>
                            <RotateCcw className="h-4 w-4" aria-hidden="true" />
                            Record return
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              </form>
            </section>

            {/* Previous Returns History */}
            <section className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-content sm:text-base">
                  <History className="h-4 w-4 text-primary-700" aria-hidden="true" />
                  Previous returns
                </h2>
                <Badge tone="neutral" className="min-h-5 px-2 text-[11px]">
                  {saleData.previousReturns.length}
                </Badge>
              </div>

              {saleData.previousReturns.length === 0 ? (
                <p className="mt-3 text-sm text-content-muted">
                  No returns have been recorded for this sale.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-neutral-100">
                  {saleData.previousReturns.map((previousReturn) => (
                    <div
                      key={previousReturn._id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-control px-2 py-3 transition-colors hover:bg-surface-muted/60"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-content">
                            {previousReturn.returnNumber}
                          </span>
                          <Badge tone="warning" className="min-h-5 px-2 text-[10px]">
                            Refund {previousReturn.refundStatus}
                          </Badge>
                        </div>
                        <p className="text-xs text-content-muted">
                          {formatDateTime(previousReturn.returnDate)} ·{" "}
                          {previousReturn.items
                            .map(
                              (item) =>
                                `${item.productName} × ${item.quantity} (${returnStatusLabel(item)})`
                            )
                            .join(", ")}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-base font-bold text-content tabular-nums">
                          {formatCurrency(previousReturn.refundAmount)}
                        </p>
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
