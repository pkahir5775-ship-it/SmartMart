import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  Download,
  IndianRupee,
  Package,
  Receipt,
  RotateCcw,
  SlidersHorizontal,
  Tag,
  TrendingUp,
} from "lucide-react";
import { getSalesAnalyticsTrends, getSalesReport } from "../../api/sales.api";
import { CategorySalesChart } from "../../components/analytics/CategorySalesChart";
import { SalesTrendChart } from "../../components/analytics/SalesTrendChart";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { DashboardStatCard } from "../../components/dashboard/DashboardStatCard";
import { formatCurrency } from "../../utils/formatCurrency";
import { createSalesReportCsv } from "../../utils/salesReportCsv";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const localDateString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const makeInitialRange = () => {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 29);

  return {
    dateFrom: localDateString(start),
    dateTo: localDateString(end),
  };
};

const reportNumber = (value) => Number(value || 0);

const inputClassName =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition-colors hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

const downloadCsv = (csv, range) => {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `smartmart-sales-report-${range.dateFrom}-to-${range.dateTo}.csv`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// UI-only style and animation settings
const revealMotion = (delay) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.3, delay: delay / 2, ease: [0.22, 1, 0.36, 1] },
});

const rowMotion = (index) => ({
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  transition: {
    duration: 0.22,
    delay: 0.03 * Math.min(index, 8),
    ease: "easeOut",
  },
});

const statCardMotion = {
  whileTap: { scale: 0.99 },
  transition: { type: "spring", stiffness: 320, damping: 24 },
};

const statCardClass = "grid min-w-0 rounded-2xl";

const chartPanelClass =
  "min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm";

const tablePanelClass =
  "min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm";

const tableTitleClass = "border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4";

const tableHeadClass =
  "border-b border-slate-200 bg-slate-50 text-xs text-slate-500";

const INTERVAL_OPTIONS = [
  ["daily", "Daily"],
  ["weekly", "Weekly"],
  ["monthly", "Monthly"],
];

export const SalesAnalyticsPage = () => {
  const location = useLocation();
  const reportsMode = location.pathname === "/reports";

  const [range, setRange] = useState(makeInitialRange);
  const [granularity, setGranularity] = useState("daily");
  const [refreshKey, setRefreshKey] = useState(0);

  // Controls expandable date filters
  const [showDateFilters, setShowDateFilters] = useState(false);

  const [result, setResult] = useState({
    key: "",
    report: null,
    trends: [],
    error: "",
  });

  const invalidDateRange = Boolean(
    range.dateFrom && range.dateTo && range.dateFrom > range.dateTo,
  );

  const requestKey = JSON.stringify({
    ...range,
    granularity,
    refreshKey,
  });
  const refreshSalesReport = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.SALES_CHANGED, DASHBOARD_EVENTS.SALES_RETURNS_CHANGED],
    refreshSalesReport,
  );

  useEffect(() => {
    let active = true;

    if (invalidDateRange) return undefined;

    Promise.all([
      getSalesReport({ ...range, limit: 10 }),
      getSalesAnalyticsTrends({ ...range, granularity }),
    ])
      .then(([reportResponse, trendsResponse]) => {
        if (!active) return;

        setResult({
          key: requestKey,
          report: reportResponse.data,
          trends: trendsResponse.data.trends || [],
          error: "",
        });
      })
      .catch((requestError) => {
        if (active) {
          setResult({
            key: requestKey,
            report: null,
            trends: [],
            error: requestError.message || "Unable to load sales analytics.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [range, granularity, refreshKey, invalidDateRange, requestKey]);

  const requestIsCurrent = result.key === requestKey;
  const report = requestIsCurrent ? result.report : null;
  const trends = requestIsCurrent ? result.trends : [];
  const loading = !invalidDateRange && !requestIsCurrent;

  const error = invalidDateRange
    ? "End date must be on or after start date."
    : requestIsCurrent
      ? result.error
      : "";

  const summary = report?.summary || {};
  const hasSales = reportNumber(summary.totalSales) > 0;

  const updateRange = (key, value) =>
    setRange((current) => ({ ...current, [key]: value }));

  // Clear filters and restore default date range
  const clearFilters = () => {
    setRange(makeInitialRange());
    setGranularity("daily");
  };

  const handleExport = () => {
    if (!report) return;

    downloadCsv(createSalesReportCsv(report, trends), range);
  };

  return (
    <MotionConfig reducedMotion="user">
      <PageTransition>
        <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
          <PageBanner
            title={reportsMode ? "Sales Reports" : "Sales Analytics"}
            subtitle={
              reportsMode
                ? "Review date-filtered sales totals and export an actual-data CSV report."
                : "Explore sales performance, revenue trends, top products and categories."
            }
            actions={
              <>
                <Badge tone="info">
                  <BarChart3 className="h-3.5 w-3.5" />
                  Completed sales
                </Badge>

                {reportsMode && (
                  <div className="inline-flex">
                    <Button
                      onClick={handleExport}
                      disabled={!report || loading || Boolean(error)}
                    >
                      <Download className="h-4 w-4" />
                      Export CSV
                    </Button>
                  </div>
                )}
              </>
            }
          />

          {/* Filters - collapsible panel */}
          <motion.section
            {...revealMotion(0.06)}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
          >
            {/* Filter header + toggle */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900">
                  Sales Filters
                </h3>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                  <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                  <span className="tabular-nums">
                    {range.dateFrom || "—"} to {range.dateTo || "—"}
                  </span>
                  {!reportsMode && (
                    <span className="capitalize">· {granularity}</span>
                  )}
                </p>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setShowDateFilters((current) => !current)}
                aria-expanded={showDateFilters}
                className={`inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:px-4 ${
                  showDateFilters
                    ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                {showDateFilters ? "Hide Filters" : "Filter"}
                <motion.span
                  animate={{ rotate: showDateFilters ? 180 : 0 }}
                  transition={{ duration: 0.2 }}
                  className="inline-flex"
                >
                  <ChevronDown className="h-4 w-4" />
                </motion.span>
              </motion.button>
            </div>

            {/* Expandable filter content */}
            <AnimatePresence initial={false}>
              {showDateFilters && (
                <motion.div
                  key="date-filters"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                  className="overflow-hidden"
                >
                  <div className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                      {/* From Date */}
                      <label className="group block min-w-0">
                        <span className="mb-1.5 block text-xs font-medium text-slate-600">
                          From date
                        </span>
                        <div className="relative">
                          <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600" />
                          <input
                            className={`${inputClassName} pl-10`}
                            type="date"
                            value={range.dateFrom}
                            onChange={(event) =>
                              updateRange("dateFrom", event.target.value)
                            }
                          />
                        </div>
                      </label>

                      {/* To Date */}
                      <label className="group block min-w-0">
                        <span className="mb-1.5 block text-xs font-medium text-slate-600">
                          To date
                        </span>
                        <div className="relative">
                          <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600" />
                          <input
                            className={`${inputClassName} pl-10`}
                            type="date"
                            value={range.dateTo}
                            onChange={(event) =>
                              updateRange("dateTo", event.target.value)
                            }
                          />
                        </div>
                      </label>
                    </div>

                    {/* Trend Interval */}
                    {!reportsMode && (
                      <fieldset className="min-w-0">
                        <legend className="mb-1.5 text-xs font-medium text-slate-600">
                          Trend interval
                        </legend>

                        <div className="flex h-11 w-full rounded-xl border border-slate-200 bg-white p-1">
                          {INTERVAL_OPTIONS.map(([value, label]) => (
                            <motion.button
                              key={value}
                              type="button"
                              aria-pressed={granularity === value}
                              onClick={() => setGranularity(value)}
                              whileTap={{ scale: 0.96 }}
                              className={`relative flex-1 rounded-lg text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                                granularity === value
                                  ? "text-white"
                                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                              }`}
                            >
                              {granularity === value && (
                                <motion.span
                                  layoutId="analytics-interval-indicator"
                                  className="absolute inset-0 rounded-lg bg-indigo-600"
                                  transition={{
                                    type: "spring",
                                    stiffness: 420,
                                    damping: 34,
                                  }}
                                />
                              )}
                              <span className="relative z-10">{label}</span>
                            </motion.button>
                          ))}
                        </div>
                      </fieldset>
                    )}

                    {/* Clear Filters */}
                    <div className="flex justify-end border-t border-slate-200 pt-3">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        onClick={clearFilters}
                        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:w-auto"
                      >
                        <RotateCcw className="h-4 w-4" />
                        Clear Filters
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <p className="mt-4 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-500">
              All amounts are based on completed MongoDB sales and the selected
              sale-date range. Revenue is the saved final sale amount, including
              tax.
            </p>
          </motion.section>

          {/* Analytics Content */}
          {error ? (
            <ErrorState
              message={error}
              onRetry={() => setRefreshKey((current) => current + 1)}
            />
          ) : loading ? (
            <LoadingState label="Loading sales analytics..." />
          ) : !report ? (
            <ErrorState
              message="Sales report data was not returned."
              onRetry={() => setRefreshKey((current) => current + 1)}
            />
          ) : (
            <>
              {/* Sales Summary */}
              <section
                aria-label="Sales summary"
                className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3"
              >
                <motion.div {...statCardMotion} className={statCardClass}>
                  <DashboardStatCard
                    title="Total Revenue"
                    value={formatCurrency(summary.totalRevenue)}
                    subtitle="final sale totals"
                    icon={IndianRupee}
                    accent="indigo"
                  />
                </motion.div>

                <motion.div {...statCardMotion} className={statCardClass}>
                  <DashboardStatCard
                    title="Total Sales"
                    value={String(summary.totalSales || 0)}
                    subtitle="completed transactions"
                    icon={Receipt}
                    accent="violet"
                    delay={0.04}
                  />
                </motion.div>

                <motion.div {...statCardMotion} className={statCardClass}>
                  <DashboardStatCard
                    title="Products Sold"
                    value={String(summary.totalProductsSold || 0)}
                    subtitle="total units"
                    icon={Package}
                    accent="emerald"
                    delay={0.08}
                  />
                </motion.div>

                <motion.div {...statCardMotion} className={statCardClass}>
                  <DashboardStatCard
                    title="Average Sale Value"
                    value={formatCurrency(summary.averageSaleValue)}
                    subtitle="per completed sale"
                    icon={TrendingUp}
                    accent="indigo"
                    delay={0.12}
                  />
                </motion.div>

                <motion.div {...statCardMotion} className={statCardClass}>
                  <DashboardStatCard
                    title="Total Discounts"
                    value={formatCurrency(summary.totalDiscounts)}
                    subtitle="applied to sales"
                    icon={Tag}
                    accent="amber"
                    delay={0.16}
                  />
                </motion.div>

                <motion.div {...statCardMotion} className={statCardClass}>
                  <DashboardStatCard
                    title="Tax on Sales"
                    value={formatCurrency(summary.totalTax)}
                    subtitle="tax assessed on completed sales"
                    icon={IndianRupee}
                    accent="violet"
                    delay={0.2}
                  />
                </motion.div>
              </section>

              {/* Charts */}
              <section className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-2">
                <motion.div {...revealMotion(0.12)} className={chartPanelClass}>
                  <SalesTrendChart data={trends} granularity={granularity} />
                </motion.div>

                <motion.div {...revealMotion(0.18)} className={chartPanelClass}>
                  <CategorySalesChart data={report.categories || []} />
                </motion.div>
              </section>

              {/* Products and Categories */}
              {!hasSales ? (
                <motion.div {...revealMotion(0.2)}>
                  <EmptyState
                    title="No completed sales in this date range"
                    description="Choose a different date range to view sales trends and product analytics."
                  />
                </motion.div>
              ) : (
                <section className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-2">
                  {/* Top Products */}
                  <motion.div
                    {...revealMotion(0.22)}
                    className={tablePanelClass}
                  >
                    <div className={tableTitleClass}>
                      <h2 className="text-base font-semibold text-slate-900">
                        Top 10 selling products
                      </h2>

                      <p className="mt-1 text-xs text-slate-500">
                        Ranked by units sold; revenue uses saved line totals.
                      </p>
                    </div>

                    {(report.topProducts || []).length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500">
                        No product sales in this date range.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className={tableHeadClass}>
                            <tr>
                              <th className="py-3 pr-2 pl-4 font-semibold sm:pl-5">
                                Rank
                              </th>
                              <th className="px-2 py-3 font-semibold sm:px-4">
                                Product
                              </th>
                              <th className="px-2 py-3 text-right font-semibold sm:px-4">
                                Units
                              </th>
                              <th className="py-3 pr-4 pl-2 text-right font-semibold sm:pr-5">
                                Revenue
                              </th>
                            </tr>
                          </thead>

                          <tbody className="divide-y divide-slate-100">
                            {report.topProducts.map((product, index) => (
                              <motion.tr
                                key={`${product.productId || product.sku}-${index}`}
                                {...rowMotion(index)}
                                className="transition-colors duration-150 hover:bg-slate-50"
                              >
                                <td className="py-3 pr-2 pl-4 sm:pl-5">
                                  <span
                                    className={`inline-flex h-7 min-w-[2rem] items-center justify-center rounded-lg px-2 text-xs font-semibold tabular-nums ${
                                      index < 3
                                        ? "bg-indigo-600 text-white"
                                        : "bg-slate-100 text-slate-600"
                                    }`}
                                  >
                                    #{index + 1}
                                  </span>
                                </td>

                                <td className="min-w-0 px-2 py-3 sm:px-4">
                                  <p className="font-semibold break-words text-slate-900">
                                    {product.productName}
                                  </p>

                                  <p className="mt-0.5 font-mono text-[11px] break-all text-slate-500">
                                    SKU {product.sku}
                                  </p>
                                </td>

                                <td className="px-2 py-3 text-right font-medium text-slate-700 tabular-nums sm:px-4">
                                  {product.unitsSold}
                                </td>

                                <td className="py-3 pr-4 pl-2 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums sm:pr-5">
                                  {formatCurrency(product.revenue)}
                                </td>
                              </motion.tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </motion.div>

                  {/* Category Sales */}
                  <motion.div
                    {...revealMotion(0.28)}
                    className={tablePanelClass}
                  >
                    <div className={tableTitleClass}>
                      <h2 className="text-base font-semibold text-slate-900">
                        Category sales breakdown
                      </h2>

                      <p className="mt-1 text-xs text-slate-500">
                        Category is read from the product&apos;s current catalog
                        record.
                      </p>
                    </div>

                    {(report.categories || []).length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500">
                        No category sales in this date range.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className={tableHeadClass}>
                            <tr>
                              <th className="py-3 pr-2 pl-4 font-semibold sm:pl-5">
                                Category
                              </th>

                              <th className="px-2 py-3 text-right font-semibold sm:px-4">
                                Units
                              </th>

                              <th className="py-3 pr-4 pl-2 text-right font-semibold sm:pr-5">
                                Revenue
                              </th>
                            </tr>
                          </thead>

                          <tbody className="divide-y divide-slate-100">
                            {report.categories.map((category, index) => (
                              <motion.tr
                                key={`${category.categoryId || category.categoryName}-${index}`}
                                {...rowMotion(index)}
                                className="transition-colors duration-150 hover:bg-slate-50"
                              >
                                <td className="py-3.5 pr-2 pl-4 font-semibold break-words text-slate-900 sm:pl-5">
                                  {category.categoryName}
                                </td>

                                <td className="px-2 py-3.5 text-right font-medium text-slate-700 tabular-nums sm:px-4">
                                  {category.productsSold}
                                </td>

                                <td className="py-3.5 pr-4 pl-2 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums sm:pr-5">
                                  {formatCurrency(category.revenue)}
                                </td>
                              </motion.tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </motion.div>
                </section>
              )}

              {/* Reports Export */}
              {reportsMode && (
                <motion.div
                  {...revealMotion(0.3)}
                  className="flex flex-col gap-3 rounded-2xl border border-indigo-100 bg-indigo-50 px-4 py-4 text-sm text-indigo-900 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <span className="font-medium">
                    CSV export contains this filtered summary, trend series, top
                    products and category breakdown.
                  </span>

                  <motion.div
                    whileTap={{ scale: 0.97 }}
                    className="inline-flex shrink-0 self-start sm:self-auto"
                  >
                    <Button size="sm" variant="outline" onClick={handleExport}>
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </Button>
                  </motion.div>
                </motion.div>
              )}
            </>
          )}
        </div>
      </PageTransition>
    </MotionConfig>
  );
};
