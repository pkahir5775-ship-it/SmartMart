import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
} from "motion/react";
import {
  BarChart3,
  CalendarDays,
  Download,
  IndianRupee,
  Package,
  Receipt,
  RotateCcw,
  SlidersHorizontal,
  Tag,
  TrendingUp,
  X,
} from "lucide-react";
import { getSalesAnalyticsTrends, getSalesReport } from "../../api/sales.api";
import { LazyCategorySalesChart } from "../../components/analytics/LazyCategorySalesChart";
import { LazySalesTrendChart } from "../../components/analytics/LazySalesTrendChart";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import {
  DashboardSkeleton,
  LoadingState,
  TableSkeleton,
} from "../../components/common/LoadingState";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { DashboardStatCard } from "../../components/dashboard/DashboardStatCard";
import { formatCurrency } from "../../utils/formatCurrency";
import { createSalesReportCsv } from "../../utils/salesReportCsv";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const indiaDateString = (date) => {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter(({ type }) => type !== "literal")
      .map(({ type, value }) => [type, value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
};

const makeInitialRange = () => {
  const dateTo = indiaDateString(new Date());
  const dateFrom = new Date(`${dateTo}T00:00:00.000Z`);
  dateFrom.setUTCDate(dateFrom.getUTCDate() - 29);

  return {
    dateFrom: dateFrom.toISOString().slice(0, 10),
    dateTo,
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
        transition: {
          duration: 0.28,
          delay: delay / 2,
          ease: [0.22, 1, 0.36, 1],
        },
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
const EMPTY_DATA = [];

// Everything below Tailwind's `sm` breakpoint (phones only).
const MOBILE_QUERY = "(max-width: 639.98px)";

const subscribeToMobile = (onChange) => {
  if (typeof window === "undefined") return () => {};

  if (typeof window.matchMedia !== "function") {
    window.addEventListener("resize", onChange);
    return () => window.removeEventListener("resize", onChange);
  }

  const media = window.matchMedia(MOBILE_QUERY);
  if (typeof media.addEventListener !== "function") {
    media.addListener(onChange);
    return () => media.removeListener(onChange);
  }

  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};

const getIsMobile = () => {
  if (typeof window === "undefined") return false;
  return typeof window.matchMedia === "function"
    ? window.matchMedia(MOBILE_QUERY).matches
    : window.innerWidth <= 639.98;
};

const useIsMobile = () =>
  useSyncExternalStore(
    subscribeToMobile,
    getIsMobile,
    () => false,
  );

// `translate` and `scale` utilities, so they don't clash with motion transforms.
const buttonMotion =
  "motion-safe:transition motion-safe:duration-150 motion-safe:hover:-translate-y-px motion-safe:active:scale-[0.97] disabled:pointer-events-none";

const fieldLabelClass = "mb-1.5 block text-xs font-medium text-content-muted";

const DateField = ({ label, value, onChange }) => (
  <label className="group block min-w-0">
    <span className={fieldLabelClass}>{label}</span>
    <div className="relative">
      <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors group-focus-within:text-primary-600" />
      <input
        // 16px text on phones stops iOS zooming the page on focus.
        className={`${inputClassName} h-control! w-full min-w-0 pl-10! max-sm:text-base!`}
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  </label>
);

const IntervalControl = ({ value, onChange, layoutId }) => {
  const shouldReduceMotion = useReducedMotion();

  return (
    <fieldset className="min-w-0">
      <legend className={fieldLabelClass}>Trend interval</legend>
      <div className="flex h-control w-full rounded-control border border-outline bg-surface p-1">
        {INTERVAL_OPTIONS.map(([option, label]) => (
          <motion.button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
            className={`relative flex-1 cursor-pointer rounded-lg text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30 ${
              value === option
                ? "text-white"
                : "text-content-muted hover:bg-surface-muted hover:text-content"
            }`}
          >
            {value === option && (
              <motion.span
                layoutId={shouldReduceMotion ? undefined : layoutId}
                className="absolute inset-0 rounded-lg bg-primary-600"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative z-10">{label}</span>
          </motion.button>
        ))}
      </div>
    </fieldset>
  );
};

const FOCUSABLE = "button:not([disabled]), input:not([disabled])";

// Phone filter sheet. It edits a draft; nothing is requested until Apply.
const SalesFilterSheet = ({
  values,
  showInterval,
  onApply,
  onReset,
  onClose,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [draft, setDraft] = useState(values);
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const invalid = Boolean(
    draft.dateFrom && draft.dateTo && draft.dateFrom > draft.dateTo,
  );

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab" || !panelRef.current) return;
      const items = panelRef.current.querySelectorAll(FOCUSABLE);
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [onClose]);

  const update = (key, value) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:hidden">
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-black/45"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sales-filter-sheet-title"
        className="relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-outline bg-surface shadow-overlay"
        initial={shouldReduceMotion ? false : { y: "100%" }}
        animate={{ y: 0 }}
        exit={shouldReduceMotion ? { opacity: 0 } : { y: "100%" }}
        transition={{
          duration: shouldReduceMotion ? 0 : 0.28,
          ease: [0.22, 1, 0.36, 1],
        }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-outline px-4 py-3">
          <h2
            id="sales-filter-sheet-title"
            className="text-base font-semibold text-content"
          >
            Sales Filters
          </h2>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close filters"
            onClick={onClose}
            className={`inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-control border border-outline text-content-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30 ${buttonMotion}`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
          <DateField
            label="From date"
            value={draft.dateFrom}
            onChange={(value) => update("dateFrom", value)}
          />
          <DateField
            label="To date"
            value={draft.dateTo}
            onChange={(value) => update("dateTo", value)}
          />
          {showInterval && (
            <IntervalControl
              value={draft.granularity}
              onChange={(value) => update("granularity", value)}
              layoutId="sales-sheet-interval"
            />
          )}
          {invalid && (
            <p role="alert" className="text-xs font-medium text-danger-700">
              End date must be on or after start date.
            </p>
          )}
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-3 border-t border-outline px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Button
            type="button"
            variant="outline"
            onClick={onReset}
            className={`w-full ${buttonMotion}`}
          >
            Reset Filters
          </Button>
          <Button
            type="button"
            onClick={() => onApply(draft)}
            disabled={invalid}
            className={`w-full ${buttonMotion}`}
          >
            Apply Filters
          </Button>
        </div>
      </motion.div>
    </div>
  );
};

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

  const [defaultRange] = useState(makeInitialRange);
  const [range, setRange] = useState(defaultRange);
  const [granularity, setGranularity] = useState("daily");
  const [refreshKey, setRefreshKey] = useState(0);
  const [trendsRetryKey, setTrendsRetryKey] = useState(0);

  const isMobile = useIsMobile();
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const closeFilterSheet = useCallback(() => setFilterSheetOpen(false), []);

  // Close the sheet if the screen grows past phone width (e.g. on rotation).
  if (filterSheetOpen && !isMobile) setFilterSheetOpen(false);

  const [reportResult, setReportResult] = useState({
    key: "",
    report: null,
    error: "",
  });
  const [trendsResult, setTrendsResult] = useState({
    key: "",
    trends: EMPTY_DATA,
    summary: null,
    error: "",
  });

  const invalidDateRange = Boolean(
    range.dateFrom && range.dateTo && range.dateFrom > range.dateTo,
  );

  const { dateFrom, dateTo } = range;
  const reportRequestKey = `${dateFrom}|${dateTo}|${refreshKey}`;
  const trendsRequestKey = `${reportRequestKey}|${granularity}|${trendsRetryKey}`;
  const refreshSalesReport = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  const refreshSalesTrends = useCallback(
    () => setTrendsRetryKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.SALES_CHANGED, DASHBOARD_EVENTS.SALES_RETURNS_CHANGED],
    refreshSalesReport,
  );

  useEffect(() => {
    if (invalidDateRange) return undefined;

    const controller = new AbortController();
    Promise.resolve()
      .then(() =>
        controller.signal.aborted
          ? null
          : getSalesReport(
              { dateFrom, dateTo, limit: 10 },
              { signal: controller.signal },
            ),
      )
      .then((response) => {
        if (!response || controller.signal.aborted) return;
        setReportResult({
          key: reportRequestKey,
          report: response.data,
          error: "",
        });
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setReportResult({
            key: reportRequestKey,
            report: null,
            error: requestError.message || "Unable to load sales analytics.",
          });
        }
      });

    return () => controller.abort();
  }, [
    dateFrom,
    dateTo,
    refreshKey,
    invalidDateRange,
    reportRequestKey,
  ]);

  useEffect(() => {
    if (invalidDateRange) return undefined;

    const controller = new AbortController();
    Promise.resolve()
      .then(() =>
        controller.signal.aborted
          ? null
          : getSalesAnalyticsTrends(
              { dateFrom, dateTo, granularity },
              { signal: controller.signal },
            ),
      )
      .then((response) => {
        if (!response || controller.signal.aborted) return;
        if (!response.data.summary) {
          throw new Error("Sales trend summary was not returned.");
        }
        setTrendsResult({
          key: trendsRequestKey,
          trends: response.data.trends || EMPTY_DATA,
          summary: response.data.summary,
          error: "",
        });
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setTrendsResult({
            key: trendsRequestKey,
            trends: EMPTY_DATA,
            summary: null,
            error: requestError.message || "Unable to load sales trends.",
          });
        }
      });

    return () => controller.abort();
  }, [
    dateFrom,
    dateTo,
    granularity,
    refreshKey,
    trendsRetryKey,
    invalidDateRange,
    trendsRequestKey,
  ]);

  const reportIsCurrent = reportResult.key === reportRequestKey;
  const trendsAreCurrent = trendsResult.key === trendsRequestKey;
  const report = reportIsCurrent ? reportResult.report : null;
  const trends = trendsAreCurrent ? trendsResult.trends : EMPTY_DATA;
  const reportLoading = !invalidDateRange && !reportIsCurrent;
  const trendsLoading = !invalidDateRange && !trendsAreCurrent;
  const summaryLoading = !reportsMode && trendsLoading;
  const loading = reportLoading || trendsLoading;
  const trendsError = trendsAreCurrent ? trendsResult.error : "";
  const error = invalidDateRange
    ? "End date must be on or after start date."
    : reportIsCurrent
      ? reportResult.error
      : "";

  const summary = reportsMode
    ? report?.summary || {}
    : trendsAreCurrent
      ? trendsResult.summary
      : null;
  const getSummaryValue = (value, formatter) => {
    if (summaryLoading) return "...";
    if (!summary) return "—";
    return formatter(value ?? 0);
  };
  const hasSales = reportNumber(report?.summary?.totalSales) > 0;
  const categories = report?.categories ?? EMPTY_DATA;

  const updateRange = useCallback(
    (key, value) =>
      setRange((current) =>
        current[key] === value ? current : { ...current, [key]: value },
      ),
    [],
  );

  // Clear filters and restore default date range
  const clearFilters = useCallback(() => {
    setRange(defaultRange);
    setGranularity("daily");
  }, [defaultRange]);

  // Write only what changed, so an untouched filter causes no new request.
  const applyFilters = useCallback((next) => {
    setRange((current) =>
      current.dateFrom === next.dateFrom && current.dateTo === next.dateTo
        ? current
        : { dateFrom: next.dateFrom, dateTo: next.dateTo },
    );
    setGranularity((current) =>
      current === next.granularity ? current : next.granularity,
    );
    setFilterSheetOpen(false);
  }, []);

  const resetFilters = useCallback(
    () => applyFilters({ ...defaultRange, granularity: "daily" }),
    [applyFilters, defaultRange],
  );

  const activeFilterCount = [
    range.dateFrom !== defaultRange.dateFrom ||
      range.dateTo !== defaultRange.dateTo,
    !reportsMode && granularity !== "daily",
  ].filter(Boolean).length;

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

          {/* Filters: inline from tablet up, bottom sheet on phones */}
          <motion.section
            {...revealMotion(0.06, shouldReduceMotion)}
            aria-labelledby="sales-filters-title"
            className="overflow-hidden rounded-card border border-outline bg-surface shadow-card"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:border-b sm:border-outline sm:px-5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700">
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3
                    id="sales-filters-title"
                    className="text-sm font-semibold text-content"
                  >
                    Sales Filters
                  </h3>
                  <p className="mt-0.5 text-xs text-content-muted">
                    <span className="tabular-nums">
                      {range.dateFrom || "—"} to {range.dateTo || "—"}
                    </span>
                    {!reportsMode && (
                      <span className="capitalize"> · {granularity}</span>
                    )}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearFilters}
                className={`max-sm:hidden! ${buttonMotion}`}
              >
                <RotateCcw className="h-4 w-4" />
                Clear Filters
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => setFilterSheetOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={filterSheetOpen}
                className={`w-full sm:hidden! ${buttonMotion}`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filter
                {activeFilterCount > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-600 px-1.5 text-[11px] font-semibold text-white">
                    {activeFilterCount}
                    <span className="sr-only"> active</span>
                  </span>
                )}
              </Button>
            </div>

            <div
              className={`grid gap-4 px-5 py-4 max-sm:hidden sm:grid-cols-2 ${
                reportsMode ? "" : "lg:grid-cols-3"
              }`}
            >
              <DateField
                label="From date"
                value={range.dateFrom}
                onChange={(value) => updateRange("dateFrom", value)}
              />
              <DateField
                label="To date"
                value={range.dateTo}
                onChange={(value) => updateRange("dateTo", value)}
              />
              {!reportsMode && (
                <div className="min-w-0 sm:col-span-2 lg:col-span-1">
                  <IntervalControl
                    value={granularity}
                    onChange={setGranularity}
                    layoutId="analytics-interval-indicator"
                  />
                </div>
              )}
            </div>

            {/* Mobile Filter Bar (phones only) */}
            <div className="sm:hidden px-4 py-3 space-y-3 border-t border-outline bg-surface-muted/70">
              <div className="grid grid-cols-2 gap-3">
                <DateField
                  label="From date"
                  value={range.dateFrom}
                  onChange={(value) => updateRange("dateFrom", value)}
                />
                <DateField
                  label="To date"
                  value={range.dateTo}
                  onChange={(value) => updateRange("dateTo", value)}
                />
              </div>
              {!reportsMode && (
                <div className="min-w-0">
                  <IntervalControl
                    value={granularity}
                    onChange={setGranularity}
                    layoutId="analytics-interval-indicator-mobile"
                  />
                </div>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearFilters}
                  className={buttonMotion}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFilterSheetOpen(true)}
                  aria-haspopup="dialog"
                  aria-expanded={filterSheetOpen}
                  className={buttonMotion}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Filters
                  {activeFilterCount > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-600 px-1.5 text-[11px] font-semibold text-white">
                      {activeFilterCount}
                      <span className="sr-only"> active</span>
                    </span>
                  )}
                </Button>
              </div>
            </div>

            <p className="border-t border-outline bg-surface-muted/70 px-4 py-2.5 text-xs leading-relaxed text-content-muted sm:px-5">
              All amounts are based on completed MongoDB sales and the selected
              sale-date range.{" "}
              {!reportsMode &&
                `Summary cards show the ${granularity} bucket containing the end date, clipped to this range. `}
              Revenue is the saved final sale amount, including tax.
            </p>
          </motion.section>

          {/* Analytics Content */}
          {error ? (
            <ErrorState
              message={error}
              onRetry={refreshSalesReport}
            />
          ) : reportLoading ? (
            <div className="space-y-5">
              <DashboardSkeleton cards={6} />
              <div className="hidden grid-cols-1 gap-4 sm:gap-6 xl:grid xl:grid-cols-2">
                <TableSkeleton rows={5} columns={4} />
                <TableSkeleton rows={5} columns={3} />
              </div>
              <div className="xl:hidden">
                <LoadingState label="Loading sales analytics..." />
              </div>
            </div>
          ) : !report ? (
            <ErrorState
              message="Sales report data was not returned."
              onRetry={refreshSalesReport}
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
                    value={getSummaryValue(summary?.totalRevenue, formatCurrency)}
                    subtitle="final sale totals"
                    icon={IndianRupee}
                    accent="indigo"
                  />
                </motion.div>

                <motion.div {...statCardMotion} className={statCardClass}>
                  <DashboardStatCard
                    title="Total Sales"
                    value={getSummaryValue(summary?.totalSales, String)}
                    subtitle="completed transactions"
                    icon={Receipt}
                    accent="violet"
                    delay={0.04}
                  />
                </motion.div>

                <motion.div {...statCardMotion} className={statCardClass}>
                  <DashboardStatCard
                    title="Products Sold"
                    value={getSummaryValue(summary?.totalProductsSold, String)}
                    subtitle="total units"
                    icon={Package}
                    accent="emerald"
                    delay={0.08}
                  />
                </motion.div>

                <motion.div {...statCardMotion} className={statCardClass}>
                  <DashboardStatCard
                    title="Average Sale Value"
                    value={getSummaryValue(summary?.averageSaleValue, formatCurrency)}
                    subtitle="per completed sale"
                    icon={TrendingUp}
                    accent="indigo"
                    delay={0.12}
                  />
                </motion.div>

                <motion.div {...statCardMotion} className={statCardClass}>
                  <DashboardStatCard
                    title="Total Discounts"
                    value={getSummaryValue(summary?.totalDiscounts, formatCurrency)}
                    subtitle="applied to sales"
                    icon={Tag}
                    accent="amber"
                    delay={0.16}
                  />
                </motion.div>

                <motion.div {...statCardMotion} className={statCardClass}>
                  <DashboardStatCard
                    title="Tax on Sales"
                    value={getSummaryValue(summary?.totalTax, formatCurrency)}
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
                  <LazySalesTrendChart
                    data={trends}
                    granularity={granularity}
                    loading={trendsLoading}
                    error={trendsError}
                    onRetry={refreshSalesTrends}
                  />
                </motion.div>

                <motion.div
                  {...revealMotion(0.18, shouldReduceMotion)}
                  className="min-w-0"
                >
                  <LazyCategorySalesChart data={categories} />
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
                      <>
                        {/* Desktop Table */}
                        <div className="hidden lg:block sm-table-wrap rounded-none border-0 shadow-none">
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

                        {/* Mobile & Tablet Cards */}
                        <div className="lg:hidden grid grid-cols-1 gap-3">
                          {report.topProducts.map((product, index) => (
                            <motion.div
                              key={`${product.productId || product.sku}-${index}`}
                              {...rowMotion(index, shouldReduceMotion)}
                              className="rounded-card border border-outline bg-surface p-3 shadow-card"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`inline-flex h-7 min-w-[2rem] shrink-0 items-center justify-center rounded-lg px-2 text-xs font-semibold tabular-nums ${
                                        index < 3
                                          ? "bg-primary-600 text-white"
                                          : "bg-surface-muted text-content-muted"
                                      }`}
                                    >
                                      #{index + 1}
                                    </span>
                                    <p className="font-semibold break-words text-content leading-tight">
                                      {product.productName}
                                    </p>
                                  </div>
                                  <p className="mt-1 font-mono text-[11px] break-all text-content-muted">
                                    SKU {product.sku}
                                  </p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p className="font-medium text-content tabular-nums">
                                    {product.unitsSold} units
                                  </p>
                                  <p className="mt-0.5 font-semibold text-content tabular-nums">
                                    {formatCurrency(product.revenue)}
                                  </p>
                                </div>
                              </div>
                            </motion.div>
                          ))}
                        </div>
                      </>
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
                      <>
                        {/* Desktop Table */}
                        <div className="hidden lg:block sm-table-wrap rounded-none border-0 shadow-none">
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

                        {/* Mobile & Tablet Cards */}
                        <div className="lg:hidden grid grid-cols-1 gap-3">
                          {report.categories.map((category, index) => (
                            <motion.div
                              key={`${category.categoryId || category.categoryName}-${index}`}
                              {...rowMotion(index, shouldReduceMotion)}
                              className="rounded-card border border-outline bg-surface p-3 shadow-card"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <p className="font-semibold break-words text-content">
                                    {category.categoryName}
                                  </p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p className="font-medium text-content tabular-nums">
                                    {category.productsSold} units
                                  </p>
                                  <p className="mt-0.5 font-semibold text-content tabular-nums">
                                    {formatCurrency(category.revenue)}
                                  </p>
                                </div>
                              </div>
                            </motion.div>
                          ))}
                        </div>
                      </>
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
      {createPortal(
        <AnimatePresence>
          {filterSheetOpen && (
            <SalesFilterSheet
              key="sales-filter-sheet"
              values={{ ...range, granularity }}
              showInterval={!reportsMode}
              onApply={applyFilters}
              onReset={resetFilters}
              onClose={closeFilterSheet}
            />
          )}
        </AnimatePresence>,
        document.body,
      )}
    </MotionConfig>
  );
};
