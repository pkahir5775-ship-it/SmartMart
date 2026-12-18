import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MotionConfig, motion, useReducedMotion } from "motion/react";
import { CalendarDays, RotateCcw, Search } from "lucide-react";
import { getSalesReturns } from "../../api/salesReturns.api";
import { Badge } from "../../components/common/Badge";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import {
  DashboardSkeleton,
  TableSkeleton
} from "../../components/common/LoadingState";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { Pagination } from "../../components/common/Pagination";
import { useDebounce } from "../../hooks/useDebounce";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDateTime } from "../../utils/formatDateTime";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const inputClassName = "sm-input";

const stockStatusTone = {
  restocked: "success",
  quarantined: "warning",
  approved: "success",
  rejected: "danger"
};

export const SalesReturnsPage = () => {
  const reducedMotion = useReducedMotion();
  const [search, setSearch] = useState("");
  const [stockStatus, setStockStatus] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [result, setResult] = useState({
    key: "",
    returns: [],
    summary: null,
    pagination: null,
    error: ""
  });
  const debouncedSearch = useDebounce(search, 300);
  const invalidDateRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);
  const requestKey = JSON.stringify({
    search: debouncedSearch,
    stockStatus,
    dateFrom,
    dateTo,
    page,
    refreshKey
  });
  const refreshReturns = useCallback(
    () => setRefreshKey((current) => current + 1),
    []
  );
  useDashboardSync([DASHBOARD_EVENTS.SALES_RETURNS_CHANGED], refreshReturns);

  useEffect(() => {
    let active = true;
    if (invalidDateRange) return undefined;
    getSalesReturns({
      search: debouncedSearch,
      stockStatus,
      dateFrom,
      dateTo,
      page,
      limit: 15
    })
      .then((response) => {
        if (!active) return;
        setResult({
          key: requestKey,
          returns: response.data.returns || [],
          summary: response.data.summary || null,
          pagination: response.data.pagination || {
            page,
            limit: 15,
            total: 0,
            totalPages: 1
          },
          error: ""
        });
      })
      .catch((requestError) => {
        if (active) {
          setResult({
            key: requestKey,
            returns: [],
            summary: null,
            pagination: null,
            error: requestError.message || "Unable to load sales returns."
          });
        }
      });
    return () => {
      active = false;
    };
  }, [
    debouncedSearch,
    stockStatus,
    dateFrom,
    dateTo,
    page,
    refreshKey,
    invalidDateRange,
    requestKey
  ]);

  const requestIsCurrent = result.key === requestKey;
  const returns = requestIsCurrent ? result.returns : [];
  const summary = requestIsCurrent ? result.summary : null;
  const pagination =
    requestIsCurrent && result.pagination
      ? result.pagination
      : { page, limit: 15, total: 0, totalPages: 1 };
  const loading = !invalidDateRange && !requestIsCurrent;
  const error = invalidDateRange
    ? "End date must be on or after start date."
    : requestIsCurrent
      ? result.error
      : "";

  const refresh = () => setRefreshKey((current) => current + 1);

  return (
    <MotionConfig reducedMotion="user">
      <PageTransition>
        <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
          <PageBanner
            title="Sales returns"
            subtitle="Review return history, restocked items, and pending/manual refunds."
            actions={
              <Link
                to="/returns/new"
                className="inline-flex min-h-10 items-center gap-2 rounded-control bg-primary-600 px-4 text-sm font-medium text-white shadow-sm shadow-primary-600/15 transition-colors hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                <RotateCcw className="h-4 w-4" />
                New return
              </Link>
            }
          />

          {error ? (
            <ErrorState message={error} onRetry={refresh} />
          ) : loading ? (
            <div className="space-y-5">
              <DashboardSkeleton cards={3} />
              <TableSkeleton rows={5} columns={4} />
            </div>
          ) : (
            <>
              <section className="grid gap-3 sm:grid-cols-3">
                {[
                  ["Returns", summary?.returnCount || 0],
                  ["Refunds pending/manual", formatCurrency(summary?.pendingRefundTotal || 0)],
                  ["Items restocked", summary?.restockedItems || 0]
                ].map(([label, value]) => (
                  <div key={label} className="rounded-card border border-outline bg-surface p-4 shadow-card">
                    <p className="text-xs font-medium text-content-muted">{label}</p>
                    <p className="mt-1 text-xl font-bold text-content tabular-nums">{value}</p>
                  </div>
                ))}
              </section>

              <section className="sm-filter-bar grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="relative">
                  <span className="mb-1.5 block text-xs font-medium text-content-muted">Search</span>
                  <Search className="pointer-events-none absolute top-9 left-3 h-4 w-4 text-neutral-400" />
                  <input
                    className={`${inputClassName} pl-9`}
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setPage(1);
                    }}
                    maxLength={80}
                    placeholder="Return, sale, product, SKU"
                  />
                </label>
                <label>
                  <span className="mb-1.5 block text-xs font-medium text-content-muted">Stock status</span>
                  <select
                    className={inputClassName}
                    value={stockStatus}
                    onChange={(event) => {
                      setStockStatus(event.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="all">All stock statuses</option>
                    <option value="restocked">Restocked</option>
                    <option value="quarantined">Quarantined</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </label>
                <label>
                  <span className="mb-1.5 block text-xs font-medium text-content-muted">From date</span>
                  <span className="relative block">
                    <CalendarDays className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    <input className={`${inputClassName} pl-9`} type="date" value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); setPage(1); }} />
                  </span>
                </label>
                <label>
                  <span className="mb-1.5 block text-xs font-medium text-content-muted">To date</span>
                  <span className="relative block">
                    <CalendarDays className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    <input className={`${inputClassName} pl-9`} type="date" value={dateTo} onChange={(event) => { setDateTo(event.target.value); setPage(1); }} />
                  </span>
                </label>
              </section>

              {returns.length === 0 ? (
                <EmptyState
                  title="No sales returns found"
                  description="Returns that match your search and filters will appear here."
                />
              ) : (
                <section
                  className="space-y-3"
                  data-pagination-content="sales-returns"
                >
                  {returns.map((salesReturn, index) => (
                    <motion.article
                      key={salesReturn._id}
                      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: reducedMotion ? 0 : 0.2,
                        delay: reducedMotion ? 0 : Math.min(index, 6) * 0.025
                      }}
                      className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-sm font-bold text-content">{salesReturn.returnNumber}</p>
                          <p className="mt-1 text-xs text-content-muted">
                            Sale <Link className="font-medium text-primary-700 hover:underline" to={`/sales/${salesReturn.saleId}`}>{salesReturn.saleNumber}</Link>
                            {" · "}{formatDateTime(salesReturn.returnDate)}
                            {" · "}{salesReturn.createdBy?.name || "Staff"}
                          </p>
                          <p className="mt-1 text-sm text-content">{salesReturn.reason}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-bold text-content tabular-nums">{formatCurrency(salesReturn.refundAmount)}</p>
                          <p className="text-xs font-medium text-warning-700">Refund {salesReturn.refundStatus} / manual</p>
                          {salesReturn.loyaltyDeductionAmount > 0 && (
                            <p className="mt-1 text-xs text-content-muted">
                              Loyalty points deduction {formatCurrency(salesReturn.loyaltyDeductionAmount)}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {salesReturn.items.map((item) => {
                          const status =
                            item.quarantineStockId?.status || item.stockStatus;
                          return (
                            <Badge key={item._id} tone={stockStatusTone[status] || "neutral"}>
                              {item.productName} × {item.quantity} · {status}
                            </Badge>
                          );
                        })}
                      </div>
                      <details className="mt-4 border-t border-outline pt-3">
                        <summary className="cursor-pointer text-sm font-semibold text-primary-700">
                          Return details and inventory batch
                        </summary>
                        <div className="mt-3 space-y-3">
                          {salesReturn.items.map((item) => {
                            const status = item.stockStatus || "restocked";
                            return (
                              <div key={item._id} className="rounded-control border border-outline bg-surface-muted/40 p-3">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-medium text-content">{item.productName} <span className="font-mono text-xs text-content-muted">{item.sku}</span></p>
                                    <p className="mt-1 text-xs text-content-muted">
                                      Qty {item.quantity} · Unit {formatCurrency(item.unitSellingPrice)} · Discount {formatCurrency(item.discountAmount)} · GST {formatCurrency(item.taxBreakdown?.totalTax)} · {salesReturn.loyaltyDeductionAmount > 0 ? "Gross return" : "Refund"} {formatCurrency(item.refundAmount)}
                                    </p>
                                    {item.batchAllocations?.map((allocation) => (
                                      <p
                                        key={`${allocation.batchId}-${allocation.batchNo}`}
                                        className="mt-1 text-xs text-content-muted"
                                      >
                                        Restocked to batch {allocation.batchNo} · Qty {allocation.quantity}
                                        {allocation.expiryDate
                                          ? ` · expires ${formatDateTime(allocation.expiryDate)}`
                                          : " · no expiry"}
                                      </p>
                                    ))}
                                  </div>
                                  <Badge tone={stockStatusTone[status] || "neutral"}>{status}</Badge>
                                </div>
                              </div>
                            );
                          })}
                          <p className="text-xs text-content-muted">
                            Subtotal {formatCurrency(salesReturn.subtotalAmount)} · Discounts {formatCurrency(salesReturn.discountAmount)} · GST {formatCurrency(salesReturn.taxTotal)} · Refund status {salesReturn.refundStatus}
                          </p>
                        </div>
                      </details>
                    </motion.article>
                  ))}
                </section>
              )}
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                total={pagination.total}
                onPageChange={setPage}
                scopeId="sales-returns"
                scrollKey={JSON.stringify([
                  debouncedSearch,
                  stockStatus,
                  dateFrom,
                  dateTo,
                ])}
              />
            </>
          )}
        </div>
      </PageTransition>
    </MotionConfig>
  );
};
