import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  CalendarDays,
  Download,
  Eye,
  LoaderCircle,
  Receipt,
  RotateCcw,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { getSaleInvoicePdf, getSales } from "../../api/sales.api";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { LoadingState, TableSkeleton } from "../../components/common/LoadingState";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { Pagination } from "../../components/common/Pagination";
import { useDialogFocus } from "../../components/common/useDialogFocus";
import { useDebounce } from "../../hooks/useDebounce";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDateTime } from "../../utils/formatDateTime";
import { saveSaleInvoicePdf } from "../../utils/saleInvoiceDownload";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const EASE = [0.22, 1, 0.36, 1];

const totalItems = (sale) =>
  Array.isArray(sale.items)
    ? sale.items.reduce(
        (total, item) => total + (Number(item.quantity) || 0),
        0,
      )
    : 0;

export const SalesHistoryPage = () => {
  const reducedMotion = useReducedMotion();
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [result, setResult] = useState({
    key: "",
    sales: [],
    pagination: null,
    error: "",
  });
  // UI-only state: mobile filter bottom sheet
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersSheetRef = useRef(null);
  useDialogFocus(filtersOpen, filtersSheetRef, () => setFiltersOpen(false));
  const [downloadingSaleId, setDownloadingSaleId] = useState(null);
  const [invoiceDownloadError, setInvoiceDownloadError] = useState("");

  const debouncedSearch = useDebounce(search, 300);
  const invalidDateRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);
  const requestKey = JSON.stringify({
    search: debouncedSearch,
    dateFrom,
    dateTo,
    page,
    refreshKey,
  });
  const refreshSales = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.SALES_CHANGED, DASHBOARD_EVENTS.SALES_RETURNS_CHANGED],
    refreshSales,
  );

  useEffect(() => {
    let active = true;
    if (invalidDateRange) return undefined;
    getSales({
      search: debouncedSearch,
      dateFrom,
      dateTo,
      page,
      limit: 20,
    })
      .then((response) => {
        if (!active) return;
        setResult({
          key: requestKey,
          sales: response.data.sales || [],
          pagination: response.data.pagination || {
            page,
            limit: 20,
            total: 0,
            totalPages: 1,
          },
          error: "",
        });
      })
      .catch((requestError) => {
        if (active) {
          setResult({
            key: requestKey,
            sales: [],
            pagination: null,
            error: requestError.message || "Unable to load sales history.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [
    debouncedSearch,
    dateFrom,
    dateTo,
    page,
    refreshKey,
    invalidDateRange,
    requestKey,
  ]);

  const requestIsCurrent = result.key === requestKey;
  const sales = requestIsCurrent ? result.sales : [];
  const pagination =
    requestIsCurrent && result.pagination
      ? result.pagination
      : { page, limit: 20, total: 0, totalPages: 1 };
  const loading = !invalidDateRange && !requestIsCurrent;
  const error = invalidDateRange
    ? "End date must be on or after start date."
    : requestIsCurrent
      ? result.error
      : "";

  const updateDateFrom = (value) => {
    setDateFrom(value);
    setPage(1);
  };
  const updateDateTo = (value) => {
    setDateTo(value);
    setPage(1);
  };
  const updateSearch = (value) => {
    setSearch(value);
    setPage(1);
  };
  const clearFilters = () => {
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const handleDownloadInvoice = async (sale) => {
    if (downloadingSaleId || sale.status !== "completed") return;
    setDownloadingSaleId(sale._id);
    setInvoiceDownloadError("");
    try {
      await saveSaleInvoicePdf(sale, { fetchPdf: getSaleInvoicePdf });
    } catch (downloadError) {
      setInvoiceDownloadError(
        downloadError.message || `Unable to download invoice ${sale.saleNumber}.`
      );
    } finally {
      setDownloadingSaleId(null);
    }
  };

  // UI-only derived values
  const hasAnyFilter = Boolean(search || dateFrom || dateTo);
  const activeDateCount = (dateFrom ? 1 : 0) + (dateTo ? 1 : 0);

  const searchField = (
    <label className="block min-w-0">
      <span className="sr-only">Search sale number</span>
      <span className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <input
          className="sm-input pl-10"
          type="search"
          maxLength={80}
          placeholder="Search sale number, e.g. SM-SALE-0001"
          value={search}
          onChange={(event) => updateSearch(event.target.value)}
        />
      </span>
    </label>
  );

  const dateFromField = (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-medium text-neutral-700">
        From date
      </span>
      <span className="relative block">
        <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <input
          className="sm-input pl-10"
          type="date"
          value={dateFrom}
          onChange={(event) => updateDateFrom(event.target.value)}
        />
      </span>
    </label>
  );

  const dateToField = (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-medium text-neutral-700">
        To date
      </span>
      <span className="relative block">
        <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <input
          className="sm-input pl-10"
          type="date"
          value={dateTo}
          onChange={(event) => updateDateTo(event.target.value)}
        />
      </span>
    </label>
  );

  const viewLinkClass =
    "inline-flex min-h-9 items-center gap-1.5 rounded-control px-3 text-xs font-semibold text-primary-700 transition-colors hover:bg-primary-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500";

  return (
    <MotionConfig reducedMotion="user">
      <PageTransition>
        <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
          <PageBanner
            title="Sales History"
            subtitle="Search completed sales and open saved receipt details."
            actions={
              <Link
                to="/pos"
                className="inline-flex min-h-10 items-center gap-2 rounded-control bg-primary-600 px-4 text-sm font-medium text-white shadow-sm shadow-primary-600/15 transition-colors hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                <ShoppingCart className="h-4 w-4" />
                New sale
              </Link>
            }
          />

          <NoticeBanner
            message={invoiceDownloadError}
            tone="error"
            onDismiss={() => setInvoiceDownloadError("")}
          />

          {/* Filters */}
          <section aria-label="Sales filters">
            {/* Mobile: search + Filters button (opens bottom sheet) */}
            <div className="flex gap-2 sm:hidden">
              <div className="min-w-0 flex-1">{searchField}</div>
              <button
                type="button"
                onClick={() => setFiltersOpen(true)}
                aria-haspopup="dialog"
                className="relative inline-flex h-11 shrink-0 items-center gap-2 rounded-control border border-outline bg-surface px-3.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filters
                {activeDateCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-semibold text-white">
                    {activeDateCount}
                  </span>
                )}
              </button>
            </div>

            {/* Tablet & desktop: always-visible filter bar */}
            <div className="hidden grid-cols-2 items-end gap-3 rounded-card border border-outline bg-surface p-4 shadow-card sm:grid lg:grid-cols-[minmax(200px,1.4fr)_minmax(140px,1fr)_minmax(140px,1fr)_auto]">
              <div className="col-span-2 lg:col-span-1">
                <span className="mb-1.5 block text-xs font-medium text-neutral-700">
                  Search sale number
                </span>
                {searchField}
              </div>
              <div className="min-w-0">
                {dateFromField}
              </div>
              <div className="min-w-0">
                {dateToField}
              </div>
              <div className="col-span-2 lg:col-span-1 min-w-0">
                <Button
                  variant="outline"
                  onClick={clearFilters}
                  disabled={!hasAnyFilter}
                >
                  Clear filters
                </Button>
              </div>
            </div>

            {/* Active date chips */}
            <AnimatePresence initial={false}>
              {activeDateCount > 0 && (
                <motion.div
                  key="chips"
                  initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                  transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-wrap items-center gap-2 pt-3">
                    {dateFrom && (
                      <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary-50 py-1 pr-1 pl-3 text-xs font-medium text-primary-700 ring-1 ring-primary-100 ring-inset">
                        <span className="truncate">From {dateFrom}</span>
                        <button
                          type="button"
                          onClick={() => updateDateFrom("")}
                          aria-label="Remove from date filter"
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-primary-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )}
                    {dateTo && (
                      <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary-50 py-1 pr-1 pl-3 text-xs font-medium text-primary-700 ring-1 ring-primary-100 ring-inset">
                        <span className="truncate">To {dateTo}</span>
                        <button
                          type="button"
                          onClick={() => updateDateTo("")}
                          aria-label="Remove to date filter"
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-primary-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-neutral-600 transition-colors hover:bg-neutral-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 sm:hidden"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Clear filters
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {error ? (
            <ErrorState
              message={error}
              onRetry={() => setRefreshKey((current) => current + 1)}
            />
          ) : loading ? (
            <>
              <div className="hidden lg:block">
                <TableSkeleton rows={6} columns={9} />
              </div>
              <div className="lg:hidden">
                <LoadingState label="Loading sales history..." />
              </div>
            </>
          ) : sales.length === 0 ? (
            <EmptyState
              title="No sales found"
              description="Completed sales matching these search and date filters will appear here."
            />
          ) : (
            <section className="overflow-hidden rounded-card border border-outline bg-surface shadow-card">
              <div className="flex items-center justify-between gap-3 border-b border-neutral-100 px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-content">
                  <span className="flex h-8 w-8 items-center justify-center rounded-control bg-primary-50 text-primary-700">
                    <Receipt className="h-4 w-4" />
                  </span>
                  Completed sales
                </div>
                <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium text-neutral-600 tabular-nums">
                  {pagination.total} total
                </span>
              </div>

              {/* Desktop Table */}
              <div
                className="no-scrollbar hidden overflow-x-auto lg:block"
                data-pagination-content="sales-history"
              >
                <table className="sm-table">
                  <thead>
                    <tr>
                      <th className="pl-5">Sale number</th>
                      <th>Date &amp; time</th>
                      <th>Cashier</th>
                      <th className="text-right">Items</th>
                      <th className="text-right">Subtotal</th>
                      <th className="text-right">Discount</th>
                      <th className="text-right">Tax</th>
                      <th className="text-right">Total</th>
                      <th className="pr-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sales.map((sale) => (
                      <tr key={sale._id}>
                        <td className="pl-5 whitespace-nowrap">
                          <span className="rounded-md bg-neutral-100 px-2 py-1 font-mono text-xs font-semibold text-content">
                            {sale.saleNumber}
                          </span>
                        </td>
                        <td className="whitespace-nowrap text-neutral-600">
                          {formatDateTime(sale.saleDate)}
                        </td>
                        <td className="text-neutral-600">
                          {sale.soldBy?.name || "—"}
                        </td>
                        <td className="text-right text-neutral-600 tabular-nums">
                          {totalItems(sale)}
                        </td>
                        <td className="text-right whitespace-nowrap text-neutral-600 tabular-nums">
                          {formatCurrency(sale.subtotal)}
                        </td>
                        <td className="text-right whitespace-nowrap text-neutral-600 tabular-nums">
                          {formatCurrency(sale.totalDiscount)}
                        </td>
                        <td className="text-right whitespace-nowrap text-neutral-600 tabular-nums">
                          {formatCurrency(sale.taxTotal)}
                        </td>
                        <td className="text-right font-semibold whitespace-nowrap text-content tabular-nums">
                          {formatCurrency(sale.totalAmount)}
                        </td>
                        <td className="pr-5 text-right">
                          <div className="flex justify-end gap-1">
                            <Link
                              to={`/sales/${sale._id}`}
                              aria-label={`View receipt for ${sale.saleNumber}`}
                              className={viewLinkClass}
                            >
                              <Eye className="h-4 w-4" />
                              View
                            </Link>
                            {sale.status === "completed" && (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleDownloadInvoice(sale)}
                                  disabled={Boolean(downloadingSaleId)}
                                  aria-label={`Download invoice PDF for ${sale.saleNumber}`}
                                >
                                  {downloadingSaleId === sale._id ? (
                                    <LoaderCircle className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Download className="h-4 w-4" />
                                  )}
                                  {downloadingSaleId === sale._id
                                    ? "Downloading"
                                    : "PDF"}
                                </Button>
                                <Link
                                  to={`/returns/new?saleId=${sale._id}`}
                                  aria-label={`Start a return for ${sale.saleNumber}`}
                                  className={viewLinkClass}
                                >
                                  <RotateCcw className="h-4 w-4" />
                                  Return
                                </Link>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile & Tablet Cards */}
              <div
                className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 sm:gap-4 sm:p-4 lg:hidden"
                data-pagination-content="sales-history"
              >
                {sales.map((sale) => (
                  <div
                    key={sale._id}
                    className="sm-mobile-card flex min-w-0 flex-col"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-bold break-all text-content">
                          {sale.saleNumber}
                        </p>
                        <p className="mt-0.5 text-xs text-content-muted">
                          {formatDateTime(sale.saleDate)}
                        </p>
                      </div>
                      <span className="shrink-0 text-base font-semibold text-content tabular-nums">
                        {formatCurrency(sale.totalAmount)}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600">
                      <span>{sale.soldBy?.name || "—"}</span>
                      <span aria-hidden="true">·</span>
                      <span>{totalItems(sale)} item(s)</span>
                    </div>

                    <dl className="mt-3 grid grid-cols-1 gap-2 rounded-control bg-surface-muted px-3 py-2.5 text-xs min-[380px]:grid-cols-3">
                      <div className="min-w-0">
                        <dt className="text-content-muted">Subtotal</dt>
                        <dd className="mt-0.5 font-medium text-neutral-800 tabular-nums">
                          {formatCurrency(sale.subtotal)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-content-muted">Discount</dt>
                        <dd className="mt-0.5 font-medium text-neutral-800 tabular-nums">
                          {formatCurrency(sale.totalDiscount)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-content-muted">Tax</dt>
                        <dd className="mt-0.5 font-medium text-neutral-800 tabular-nums">
                          {formatCurrency(sale.taxTotal)}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-auto flex flex-wrap justify-end gap-1 border-t border-neutral-100 pt-3 [&:not(:first-child)]:mt-4">
                      <Link
                        to={`/sales/${sale._id}`}
                        aria-label={`View receipt for ${sale.saleNumber}`}
                        className={viewLinkClass}
                      >
                        <Eye className="h-4 w-4" />
                        View
                      </Link>
                      {sale.status === "completed" && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDownloadInvoice(sale)}
                            disabled={Boolean(downloadingSaleId)}
                            aria-label={`Download invoice PDF for ${sale.saleNumber}`}
                          >
                            {downloadingSaleId === sale._id ? (
                              <LoaderCircle className="h-4 w-4 animate-spin" />
                            ) : (
                              <Download className="h-4 w-4" />
                            )}
                            PDF
                          </Button>
                          <Link
                            to={`/returns/new?saleId=${sale._id}`}
                            aria-label={`Start a return for ${sale.saleNumber}`}
                            className={viewLinkClass}
                          >
                            <RotateCcw className="h-4 w-4" />
                            Return
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-neutral-100 px-4 py-3">
                <Pagination
                  page={pagination.page}
                  totalPages={pagination.totalPages}
                  total={pagination.total}
                  onPageChange={setPage}
                  scopeId="sales-history"
                  scrollKey={JSON.stringify([debouncedSearch, dateFrom, dateTo])}
                />
              </div>
            </section>
          )}
        </div>

        {/* Mobile filter bottom sheet */}
        <AnimatePresence>
          {filtersOpen && (
            <>
              <motion.div
                key="filters-backdrop"
                className="fixed inset-0 z-40 bg-neutral-900/40 backdrop-blur-[2px] sm:hidden"
                initial={reducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={reducedMotion ? undefined : { opacity: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.18 }}
                onClick={() => setFiltersOpen(false)}
              />
              <motion.div
                ref={filtersSheetRef}
                tabIndex={-1}
                key="filters-sheet"
                role="dialog"
                aria-modal="true"
                aria-label="Filters"
                className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl border-t border-outline bg-surface px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-overlay sm:hidden"
                initial={reducedMotion ? false : { y: "100%" }}
                animate={{ y: 0 }}
                exit={reducedMotion ? undefined : { y: "100%" }}
                transition={{ duration: reducedMotion ? 0 : 0.24, ease: EASE }}
              >
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-neutral-200" />
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-content">
                    Filters
                  </h2>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    aria-label="Close filters"
                    className="sm-icon-btn"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                </div>

                <div className="space-y-4">
                  {dateFromField}
                  {dateToField}
                  {invalidDateRange && (
                    <p
                      role="alert"
                      className="rounded-control bg-danger-50 px-3 py-2 text-xs font-medium text-danger-700"
                    >
                      End date must be on or after start date.
                    </p>
                  )}
                </div>

                <div className="mt-6 grid grid-cols-2 gap-3">
                  <Button
                    variant="outline"
                    onClick={clearFilters}
                    disabled={!hasAnyFilter}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Clear filters
                  </Button>
                  <Button onClick={() => setFiltersOpen(false)}>
                    Show results
                  </Button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </PageTransition>
    </MotionConfig>
  );
};
