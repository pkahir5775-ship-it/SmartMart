import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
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
import { LoadingState } from "../../components/common/LoadingState";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { Pagination } from "../../components/common/Pagination";
import { useDebounce } from "../../hooks/useDebounce";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDateTime } from "../../utils/formatDateTime";
import { saveSaleInvoicePdf } from "../../utils/saleInvoiceDownload";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const inputClassName =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

const EASE = [0.22, 1, 0.36, 1];

const totalItems = (sale) =>
  Array.isArray(sale.items)
    ? sale.items.reduce(
        (total, item) => total + (Number(item.quantity) || 0),
        0,
      )
    : 0;

export const SalesHistoryPage = () => {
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
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          className={`${inputClassName} pl-10`}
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
      <span className="mb-1.5 block text-xs font-medium text-slate-600">
        From date
      </span>
      <span className="relative block">
        <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          className={`${inputClassName} pl-10`}
          type="date"
          value={dateFrom}
          onChange={(event) => updateDateFrom(event.target.value)}
        />
      </span>
    </label>
  );

  const dateToField = (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-medium text-slate-600">
        To date
      </span>
      <span className="relative block">
        <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          className={`${inputClassName} pl-10`}
          type="date"
          value={dateTo}
          onChange={(event) => updateDateTo(event.target.value)}
        />
      </span>
    </label>
  );

  const viewLinkClass =
    "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500";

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

          {invoiceDownloadError && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {invoiceDownloadError}
            </p>
          )}

          {/* Filters */}
          <section aria-label="Sales filters">
            {/* Mobile: search + Filters button (opens bottom sheet) */}
            <div className="flex gap-2 sm:hidden">
              <div className="min-w-0 flex-1">{searchField}</div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setFiltersOpen(true)}
                aria-haspopup="dialog"
                className="relative inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filters
                {activeDateCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold text-white">
                    {activeDateCount}
                  </span>
                )}
              </motion.button>
            </div>

            {/* Tablet & desktop: always-visible filter bar */}
            <div className="hidden grid-cols-2 items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid lg:grid-cols-[minmax(220px,1.4fr)_minmax(150px,1fr)_minmax(150px,1fr)_auto]">
              <div className="col-span-2 lg:col-span-1">
                <span className="mb-1.5 block text-xs font-medium text-slate-600">
                  Search sale number
                </span>
                {searchField}
              </div>
              {dateFromField}
              {dateToField}
              <div className="col-span-2 lg:col-span-1">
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
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-wrap items-center gap-2 pt-3">
                    {dateFrom && (
                      <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-indigo-50 py-1 pr-1 pl-3 text-xs font-medium text-indigo-700 ring-1 ring-indigo-100 ring-inset">
                        <span className="truncate">From {dateFrom}</span>
                        <button
                          type="button"
                          onClick={() => updateDateFrom("")}
                          aria-label="Remove from date filter"
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-indigo-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )}
                    {dateTo && (
                      <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-indigo-50 py-1 pr-1 pl-3 text-xs font-medium text-indigo-700 ring-1 ring-indigo-100 ring-inset">
                        <span className="truncate">To {dateTo}</span>
                        <button
                          type="button"
                          onClick={() => updateDateTo("")}
                          aria-label="Remove to date filter"
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-indigo-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:hidden"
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
            <LoadingState label="Loading sales history..." />
          ) : sales.length === 0 ? (
            <EmptyState
              title="No sales found"
              description="Completed sales matching these search and date filters will appear here."
            />
          ) : (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <Receipt className="h-4 w-4" />
                  </span>
                  Completed sales
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                  {pagination.total} total
                </span>
              </div>

              {/* Desktop Table */}
              <div
                className="no-scrollbar hidden overflow-x-auto lg:block"
                data-pagination-content="sales-history"
              >
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Sale number</th>
                      <th className="px-4 py-3 font-semibold">
                        Date &amp; time
                      </th>
                      <th className="px-4 py-3 font-semibold">Cashier</th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Items
                      </th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Subtotal
                      </th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Discount
                      </th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Tax
                      </th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Total
                      </th>
                      <th className="px-5 py-3 text-right font-semibold">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sales.map((sale, idx) => (
                      <motion.tr
                        key={sale._id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.22,
                          delay: 0.03 * Math.min(idx, 8),
                          ease: "easeOut",
                        }}
                        className="transition-colors hover:bg-slate-50"
                      >
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-800">
                            {sale.saleNumber}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-slate-600">
                          {formatDateTime(sale.saleDate)}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">
                          {sale.soldBy?.name || "—"}
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-600 tabular-nums">
                          {totalItems(sale)}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap text-slate-600 tabular-nums">
                          {formatCurrency(sale.subtotal)}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap text-slate-600 tabular-nums">
                          {formatCurrency(sale.totalDiscount)}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap text-slate-600 tabular-nums">
                          {formatCurrency(sale.taxTotal)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                          {formatCurrency(sale.totalAmount)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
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
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile & Tablet Cards */}
              <div
                className="grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 sm:gap-4 sm:p-4 lg:hidden"
                data-pagination-content="sales-history"
              >
                {sales.map((sale, idx) => (
                  <motion.div
                    key={sale._id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.22,
                      delay: 0.03 * Math.min(idx, 8),
                      ease: "easeOut",
                    }}
                    className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-bold break-all text-slate-900">
                          {sale.saleNumber}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatDateTime(sale.saleDate)}
                        </p>
                      </div>
                      <span className="shrink-0 text-lg font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(sale.totalAmount)}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span>{sale.soldBy?.name || "—"}</span>
                      <span aria-hidden="true">•</span>
                      <span>{totalItems(sale)} item(s)</span>
                    </div>

                    <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <dt className="text-slate-500">Subtotal</dt>
                        <dd className="mt-0.5 font-medium text-slate-800 tabular-nums">
                          {formatCurrency(sale.subtotal)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-slate-500">Discount</dt>
                        <dd className="mt-0.5 font-medium text-slate-800 tabular-nums">
                          {formatCurrency(sale.totalDiscount)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-slate-500">Tax</dt>
                        <dd className="mt-0.5 font-medium text-slate-800 tabular-nums">
                          {formatCurrency(sale.taxTotal)}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-auto flex justify-end gap-1 border-t border-slate-100 pt-3 [&:not(:first-child)]:mt-4">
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
                  </motion.div>
                ))}
              </div>

              <div className="border-t border-slate-100 px-4 py-4">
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
                className="fixed inset-0 z-40 bg-slate-900/40 sm:hidden"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => setFiltersOpen(false)}
              />
              <motion.div
                key="filters-sheet"
                role="dialog"
                aria-modal="true"
                aria-label="Filters"
                className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:hidden"
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ duration: 0.28, ease: EASE }}
              >
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200" />
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">
                    Filters
                  </h2>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    aria-label="Close filters"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="space-y-4">
                  {dateFromField}
                  {dateToField}
                  {invalidDateRange && (
                    <p
                      role="alert"
                      className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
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
