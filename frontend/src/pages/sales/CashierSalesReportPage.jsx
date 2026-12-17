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
import { LoadingState } from "../../components/common/LoadingState";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { Pagination } from "../../components/common/Pagination";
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

const inputClassName =
  "h-11 w-full rounded-control border border-outline bg-surface px-3 text-sm text-content outline-none transition-colors hover:border-neutral-300 focus:border-primary-600 focus:ring-4 focus:ring-primary-600/10";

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

        <section
          aria-label="Cashier sales date filters"
          className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:gap-4">
            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                From date
              </span>
              <span className="relative block">
                <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  aria-label="From date"
                  className={`${inputClassName} pl-10`}
                  type="date"
                  value={range.dateFrom}
                  onChange={(event) =>
                    updateRange("dateFrom", event.target.value)
                  }
                />
              </span>
            </label>
            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                To date
              </span>
              <span className="relative block">
                <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  aria-label="To date"
                  className={`${inputClassName} pl-10`}
                  type="date"
                  value={range.dateTo}
                  onChange={(event) =>
                    updateRange("dateTo", event.target.value)
                  }
                />
              </span>
            </label>
            <div className="flex gap-2 sm:justify-end">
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
          <p className="mt-4 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-500">
            Revenue uses the saved final amount for each completed sale,
            including tax. The date range applies to the original sale date.
          </p>
        </section>

        {summaryError ? (
          <ErrorState message={summaryError} onRetry={retry} />
        ) : cashiersLoading ? (
          <LoadingState label="Loading cashier sales..." />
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
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
                  <h2 className="text-base font-semibold text-slate-900">
                    Sales by cashier
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Select a staff member to inspect individual transactions.
                  </p>
                </div>
                <div className="no-scrollbar overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-semibold sm:px-5">Cashier</th>
                        <th className="px-3 py-3 font-semibold">Role</th>
                        <th className="px-3 py-3 text-right font-semibold">Transactions</th>
                        <th className="px-3 py-3 text-right font-semibold">Units</th>
                        <th className="px-3 py-3 text-right font-semibold">Average sale</th>
                        <th className="px-4 py-3 text-right font-semibold sm:pr-5">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cashiers.map((cashier) => {
                        const expanded = selectedCashierId === cashier.cashierId;
                        const cashierDetails = expanded ? selectedDetails : null;

                        return (
                          <Fragment key={cashier.cashierId}>
                            <tr className="transition-colors hover:bg-slate-50">
                              <td className="px-4 py-3.5 sm:px-5">
                                <button
                                  type="button"
                                  aria-expanded={expanded}
                                  onClick={() => toggleCashier(cashier.cashierId)}
                                  className="inline-flex max-w-full items-center gap-2 text-left font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                                >
                                  {expanded ? (
                                    <ChevronDown className="h-4 w-4 shrink-0 text-indigo-600" />
                                  ) : (
                                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                  )}
                                  <span className="min-w-0">
                                    <span className="block break-words">{cashier.cashierName}</span>
                                    {cashier.cashierEmail && (
                                      <span className="mt-0.5 block break-all text-xs font-normal text-slate-500">
                                        {cashier.cashierEmail}
                                      </span>
                                    )}
                                  </span>
                                </button>
                              </td>
                              <td className="px-3 py-3.5 text-slate-600">
                                {formatRole(cashier.cashierRole)}
                              </td>
                              <td className="px-3 py-3.5 text-right font-medium tabular-nums">
                                {cashier.transactionCount}
                              </td>
                              <td className="px-3 py-3.5 text-right font-medium tabular-nums">
                                {cashier.totalUnitsSold}
                              </td>
                              <td className="px-3 py-3.5 text-right font-medium whitespace-nowrap tabular-nums">
                                {formatCurrency(cashier.averageTransactionValue)}
                              </td>
                              <td className="px-4 py-3.5 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums sm:pr-5">
                                {formatCurrency(cashier.totalRevenue)}
                              </td>
                            </tr>
                            {expanded && (
                              <tr>
                                <td colSpan={6} className="bg-slate-50 px-3 py-4 sm:px-5">
                                  {detailError ? (
                                    <ErrorState message={detailError} onRetry={retry} />
                                  ) : detailsLoading ? (
                                    <LoadingState label="Loading transactions..." />
                                  ) : cashierDetails ? (
                                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                                      <div className="flex flex-col gap-1 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                                        <div>
                                          <h3 className="text-sm font-semibold text-slate-900">
                                            {cashierDetails.cashier.cashierName}&apos;s transactions
                                          </h3>
                                          <p className="text-xs text-slate-500">
                                            {cashierDetails.pagination.totalSales} sale(s) in this date range
                                          </p>
                                        </div>
                                        <Badge tone="neutral">
                                          Page {cashierDetails.pagination.page} of {Math.max(cashierDetails.pagination.totalPages, 1)}
                                        </Badge>
                                      </div>
                                      {cashierDetails.sales.length === 0 ? (
                                        <p className="px-4 py-6 text-center text-sm text-slate-500">
                                          No transactions found for this cashier.
                                        </p>
                                      ) : (
                                        <div
                                          className="overflow-x-auto"
                                          data-pagination-content="cashier-transactions"
                                        >
                                          <table className="w-full min-w-[650px] text-left text-sm">
                                            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                                              <tr>
                                                <th className="px-4 py-2.5 font-semibold">Date / invoice</th>
                                                <th className="px-3 py-2.5 font-semibold">Customer</th>
                                                <th className="px-3 py-2.5 font-semibold">Items</th>
                                                <th className="px-4 py-2.5 text-right font-semibold">Sale total</th>
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                              {cashierDetails.sales.map((sale) => (
                                                <tr key={sale.saleNumber}>
                                                  <td className="px-4 py-3">
                                                    <span className="block text-slate-700">
                                                      {formatSaleDateTime(sale.saleDate)}
                                                    </span>
                                                    <span className="mt-0.5 block font-mono text-xs text-indigo-700">
                                                      {sale.saleNumber}
                                                    </span>
                                                  </td>
                                                  <td className="px-3 py-3 text-slate-700">
                                                    {sale.customerName || "Walk-in Customer"}
                                                  </td>
                                                  <td className="px-3 py-3 text-slate-600">
                                                    {(sale.items || [])
                                                      .map((item) => `${item.productName} × ${item.quantity}`)
                                                      .join(", ") || "—"}
                                                  </td>
                                                  <td className="px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums">
                                                    {formatCurrency(sale.totalAmount)}
                                                  </td>
                                                </tr>
                                              ))}
                                            </tbody>
                                          </table>
                                        </div>
                                      )}
                                      {cashierDetails.pagination.totalPages > 1 && (
                                        <div className="border-t border-slate-100 px-4 py-3">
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
              </section>
            )}
          </>
        )}
      </div>
    </PageTransition>
  );
};
