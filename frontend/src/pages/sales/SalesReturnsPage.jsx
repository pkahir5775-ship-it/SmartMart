import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  CalendarDays,
  ChevronDown,
  Filter,
  PackageCheck,
  Receipt,
  RotateCcw,
  Search,
  User,
  Wallet,
  X,
} from "lucide-react";
import {
  approveSalesReturnRefund,
  getSalesReturns,
} from "../../api/salesReturns.api";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import {
  DashboardSkeleton,
  LoadingState,
  TableSkeleton
} from "../../components/common/LoadingState";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { Pagination } from "../../components/common/Pagination";
import {
  MobileFiltersButton,
  MobileFiltersModal
} from "../../components/common/MobileFiltersModal";
import { useDebounce } from "../../hooks/useDebounce";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDateTime } from "../../utils/formatDateTime";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";
import { ROLES } from "../../constants/roles";
import { useAuthStore } from "../../store/useAuthStore";

const inputClassName = "sm-input";

const stockStatusTone = {
  restocked: "success",
  quarantined: "warning",
  approved: "success",
  rejected: "danger"
};

export const SalesReturnsPage = () => {
  const reducedMotion = useReducedMotion();
  const user = useAuthStore((state) => state.user);
  const canApproveRazorpayRefund = [
    ROLES.ADMIN,
    ROLES.STORE_MANAGER,
  ].includes(user?.role);
  const [search, setSearch] = useState("");
  const [stockStatus, setStockStatus] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  // UI-only: tracks which return cards are expanded to show item/batch details
  const [expandedReturns, setExpandedReturns] = useState({});
  const [refundRequestId, setRefundRequestId] = useState("");
  const [refundAction, setRefundAction] = useState({ returnId: "", message: "", error: false });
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
  const hasActiveFilters = Boolean(
    search || stockStatus !== "all" || dateFrom || dateTo
  );
  const activeFilterCount = [
    Boolean(search),
    stockStatus !== "all",
    Boolean(dateFrom),
    Boolean(dateTo)
  ].filter(Boolean).length;

  const refresh = () => setRefreshKey((current) => current + 1);
  const clearFilters = () => {
    setSearch("");
    setStockStatus("all");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const renderFilterFields = () => (
    <>
      <label className="relative block min-w-0">
        <span className="mb-1.5 block text-xs font-medium text-neutral-700">
          Search
        </span>
        <span className="relative block min-w-0">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
          <input
            className={`${inputClassName} pl-9 ${search ? "pr-8" : ""}`}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            maxLength={80}
            placeholder="Return, sale, product, SKU"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
              aria-label="Clear search text"
              className="absolute top-1/2 right-2.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </span>
      </label>

      <label className="block min-w-0">
        <span className="mb-1.5 block text-xs font-medium text-neutral-700">
          Stock status
        </span>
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

      <label className="block min-w-0">
        <span className="mb-1.5 block text-xs font-medium text-neutral-700">
          From date
        </span>
        <span className="relative block min-w-0">
          <CalendarDays className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
          <input
            className={`${inputClassName} pl-9`}
            type="date"
            value={dateFrom}
            onChange={(event) => {
              setDateFrom(event.target.value);
              setPage(1);
            }}
          />
        </span>
      </label>

      <label className="block min-w-0">
        <span className="mb-1.5 block text-xs font-medium text-neutral-700">
          To date
        </span>
        <span className="relative block min-w-0">
          <CalendarDays className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
          <input
            className={`${inputClassName} pl-9`}
            type="date"
            value={dateTo}
            onChange={(event) => {
              setDateTo(event.target.value);
              setPage(1);
            }}
          />
        </span>
      </label>
    </>
  );

  const renderDateError = () =>
    invalidDateRange && (
      <p
        role="alert"
        className="mt-3 flex items-center gap-2 rounded-control border border-danger-200 bg-danger-50 px-3 py-2 text-xs font-medium text-danger-700"
      >
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        End date must be on or after start date.
      </p>
    );

  const toggleReturnDetails = (returnId) => {
    setExpandedReturns((current) => ({
      ...current,
      [returnId]: !current[returnId]
    }));
  };
  const handleApproveRefund = async (salesReturn) => {
    if (refundRequestId) return;
    setRefundRequestId(salesReturn._id);
    setRefundAction({ returnId: salesReturn._id, message: "", error: false });
    try {
      const response = await approveSalesReturnRefund(salesReturn._id);
      setRefundAction({
        returnId: salesReturn._id,
        message:
          response.data?.refund?.status === "processed"
            ? "Razorpay confirmed the refund."
            : "Refund submitted; awaiting Razorpay confirmation.",
        error: false,
      });
      refresh();
    } catch (requestError) {
      setRefundAction({
        returnId: salesReturn._id,
        message: requestError.message || "Unable to submit the Razorpay refund.",
        error: true,
      });
    } finally {
      setRefundRequestId("");
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <PageTransition>
        <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
          <PageBanner
            title="Sales returns"
            subtitle="Review return history, restocked inventory batches, and pending/manual refunds."
            actions={
              <Link
                to="/returns/new"
                className="inline-flex min-h-10 items-center gap-2 rounded-control bg-primary-600 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                New return
              </Link>
            }
          />

          {/* KPI Summary Row */}
          {!loading && (!error || invalidDateRange) && (
            <section
              aria-label="Sales returns summary"
              className="grid gap-3 sm:grid-cols-3"
            >
              <article className="flex min-w-0 items-start justify-between gap-3 rounded-card border border-outline bg-surface p-4 shadow-card transition-[border-color,box-shadow] duration-150 hover:border-primary-200 hover:shadow-[var(--shadow-card-hover)] sm:p-5">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-content-muted">
                    Returns
                  </p>
                  <p className="mt-1.5 text-2xl font-bold tracking-tight text-content tabular-nums">
                    {summary?.returnCount || 0}
                  </p>
                  <p className="mt-1 text-xs text-content-muted">
                    Matching current filters
                  </p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-100">
                  <RotateCcw className="h-5 w-5" aria-hidden="true" />
                </span>
              </article>

              <article className="flex min-w-0 items-start justify-between gap-3 rounded-card border border-outline bg-surface p-4 shadow-card transition-[border-color,box-shadow] duration-150 hover:border-warning-200 hover:shadow-[var(--shadow-card-hover)] sm:p-5">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-content-muted">
                    Refunds pending/manual
                  </p>
                  <p className="mt-1.5 break-words text-2xl font-bold tracking-tight text-content tabular-nums">
                    {formatCurrency(summary?.pendingRefundTotal || 0)}
                  </p>
                  <p className="mt-1 text-xs text-warning-700">
                    Tracked for manual settlement
                  </p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-warning-50 text-warning-700 ring-1 ring-inset ring-warning-200/70">
                  <Wallet className="h-5 w-5" aria-hidden="true" />
                </span>
              </article>

              <article className="flex min-w-0 items-start justify-between gap-3 rounded-card border border-outline bg-surface p-4 shadow-card transition-[border-color,box-shadow] duration-150 hover:border-success-200 hover:shadow-[var(--shadow-card-hover)] sm:p-5">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-content-muted">
                    Items restocked
                  </p>
                  <p className="mt-1.5 text-2xl font-bold tracking-tight text-content tabular-nums">
                    {summary?.restockedItems || 0}
                  </p>
                  <p className="mt-1 text-xs text-success-700">
                    Added back to sellable stock
                  </p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-success-50 text-success-700 ring-1 ring-inset ring-success-200/70">
                  <PackageCheck className="h-5 w-5" aria-hidden="true" />
                </span>
              </article>
            </section>
          )}

          <MobileFiltersButton
            onClick={() => setFiltersOpen(true)}
            activeCount={activeFilterCount}
          />

          {/* Filters Card */}
          <section
            aria-label="Filter sales returns"
            className="hidden rounded-card border border-outline bg-surface p-3.5 shadow-card sm:p-4 lg:block"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-content-muted">
                <Filter className="h-3.5 w-3.5 text-primary-700" aria-hidden="true" />
                Filters
              </p>
              {hasActiveFilters && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={clearFilters}
                  className="h-8 gap-1.5 px-2.5"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear filters
                </Button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {renderFilterFields()}
            </div>
            {renderDateError()}
          </section>

          <MobileFiltersModal
            isOpen={filtersOpen}
            onClose={() => setFiltersOpen(false)}
            onReset={clearFilters}
            resetLabel="Clear filters"
            title="Sales return filters"
          >
            <div className="grid min-w-0 grid-cols-1 gap-3">
              {renderFilterFields()}
            </div>
            {renderDateError()}
          </MobileFiltersModal>

          {error && !invalidDateRange ? (
            <ErrorState message={error} onRetry={refresh} />
          ) : loading ? (
            <div className="space-y-5">
              <DashboardSkeleton cards={3} />
              <div className="hidden lg:block">
                <TableSkeleton rows={5} columns={4} />
              </div>
              <div className="lg:hidden">
                <LoadingState label="Loading sales returns..." />
              </div>
            </div>
          ) : invalidDateRange ? null : returns.length === 0 ? (
            <EmptyState
              icon={RotateCcw}
              title="No sales returns found"
              description="Returns that match your search and filters will appear here."
              action={
                hasActiveFilters ? (
                  <Button variant="outline" size="sm" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ) : (
                  <Link
                    to="/returns/new"
                    className="inline-flex min-h-9 items-center gap-2 rounded-control bg-primary-600 px-3.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-primary-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Record a return
                  </Link>
                )
              }
            />
          ) : (
            <>
              <section
                aria-label="Sales returns list"
                className="space-y-3"
                data-pagination-content="sales-returns"
              >
                {returns.map((salesReturn, index) => {
                  const isExpanded = Boolean(expandedReturns[salesReturn._id]);
                  return (
                    <motion.article
                      key={salesReturn._id}
                      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: reducedMotion ? 0 : 0.2,
                        delay: reducedMotion ? 0 : Math.min(index, 6) * 0.025
                      }}
                      className="overflow-hidden rounded-card border border-outline bg-surface shadow-card transition-[border-color,box-shadow] duration-150 hover:border-primary-200 hover:shadow-[var(--shadow-card-hover)]"
                    >
                      <div className="p-4 sm:p-5">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-control border border-primary-100 bg-primary-50 px-2.5 py-1 font-mono text-xs font-bold text-primary-800 sm:text-sm">
                                {salesReturn.returnNumber}
                              </span>
                              <Badge tone="warning" className="text-[11px]">
                                Refund {salesReturn.refundStatus} /{" "}
                                {salesReturn.refundMethod || "manual"}
                              </Badge>
                            </div>
                            {refundAction.returnId === salesReturn._id &&
                              refundAction.message && (
                                <p
                                  role={refundAction.error ? "alert" : "status"}
                                  className={`text-xs ${
                                    refundAction.error
                                      ? "text-danger-700"
                                      : "text-success-700"
                                  }`}
                                >
                                  {refundAction.message}
                                </p>
                              )}

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-content-muted">
                              <span className="inline-flex items-center gap-1">
                                <Receipt className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
                                Sale{" "}
                                <Link
                                  className="font-semibold text-primary-700 hover:underline"
                                  to={`/sales/${salesReturn.saleId}`}
                                >
                                  {salesReturn.saleNumber}
                                </Link>
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <CalendarDays className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
                                {formatDateTime(salesReturn.returnDate)}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <User className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
                                {salesReturn.createdBy?.name || "Staff"}
                              </span>
                            </div>

                            {salesReturn.reason && (
                              <p className="rounded-control border border-outline/70 bg-surface-muted/70 px-3 py-1.5 text-xs text-neutral-700 sm:text-sm">
                                {salesReturn.reason}
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 flex-row items-center justify-between gap-3 border-t border-neutral-100 pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0 sm:text-right">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-content-muted sm:order-1">
                              Refund Amount
                            </span>
                            <div className="text-right sm:order-2">
                              <p className="text-xl font-bold tracking-tight text-content tabular-nums sm:text-2xl">
                                {formatCurrency(salesReturn.refundAmount)}
                              </p>
                              {salesReturn.loyaltyDeductionAmount > 0 && (
                                <p className="mt-0.5 text-[11px] text-content-muted tabular-nums">
                                  Loyalty deduction {formatCurrency(salesReturn.loyaltyDeductionAmount)}
                                </p>
                              )}
                            </div>
                            {canApproveRazorpayRefund &&
                              salesReturn.refundMethod === "razorpay" &&
                              ["pending", "failed"].includes(
                                salesReturn.refundStatus,
                              ) && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={Boolean(refundRequestId)}
                                  onClick={() =>
                                    handleApproveRefund(salesReturn)
                                  }
                                >
                                  {refundRequestId === salesReturn._id
                                    ? "Submitting…"
                                    : salesReturn.refundStatus === "failed"
                                      ? "Retry refund"
                                      : "Approve & refund"}
                                </Button>
                              )}
                          </div>
                        </div>

                        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 pt-3">
                          <div className="flex min-w-0 flex-wrap gap-1.5">
                            {salesReturn.items.map((item) => {
                              const status =
                                item.quarantineStockId?.status || item.stockStatus;
                              return (
                                <Badge
                                  key={item._id}
                                  tone={stockStatusTone[status] || "neutral"}
                                  className="text-[11px]"
                                >
                                  {item.productName} × {item.quantity} · {status}
                                </Badge>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleReturnDetails(salesReturn._id)}
                            aria-expanded={isExpanded}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-control border border-outline bg-surface-muted px-3 py-1.5 text-xs font-semibold text-primary-700 transition-colors hover:border-primary-200 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                          >
                            {isExpanded ? "Hide details" : "Return details & batch"}
                            <ChevronDown
                              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                                isExpanded ? "rotate-180" : ""
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </div>

                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                            transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
                            className="overflow-hidden border-t border-outline bg-surface-muted/50"
                          >
                            <div className="space-y-3 p-4 sm:p-5">
                              <div className="sm-table-wrap hidden shadow-none lg:block">
                                <table className="sm-table min-w-[680px]">
                                  <thead>
                                    <tr>
                                      <th>Product</th>
                                      <th className="text-right">Qty</th>
                                      <th className="text-right">Unit price</th>
                                      <th className="text-right">Discount</th>
                                      <th className="text-right">GST</th>
                                      <th className="text-right">
                                        {salesReturn.loyaltyDeductionAmount > 0 ? "Gross return" : "Refund"}
                                      </th>
                                      <th>Status & batch</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {salesReturn.items.map((item) => {
                                      const status = item.stockStatus || "restocked";
                                      return (
                                        <tr key={item._id}>
                                          <td>
                                            <p className="font-semibold text-content">
                                              {item.productName}
                                            </p>
                                            <p className="font-mono text-[11px] text-content-muted">
                                              {item.sku}
                                            </p>
                                          </td>
                                          <td className="text-right font-semibold tabular-nums">
                                            {item.quantity}
                                          </td>
                                          <td className="text-right whitespace-nowrap tabular-nums">
                                            {formatCurrency(item.unitSellingPrice)}
                                          </td>
                                          <td className="text-right whitespace-nowrap text-success-700 tabular-nums">
                                            {formatCurrency(item.discountAmount)}
                                          </td>
                                          <td className="text-right whitespace-nowrap tabular-nums">
                                            {formatCurrency(item.taxBreakdown?.totalTax)}
                                          </td>
                                          <td className="text-right whitespace-nowrap font-semibold text-content tabular-nums">
                                            {formatCurrency(item.refundAmount)}
                                          </td>
                                          <td>
                                            <Badge
                                              tone={stockStatusTone[status] || "neutral"}
                                              className="text-[11px]"
                                            >
                                              {status}
                                            </Badge>
                                            {item.batchAllocations?.map((allocation) => (
                                              <p
                                                key={`${allocation.batchId}-${allocation.batchNo}`}
                                                className="mt-1 text-[11px] text-content-muted tabular-nums"
                                              >
                                                Batch <span className="font-mono font-medium text-neutral-700">{allocation.batchNo}</span> · Qty {allocation.quantity}
                                                {allocation.expiryDate
                                                  ? ` · exp ${formatDateTime(allocation.expiryDate)}`
                                                  : " · no expiry"}
                                              </p>
                                            ))}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                              <div className="space-y-2.5 lg:hidden">
                                {salesReturn.items.map((item) => {
                                  const status = item.stockStatus || "restocked";
                                  return (
                                    <article key={item._id} className="sm-mobile-card space-y-2 text-xs">
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                          <p className="font-semibold text-content break-words">
                                            {item.productName}
                                          </p>
                                          <p className="font-mono text-[11px] text-content-muted">
                                            {item.sku} · Qty {item.quantity}
                                          </p>
                                        </div>
                                        <Badge
                                          tone={stockStatusTone[status] || "neutral"}
                                          className="shrink-0 text-[11px]"
                                        >
                                          {status}
                                        </Badge>
                                      </div>
                                      <dl className="grid grid-cols-2 gap-2 rounded-control bg-surface-muted p-2.5">
                                        <div>
                                          <dt className="text-content-muted">Unit price</dt>
                                          <dd className="mt-0.5 tabular-nums">{formatCurrency(item.unitSellingPrice)}</dd>
                                        </div>
                                        <div>
                                          <dt className="text-content-muted">Discount</dt>
                                          <dd className="mt-0.5 text-success-700 tabular-nums">{formatCurrency(item.discountAmount)}</dd>
                                        </div>
                                        <div>
                                          <dt className="text-content-muted">GST</dt>
                                          <dd className="mt-0.5 tabular-nums">{formatCurrency(item.taxBreakdown?.totalTax)}</dd>
                                        </div>
                                        <div>
                                          <dt className="text-content-muted">
                                            {salesReturn.loyaltyDeductionAmount > 0 ? "Gross return" : "Refund"}
                                          </dt>
                                          <dd className="mt-0.5 font-semibold text-content tabular-nums">{formatCurrency(item.refundAmount)}</dd>
                                        </div>
                                      </dl>
                                      {item.batchAllocations?.map((allocation) => (
                                        <p
                                          key={`${allocation.batchId}-${allocation.batchNo}`}
                                          className="text-[11px] text-content-muted tabular-nums"
                                        >
                                          Batch <span className="font-mono font-medium text-neutral-700">{allocation.batchNo}</span> · Qty {allocation.quantity}
                                          {allocation.expiryDate
                                            ? ` · exp ${formatDateTime(allocation.expiryDate)}`
                                            : " · no expiry"}
                                        </p>
                                      ))}
                                    </article>
                                  );
                                })}
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-outline bg-surface px-3.5 py-2.5 text-xs text-content-muted">
                                <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                                  <span>
                                    Subtotal:{" "}
                                    <strong className="font-semibold text-content">
                                      {formatCurrency(salesReturn.subtotalAmount)}
                                    </strong>
                                  </span>
                                  <span>
                                    Discounts:{" "}
                                    <strong className="font-semibold text-success-700">
                                      {formatCurrency(salesReturn.discountAmount)}
                                    </strong>
                                  </span>
                                  <span>
                                    GST:{" "}
                                    <strong className="font-semibold text-content">
                                      {formatCurrency(salesReturn.taxTotal)}
                                    </strong>
                                  </span>
                                </div>
                                <span className="font-medium text-warning-700">
                                  Refund status: {salesReturn.refundStatus}
                                </span>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.article>
                  );
                })}
              </section>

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
