import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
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
import {
  DashboardSkeleton,
  TableSkeleton,
} from "../../components/common/LoadingState";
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

const inputClassName = "sm-input pl-10";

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
const revealMotion = (delay, shouldReduceMotion) =>
  shouldReduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 10 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.28, delay: delay / 2, ease: [0.22, 1, 0.36, 1] },
      };

const rowMotion = (index, shouldReduceMotion) =>
  shouldReduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        transition: {
          duration: 0.2,
          delay: 0.025 * Math.min(index, 8),
          ease: "easeOut",
        },
      };

const statCardClass = "grid min-w-0 rounded-card";

const tablePanelClass =
  "min-w-0 overflow-hidden rounded-card border border-outline bg-surface shadow-card";

const tableTitleClass = "border-b border-outline px-4 py-3.5 sm:px-5 sm:py-4";

const INTERVAL_OPTIONS = [
  ["daily", "Daily"],
  ["weekly", "Weekly"],
  ["monthly", "Monthly"],
];

export const SalesAnalyticsPage = () => {
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();
  const reportsMode = location.pathname === "/reports";

  const statCardMotion = shouldReduceMotion
    ? {}
    : {
        whileTap: { scale: 0.99 },
        transition: { type: "spring", stiffness: 320, damping: 24 },
      };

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
            {...revealMotion(0.06, shouldReduceMotion)}
            className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5"
          >
            {/* Filter header + toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-content">
                  Sales Filters
                </h3>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-content-muted">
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
                whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                onClick={() => setShowDateFilters((current) => !current)}
                aria-expanded={showDateFilters}
                className={`inline-flex h-control shrink-0 items-center justify-center gap-2 rounded-control border px-3.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30 sm:px-4 ${
                  showDateFilters
                    ? "border-primary-200 bg-primary-50 text-primary-700"
                    : "border-outline bg-surface text-content hover:bg-surface-muted"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                {showDateFilters ? "Hide Filters" : "Filter"}
                <motion.span
                  animate={
                    shouldReduceMotion
                      ? undefined
                      : { rotate: showDateFilters ? 180 : 0 }
                  }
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
                  initial={
                    shouldReduceMotion ? false : { opacity: 0, height: 0 }
                  }
                  animate={{ opacity: 1, height: "auto" }}
                  exit={
                    shouldReduceMotion ? undefined : { opacity: 0, height: 0 }
                  }
                  transition={{ duration: 0.22, ease: "easeOut" }}
                  className="overflow-hidden"
                >
                  <div className="mt-4 space-y-4 rounded-card border border-outline bg-surface-muted/70 p-3 sm:p-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                      {/* From Date */}
                      <label className="group block min-w-0">
                        <span className="mb-1.5 block text-xs font-medium text-content-muted">
                          From date
                        </span>
                        <div className="relative">
                          <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors group-focus-within:text-primary-600" />
                          <input
                            className={inputClassName}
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
                        <span className="mb-1.5 block text-xs font-medium text-content-muted">
                          To date
                        </span>
                        <div className="relative">
                          <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors group-focus-within:text-primary-600" />
                          <input
                            className={inputClassName}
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
                        <legend className="mb-1.5 text-xs font-medium text-content-muted">
                          Trend interval
                        </legend>

                        <div className="flex h-control w-full rounded-control border border-outline bg-surface p-1">
                          {INTERVAL_OPTIONS.map(([value, label]) => (
                            <motion.button
                              key={value}
                              type="button"
                              aria-pressed={granularity === value}
                              onClick={() => setGranularity(value)}
                              whileTap={
                                shouldReduceMotion ? undefined : { scale: 0.97 }
                              }
                              className={`relative flex-1 rounded-lg text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30 ${
                                granularity === value
                                  ? "text-white"
                                  : "text-content-muted hover:bg-surface-muted hover:text-content"
                              }`}
                            >
                              {granularity === value && (
                                <motion.span
                                  layoutId={
                                    shouldReduceMotion
                                      ? undefined
                                      : "analytics-interval-indicator"
                                  }
                                  className="absolute inset-0 rounded-lg bg-primary-600"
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
                    <div className="flex justify-end border-t border-outline pt-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={clearFilters}
                        className="w-full sm:w-auto"
                      >
                        <RotateCcw className="h-4 w-4" />
                        Clear Filters
                      </Button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <p className="mt-4 rounded-control bg-surface-muted/70 px-3.5 py-2.5 text-xs leading-relaxed text-content-muted">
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
            <div className="space-y-5">
              <DashboardSkeleton cards={6} />
              <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-2">
                <TableSkeleton rows={5} columns={4} />
                <TableSkeleton rows={5} columns={3} />
              </div>
            </div>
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
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3"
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
                <motion.div
                  {...revealMotion(0.12, shouldReduceMotion)}
                  className="min-w-0"
                >
                  <SalesTrendChart data={trends} granularity={granularity} />
                </motion.div>

                <motion.div
                  {...revealMotion(0.18, shouldReduceMotion)}
                  className="min-w-0"
                >
                  <CategorySalesChart data={report.categories || []} />
                </motion.div>
              </section>

              {/* Products and Categories */}
              {!hasSales ? (
                <motion.div {...revealMotion(0.2, shouldReduceMotion)}>
                  <EmptyState
                    title="No completed sales in this date range"
                    description="Choose a different date range to view sales trends and product analytics."
                  />
                </motion.div>
              ) : (
                <section className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-2">
                  {/* Top Products */}
                  <motion.div
                    {...revealMotion(0.22, shouldReduceMotion)}
                    className={tablePanelClass}
                  >
                    <div className={tableTitleClass}>
                      <h2 className="text-base font-semibold text-content">
                        Top 10 selling products
                      </h2>

                      <p className="mt-1 text-xs text-content-muted">
                        Ranked by units sold; revenue uses saved line totals.
                      </p>
                    </div>

                    {(report.topProducts || []).length === 0 ? (
                      <div className="p-8 text-center text-sm text-content-muted">
                        No product sales in this date range.
                      </div>
                    ) : (
                      <div className="sm-table-wrap rounded-none border-0 shadow-none">
                        <table className="sm-table">
                          <thead>
                            <tr>
                              <th className="w-16">Rank</th>
                              <th>Product</th>
                              <th className="text-right">Units</th>
                              <th className="text-right">Revenue</th>
                            </tr>
                          </thead>

                          <tbody>
                            {report.topProducts.map((product, index) => (
                              <motion.tr
                                key={`${product.productId || product.sku}-${index}`}
                                {...rowMotion(index, shouldReduceMotion)}
                              >
                                <td>
                                  <span
                                    className={`inline-flex h-7 min-w-[2rem] items-center justify-center rounded-lg px-2 text-xs font-semibold tabular-nums ${
                                      index < 3
                                        ? "bg-primary-600 text-white"
                                        : "bg-surface-muted text-content-muted"
                                    }`}
                                  >
                                    #{index + 1}
                                  </span>
                                </td>

                                <td className="min-w-0">
                                  <p className="font-semibold break-words text-content">
                                    {product.productName}
                                  </p>

                                  <p className="mt-0.5 font-mono text-[11px] break-all text-content-muted">
                                    SKU {product.sku}
                                  </p>
                                </td>

                                <td className="text-right font-medium text-content tabular-nums">
                                  {product.unitsSold}
                                </td>

                                <td className="text-right font-semibold whitespace-nowrap text-content tabular-nums">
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
                    {...revealMotion(0.28, shouldReduceMotion)}
                    className={tablePanelClass}
                  >
                    <div className={tableTitleClass}>
                      <h2 className="text-base font-semibold text-content">
                        Category sales breakdown
                      </h2>

                      <p className="mt-1 text-xs text-content-muted">
                        Category is read from the product&apos;s current catalog
                        record.
                      </p>
                    </div>

                    {(report.categories || []).length === 0 ? (
                      <div className="p-8 text-center text-sm text-content-muted">
                        No category sales in this date range.
                      </div>
                    ) : (
                      <div className="sm-table-wrap rounded-none border-0 shadow-none">
                        <table className="sm-table">
                          <thead>
                            <tr>
                              <th>Category</th>
                              <th className="text-right">Units</th>
                              <th className="text-right">Revenue</th>
                            </tr>
                          </thead>

                          <tbody>
                            {report.categories.map((category, index) => (
                              <motion.tr
                                key={`${category.categoryId || category.categoryName}-${index}`}
                                {...rowMotion(index, shouldReduceMotion)}
                              >
                                <td className="font-semibold break-words text-content">
                                  {category.categoryName}
                                </td>

                                <td className="text-right font-medium text-content tabular-nums">
                                  {category.productsSold}
                                </td>

                                <td className="text-right font-semibold whitespace-nowrap text-content tabular-nums">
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
                  {...revealMotion(0.3, shouldReduceMotion)}
                  className="flex flex-col gap-3 rounded-card border border-primary-200 bg-primary-50/70 px-4 py-4 text-sm text-primary-900 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <span className="font-medium">
                    CSV export contains this filtered summary, trend series, top
                    products and category breakdown.
                  </span>

                  <div className="inline-flex shrink-0 self-start sm:self-auto">
                    <Button size="sm" variant="outline" onClick={handleExport}>
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </Button>
                  </div>
                </motion.div>
              )}
            </>
          )}
        </div>
      </PageTransition>
    </MotionConfig>
  );
};
