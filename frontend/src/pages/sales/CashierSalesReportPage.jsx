import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Receipt,
  RotateCcw,
  Users
} from "lucide-react";
import { getCashierSalesDetails, getCashierSalesReport } from "../../api/sales.api";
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
import { DashboardStatCard } from "../../components/dashboard/DashboardStatCard";
import { formatCurrency } from "../../utils/formatCurrency";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const localDateString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const makeInitialRange = () => {
  const dateTo = new Date();
  const dateFrom = new Date(dateTo);
  dateFrom.setDate(dateFrom.getDate() - 29);
  return {
    dateFrom: localDateString(dateFrom),
    dateTo: localDateString(dateTo)
  };
};

const inputClassName = "sm-input pl-10";

const formatSaleDateTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
};

const formatRole = (role) => role || "Former staff";

export const CashierSalesReportPage = () => {
  const [range, setRange] = useState(makeInitialRange);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [summaryResult, setSummaryResult] = useState({
    key: "",
    cashiers: [],
    error: ""
  });
  const [selectedCashierId, setSelectedCashierId] = useState("");
  const [detailPage, setDetailPage] = useState(1);
  const [detailsResult, setDetailsResult] = useState({
    key: "",
    result: null,
    error: ""
  });

  const invalidDateRange = Boolean(
    range.dateFrom && range.dateTo && range.dateFrom > range.dateTo
  );
  const summaryKey = JSON.stringify({ ...range, refreshKey });
  const detailsKey = JSON.stringify({
    selectedCashierId,
    ...range,
    detailPage,
    refreshKey
  });

  const defaultRange = makeInitialRange();
  const activeFilterCount = (range.dateFrom !== defaultRange.dateFrom || range.dateTo !== defaultRange.dateTo) ? 1 : 0;

  const refreshReport = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.SALES_CHANGED, DASHBOARD_EVENTS.SALES_RETURNS_CHANGED],
    refreshReport,
  );

  useEffect(() => {
    let active = true;
    if (invalidDateRange) return undefined;

    getCashierSalesReport(range)
      .then((response) => {
        if (active) {
          setSummaryResult({
            key: summaryKey,
            cashiers: response.data.cashiers || [],
            error: ""
          });
        }
      })
      .catch((error) => {
        if (active) {
          setSummaryResult({
            key: summaryKey,
            cashiers: [],
            error: error.message || "Unable to load cashier sales."
          });
        }
      });

    return () => {
      active = false;
    };
  }, [range, refreshKey, invalidDateRange, summaryKey]);

  useEffect(() => {
    let active = true;
    if (!selectedCashierId || invalidDateRange) return undefined;

    getCashierSalesDetails({
      cashierId: selectedCashierId,
      ...range,
      page: detailPage,
      limit: 10
    })
      .then((response) => {
        if (active) {
          setDetailsResult({
            key: detailsKey,
            result: response.data,
            error: ""
          });
        }
      })
      .catch((error) => {
        if (active) {
          setDetailsResult({
            key: detailsKey,
            result: null,
            error: error.message || "Unable to load cashier transactions."
          });
        }
      });

    return () => {
      active = false;
    };
  }, [
    selectedCashierId,
    range,
    detailPage,
    refreshKey,
    invalidDateRange,
    detailsKey
  ]);

  const cashiersLoading =
    !invalidDateRange && summaryResult.key !== summaryKey;
  const cashiers = useMemo(
    () => (cashiersLoading ? [] : summaryResult.cashiers),
    [cashiersLoading, summaryResult.cashiers]
  );
  const summaryError = invalidDateRange
    ? "End date must be on or after start date."
    : !cashiersLoading && summaryResult.key === summaryKey
      ? summaryResult.error
      : "";
  const totals = useMemo(
    () =>
      cashiers.reduce(
        (result, cashier) => ({
          revenue: result.revenue + Number(cashier.totalRevenue || 0),
          transactions:
            result.transactions + Number(cashier.transactionCount || 0)
        }),
        { revenue: 0, transactions: 0 }
      ),
    [cashiers]
  );
  const selectedDetails =
    detailsResult.key === detailsKey ? detailsResult.result : null;
  const detailsRequestCurrent = detailsResult.key === detailsKey;
  const detailsLoading =
    Boolean(selectedCashierId) &&
    !invalidDateRange &&
    !detailsRequestCurrent;
  const detailError =
    detailsResult.key === detailsKey ? detailsResult.error : "";

  const updateRange = (key, value) => {
    setRange((current) => ({ ...current, [key]: value }));
    setDetailPage(1);
  };

  const toggleCashier = (cashierId) => {
    setSelectedCashierId((current) =>
      current === cashierId ? "" : cashierId
    );
    setDetailPage(1);
    setDetailsResult({ key: "", result: null, error: "" });
  };

  const retry = () => setRefreshKey((current) => current + 1);

  const renderFilterFields = () => (
    <>
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end sm:gap-4">
        <label className="block min-w-0">
          <span className="mb-1.5 block text-xs font-medium text-content-muted">
            From date
          </span>
          <span className="relative block min-w-0">
            <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              aria-label="From date"
              className={inputClassName}
              type="date"
              value={range.dateFrom}
              onChange={(event) => updateRange("dateFrom", event.target.value)}
            />
          </span>
        </label>
        <label className="block min-w-0">
          <span className="mb-1.5 block text-xs font-medium text-content-muted">
            To date
          </span>
          <span className="relative block min-w-0">
            <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              aria-label="To date"
              className={inputClassName}
              type="date"
              value={range.dateTo}
              onChange={(event) => updateRange("dateTo", event.target.value)}
            />
          </span>
        </label>
        <div className="flex min-w-0 flex-wrap gap-2 sm:justify-end">
          <Button
            variant="outline"
            onClick={() => {
              setRange(makeInitialRange());
              setDetailPage(1);
            }}
          >
            <RotateCcw className="h-4 w-4" />
            Last 30 days
          </Button>
          <Button variant="outline" onClick={retry} disabled={cashiersLoading}>
            Refresh
          </Button>
        </div>
      </div>
      <p className="mt-4 rounded-control bg-surface-muted/70 px-3.5 py-2.5 text-xs leading-relaxed text-content-muted">
        Revenue uses the saved final amount for each completed sale, including
        tax. The date range applies to the original sale date.
      </p>
    </>
  );

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
        <PageBanner
          title="Cashier-wise Sales Report"
          subtitle="Compare completed sales by POS staff and review each cashier's transactions."
          actions={
            <Badge tone="info">
              <Users className="h-3.5 w-3.5" />
              Admin report
            </Badge>
          }
        />

        <MobileFiltersButton onClick={() => setFiltersOpen(true)} activeCount={activeFilterCount} />

        <MobileFiltersModal
          isOpen={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          title="Cashier sales filters"
          onReset={() => { setRange(makeInitialRange()); setDetailPage(1); }}
        >
          {renderFilterFields()}
        </MobileFiltersModal>

        {summaryError ? (
          <ErrorState message={summaryError} onRetry={retry} />
        ) : cashiersLoading ? (
          <div className="space-y-5">
            <DashboardSkeleton cards={3} />
            <div className="hidden lg:block">
              <TableSkeleton rows={5} columns={6} />
            </div>
            <div className="lg:hidden">
              <LoadingState label="Loading cashier sales..." />
            </div>
          </div>
        ) : (
          <>
            <section
              aria-label="Cashier report summary"
              className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4"
            >
              <DashboardStatCard
                title="Total Revenue"
                value={formatCurrency(totals.revenue)}
                subtitle="saved completed-sale totals"
                icon={Receipt}
                accent="indigo"
              />
              <DashboardStatCard
                title="Transactions"
                value={String(totals.transactions)}
                subtitle="completed sales"
                icon={Receipt}
                accent="violet"
              />
              <DashboardStatCard
                title="POS Staff"
                value={String(cashiers.length)}
                subtitle="with sales in this period"
                icon={Users}
                accent="emerald"
              />
            </section>

            {cashiers.length === 0 ? (
              <EmptyState
                title="No completed sales in this date range"
                description="Choose another date range to view cashier performance."
              />
            ) : (
              <section className="overflow-hidden rounded-card border border-outline bg-surface shadow-card">
                <div className="border-b border-outline px-4 py-4 sm:px-5">
                  <h2 className="text-base font-semibold text-content">
                    Sales by cashier
                  </h2>
                  <p className="mt-1 text-xs text-content-muted">
                    Select a staff member to inspect individual transactions.
                  </p>
                </div>
                <div className="no-scrollbar hidden overflow-x-auto lg:block">
                  <table className="sm-table min-w-[700px]">
                    <thead>
                      <tr>
                        <th>Cashier</th>
                        <th>Role</th>
                        <th className="text-right">Transactions</th>
                        <th className="text-right">Units</th>
                        <th className="text-right">Average sale</th>
                        <th className="text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cashiers.map((cashier) => {
                        const expanded = selectedCashierId === cashier.cashierId;
                        const cashierDetails = expanded ? selectedDetails : null;

                        return (
                          <Fragment key={cashier.cashierId}>
                            <tr>
                              <td>
                                <button
                                  type="button"
                                  aria-expanded={expanded}
                                  onClick={() => toggleCashier(cashier.cashierId)}
                                  className="inline-flex max-w-full items-center gap-2 text-left font-semibold text-content focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30"
                                >
                                  {expanded ? (
                                    <ChevronDown className="h-4 w-4 shrink-0 text-primary-600" />
                                  ) : (
                                    <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" />
                                  )}
                                  <span className="min-w-0">
                                    <span className="block break-words">{cashier.cashierName}</span>
                                    {cashier.cashierEmail && (
                                      <span className="mt-0.5 block break-all text-xs font-normal text-content-muted">
                                        {cashier.cashierEmail}
                                      </span>
                                    )}
                                  </span>
                                </button>
                              </td>
                              <td className="text-content-muted">
                                {formatRole(cashier.cashierRole)}
                              </td>
                              <td className="text-right font-medium tabular-nums">
                                {cashier.transactionCount}
                              </td>
                              <td className="text-right font-medium tabular-nums">
                                {cashier.totalUnitsSold}
                              </td>
                              <td className="text-right font-medium whitespace-nowrap tabular-nums">
                                {formatCurrency(cashier.averageTransactionValue)}
                              </td>
                              <td className="text-right font-semibold whitespace-nowrap text-content tabular-nums">
                                {formatCurrency(cashier.totalRevenue)}
                              </td>
                            </tr>
                            {expanded && (
                              <tr className="hover:bg-transparent">
                                <td colSpan={6} className="bg-surface-muted/60 px-3 py-4 sm:px-5">
                                  {detailError ? (
                                    <ErrorState message={detailError} onRetry={retry} />
                                  ) : detailsLoading ? (
                                    <LoadingState label="Loading transactions..." />
                                  ) : cashierDetails ? (
                                    <div className="overflow-hidden rounded-card border border-outline bg-surface shadow-xs">
                                      <div className="flex flex-col gap-1 border-b border-outline px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                                        <div>
                                          <h3 className="text-sm font-semibold text-content">
                                            {cashierDetails.cashier.cashierName}&apos;s transactions
                                          </h3>
                                          <p className="text-xs text-content-muted">
                                            {cashierDetails.pagination.totalSales} sale(s) in this date range
                                          </p>
                                        </div>
                                        <Badge tone="neutral">
                                          Page {cashierDetails.pagination.page} of {Math.max(cashierDetails.pagination.totalPages, 1)}
                                        </Badge>
                                      </div>
                                      {cashierDetails.sales.length === 0 ? (
                                        <p className="px-4 py-6 text-center text-sm text-content-muted">
                                          No transactions found for this cashier.
                                        </p>
                                      ) : (
                                        <div
                                          className="sm-table-wrap rounded-none border-0 shadow-none"
                                          data-pagination-content="cashier-transactions"
                                        >
                                          <table className="sm-table min-w-[650px]">
                                            <thead>
                                              <tr>
                                                <th>Date / invoice</th>
                                                <th>Customer</th>
                                                <th>Items</th>
                                                <th className="text-right">Sale total</th>
                                              </tr>
                                            </thead>
                                            <tbody>
                                              {cashierDetails.sales.map((sale) => (
                                                <tr key={sale.saleNumber}>
                                                  <td>
                                                    <span className="block text-content">
                                                      {formatSaleDateTime(sale.saleDate)}
                                                    </span>
                                                    <span className="mt-0.5 block font-mono text-xs text-primary-700">
                                                      {sale.saleNumber}
                                                    </span>
                                                  </td>
                                                  <td className="text-content">
                                                    {sale.customerName || "Walk-in Customer"}
                                                  </td>
                                                  <td className="text-content-muted">
                                                    {(sale.items || [])
                                                      .map((item) => `${item.productName} × ${item.quantity}`)
                                                      .join(", ") || "—"}
                                                  </td>
                                                  <td className="text-right font-semibold whitespace-nowrap tabular-nums">
                                                    {formatCurrency(sale.totalAmount)}
                                                  </td>
                                                </tr>
                                              ))}
                                            </tbody>
                                          </table>
                                        </div>
                                      )}
                                      {cashierDetails.pagination.totalPages > 1 && (
                                        <div className="border-t border-outline px-4 py-3">
                                          <Pagination
                                            page={cashierDetails.pagination.page}
                                            totalPages={cashierDetails.pagination.totalPages}
                                            total={cashierDetails.pagination.totalSales}
                                            onPageChange={setDetailPage}
                                            scopeId="cashier-transactions"
                                            scrollKey={JSON.stringify([
                                              selectedCashierId,
                                              range,
                                            ])}
                                          />
                                        </div>
                                      )}
                                    </div>
                                  ) : null}
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile & Tablet Cashier Cards */}
                <div className="space-y-2.5 p-3 lg:hidden">
                  {cashiers.map((cashier) => {
                    const expanded = selectedCashierId === cashier.cashierId;
                    const cashierDetails = expanded ? selectedDetails : null;
                    return (
                      <article key={cashier.cashierId} className="sm-mobile-card space-y-3 text-xs">
                        <button
                          type="button"
                          aria-expanded={expanded}
                          onClick={() => toggleCashier(cashier.cashierId)}
                          className="flex w-full items-start justify-between gap-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30"
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-sm font-semibold text-content">
                              {expanded ? (
                                <ChevronDown className="h-4 w-4 shrink-0 text-primary-600" />
                              ) : (
                                <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" />
                              )}
                              <span className="break-words">{cashier.cashierName}</span>
                            </p>
                            {cashier.cashierEmail && (
                              <p className="mt-0.5 pl-5.5 text-content-muted break-all">
                                {cashier.cashierEmail}
                              </p>
                            )}
                          </div>
                          <Badge tone="neutral" className="shrink-0">
                            {formatRole(cashier.cashierRole)}
                          </Badge>
                        </button>
                        <dl className="grid grid-cols-2 gap-2 rounded-control bg-surface-muted p-2.5">
                          <div>
                            <dt className="text-content-muted">Transactions</dt>
                            <dd className="mt-0.5 font-semibold tabular-nums">{cashier.transactionCount}</dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">Units sold</dt>
                            <dd className="mt-0.5 font-semibold tabular-nums">{cashier.totalUnitsSold}</dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">Avg. sale</dt>
                            <dd className="mt-0.5 font-medium tabular-nums">{formatCurrency(cashier.averageTransactionValue)}</dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">Revenue</dt>
                            <dd className="mt-0.5 font-bold text-content tabular-nums">{formatCurrency(cashier.totalRevenue)}</dd>
                          </div>
                        </dl>
                        {expanded && (
                          <div className="space-y-2 border-t border-outline pt-3">
                            {detailError ? (
                              <ErrorState message={detailError} onRetry={retry} />
                            ) : detailsLoading ? (
                              <LoadingState label="Loading transactions..." />
                            ) : cashierDetails?.sales?.length ? (
                              <>
                                {cashierDetails.sales.map((sale) => (
                                  <div key={sale.saleNumber} className="rounded-control border border-outline bg-surface p-2.5 space-y-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <span className="font-mono font-semibold text-primary-700 break-all">{sale.saleNumber}</span>
                                      <span className="shrink-0 font-bold tabular-nums">{formatCurrency(sale.totalAmount)}</span>
                                    </div>
                                    <p className="text-content-muted">
                                      {formatSaleDateTime(sale.saleDate)} · {sale.customerName || "Walk-in Customer"}
                                    </p>
                                    <p className="text-neutral-600">
                                      {(sale.items || []).map((item) => `${item.productName} × ${item.quantity}`).join(", ") || "—"}
                                    </p>
                                  </div>
                                ))}
                                {cashierDetails.pagination.totalPages > 1 && (
                                  <Pagination
                                    page={cashierDetails.pagination.page}
                                    totalPages={cashierDetails.pagination.totalPages}
                                    total={cashierDetails.pagination.totalSales}
                                    onPageChange={setDetailPage}
                                    scopeId="cashier-transactions-mobile"
                                  />
                                )}
                              </>
                            ) : (
                              <p className="text-center text-content-muted py-2">
                                No transactions found for this cashier.
                              </p>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </PageTransition>
  );
};
