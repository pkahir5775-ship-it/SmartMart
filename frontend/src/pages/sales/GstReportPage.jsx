import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Download,
  FileSpreadsheet,
  IndianRupee,
  LoaderCircle,
  ReceiptText,
  Scale,
  X,
} from "lucide-react";
import { getGstReport, getGstReportPdf } from "../../api/sales.api";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import {
  DashboardSkeleton,
  LoadingState,
  TableSkeleton,
} from "../../components/common/LoadingState";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import {
  MobileFiltersButton,
  MobileFiltersModal
} from "../../components/common/MobileFiltersModal";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { Pagination } from "../../components/common/Pagination";
import { DashboardStatCard } from "../../components/dashboard/DashboardStatCard";
import { formatCurrency } from "../../utils/formatCurrency";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const INPUT_CLASS = "sm-input";

const stickyTh = "sm-table-sticky";

const localDateString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const rangeForPreset = (preset, now = new Date()) => {
  const end = new Date(now);
  const start = new Date(end);
  if (preset === "week") {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  } else if (preset === "month") {
    start.setDate(1);
  }
  return {
    dateFrom: localDateString(start),
    dateTo: localDateString(end),
  };
};

const initialRange = () => rangeForPreset("month");

const formatDate = (value) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "—";

const reportNumber = (value) => Number(value || 0);

const downloadReportBlob = (blob, filename) => {
  let url;
  let anchor;
  try {
    url = window.URL.createObjectURL(blob);
    anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor?.remove();
    if (url && typeof window.URL.revokeObjectURL === "function") {
      window.URL.revokeObjectURL(url);
    }
  }
};

export const GstReportPage = () => {
  const [range, setRange] = useState(initialRange);
  const [datePreset, setDatePreset] = useState("month");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [gstRate, setGstRate] = useState("");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportError, setExportError] = useState("");
  const [result, setResult] = useState({
    key: "",
    report: null,
    error: "",
  });

  const invalidDateRange = Boolean(
    range.dateFrom && range.dateTo && range.dateFrom > range.dateTo,
  );
  const query = useMemo(
    () => ({
      ...range,
      ...(gstRate !== "" ? { gstRate } : {}),
      page,
      limit: 20,
    }),
    [gstRate, page, range],
  );
  const requestKey = `${JSON.stringify(query)}:${refreshKey}`;
  const refreshReport = useCallback(
    () => setRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.SALES_CHANGED, DASHBOARD_EVENTS.SALES_RETURNS_CHANGED],
    refreshReport,
  );

  useEffect(() => {
    if (invalidDateRange) return undefined;
    let active = true;
    getGstReport(query)
      .then((response) => {
        if (!active) return;
        setResult({
          key: requestKey,
          report: response.data,
          error: "",
        });
      })
      .catch((error) => {
        if (!active) return;
        setResult({
          key: requestKey,
          report: null,
          error: error.message || "Unable to load the detailed GST report.",
        });
      });
    return () => {
      active = false;
    };
  }, [invalidDateRange, query, requestKey]);

  const loading = !invalidDateRange && result.key !== requestKey;
  const error = invalidDateRange
    ? "End date must be on or after start date."
    : result.key === requestKey
      ? result.error
      : "";
  const report = result.key === requestKey ? result.report : null;
  const summary = report?.summary || {};
  const rateSummary = report?.rateSummary || [];
  const transactions = report?.transactions || [];
  const pagination = report?.pagination || null;

  const clearFilters = () => {
    setRange(initialRange());
    setDatePreset("month");
    setGstRate("");
    setPage(1);
    setExportError("");
  };

  const defaultRange = initialRange();
  const activeFilterCount = (range.dateFrom !== defaultRange.dateFrom || range.dateTo !== defaultRange.dateTo || gstRate !== "") ? 1 : 0;

  const renderQuickRanges = () => (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <span className="mr-1 text-xs font-medium text-content-muted">
        Quick range
      </span>
      {[
        ["today", "Today"],
        ["week", "This Week"],
        ["month", "This Month"],
        ["custom", "Custom"],
      ].map(([preset, label]) => (
        <button
          key={preset}
          type="button"
          aria-pressed={datePreset === preset}
          className={`rounded-control px-3 py-1.5 text-xs font-medium transition-colors ${
            datePreset === preset
              ? "bg-primary-50 text-primary-700 ring-1 ring-primary-200"
              : "bg-surface-muted text-content-muted hover:bg-neutral-200/70 hover:text-content"
          }`}
          onClick={() => {
            setDatePreset(preset);
            if (preset !== "custom") setRange(rangeForPreset(preset));
            setPage(1);
            setExportError("");
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );

  const renderFilterFields = () => (
    <>
      <label className="block min-w-0">
        <span className="mb-1.5 block text-xs font-medium text-content-muted">
          From date
        </span>
        <span className="relative block min-w-0">
          <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            aria-label="From date"
            className={`${INPUT_CLASS} pl-10`}
            type="date"
            value={range.dateFrom}
            onChange={(event) => {
              setRange((current) => ({
                ...current,
                dateFrom: event.target.value,
              }));
              setDatePreset("custom");
              setPage(1);
              setExportError("");
            }}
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
            className={`${INPUT_CLASS} pl-10`}
            type="date"
            value={range.dateTo}
            onChange={(event) => {
              setRange((current) => ({
                ...current,
                dateTo: event.target.value,
              }));
              setDatePreset("custom");
              setPage(1);
              setExportError("");
            }}
          />
        </span>
      </label>
      <label className="block min-w-0">
        <span className="mb-1.5 block text-xs font-medium text-content-muted">
          GST rate
        </span>
        <select
          aria-label="GST rate"
          className={INPUT_CLASS}
          value={gstRate}
          onChange={(event) => {
            setGstRate(event.target.value);
            setPage(1);
            setExportError("");
          }}
        >
          <option value="">All GST rates</option>
          {[0, 5, 12, 18, 28].map((rate) => (
            <option key={rate} value={rate}>
              {rate}%
            </option>
          ))}
        </select>
      </label>
    </>
  );

  const exportFilename = (extension) =>
    `SmartMart-GST-Report-${range.dateFrom || "all"}-to-${range.dateTo || "all"}${
      gstRate === "" ? "" : `-rate-${gstRate}`
    }-page-${page}.${extension}`;

  const exportExcel = async () => {
    if (!report || exportingExcel) return;
    setExportError("");
    setExportingExcel(true);
    try {
      const { createGstReportWorkbook } = await import(
        "../../utils/gstReportExcel.js"
      );
      const buffer = await createGstReportWorkbook(report, {
        ...range,
        gstRate,
      });
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      downloadReportBlob(blob, exportFilename("xlsx"));
    } catch (error) {
      setExportError(
        error.message || "Unable to export the GST report to Excel.",
      );
    } finally {
      setExportingExcel(false);
    }
  };

  const exportPdf = async () => {
    if (!report || exportingPdf) return;
    setExportError("");
    setExportingPdf(true);
    try {
      const blob = await getGstReportPdf(query);
      if (!blob || blob.type !== "application/pdf") {
        throw new Error("The server returned an invalid GST report PDF.");
      }
      downloadReportBlob(blob, exportFilename("pdf"));
    } catch (error) {
      setExportError(error.message || "Unable to download the GST report PDF.");
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
        <PageBanner
          title="Detailed GST Report"
          subtitle="Historical tax snapshots from completed sales and returns."
          actions={
            <>
              <Badge tone="info">
                <Scale className="h-3.5 w-3.5" />
                Admin / Store Manager
              </Badge>
              <Button
                variant="outline"
                size="sm"
                title="Export the displayed transaction page with the filtered report totals."
                disabled={!report || loading || exportingExcel || exportingPdf}
                onClick={exportExcel}
              >
                {exportingExcel ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4" />
                )}
                {exportingExcel ? "Preparing Excel..." : "Excel (.xlsx)"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                title="Download the displayed transaction page with the filtered report totals."
                disabled={!report || loading || exportingPdf || exportingExcel}
                onClick={exportPdf}
              >
                {exportingPdf ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {exportingPdf ? "Preparing PDF..." : "Download PDF"}
              </Button>
            </>
          }
        />

        {exportError && (
          <NoticeBanner
            tone="error"
            message={exportError}
            onDismiss={() => setExportError("")}
          />
        )}

        <MobileFiltersButton onClick={() => setFiltersOpen(true)} activeCount={activeFilterCount} />

        <section className="sm-filter-bar hidden lg:block">
          <div className="pt-4">
            {renderQuickRanges()}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {renderFilterFields()}
            <div className="flex items-end">
              <Button
                variant="outline"
                className="w-full"
                onClick={clearFilters}
              >
                <X className="h-4 w-4" />
                Clear filters
              </Button>
            </div>
          </div>
          <p className="mt-4 rounded-control bg-surface-muted/70 px-3.5 py-2.5 text-xs text-content-muted">
            HSN reporting is unavailable because HSN codes are not stored in the
            current product or transaction schemas.
          </p>
        </section>

        <MobileFiltersModal
          isOpen={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          onReset={clearFilters}
          resetLabel="Clear filters"
        >
          <div className="pt-4">
            {renderQuickRanges()}
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-3">
            {renderFilterFields()}
          </div>
          <p className="rounded-control bg-surface-muted/70 px-3.5 py-2.5 text-xs text-content-muted">
            HSN reporting is unavailable because HSN codes are not stored in the
            current product or transaction schemas.
          </p>
        </MobileFiltersModal>

        {error ? (
          <ErrorState
            message={error}
            onRetry={() => setRefreshKey((current) => current + 1)}
          />
        ) : loading ? (
          <div className="space-y-5">
            <DashboardSkeleton cards={3} />
            <div className="hidden lg:block">
              <TableSkeleton rows={6} columns={6} />
            </div>
            <div className="lg:hidden">
              <LoadingState label="Loading GST report..." />
            </div>
          </div>
        ) : !report ? (
          <ErrorState
            message="GST report data was not returned."
            onRetry={() => setRefreshKey((current) => current + 1)}
          />
        ) : (
          <>
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
              <DashboardStatCard
                title="Total Sales"
                value={formatCurrency(summary.totalSalesAmount)}
                subtitle="completed sales before returns"
                icon={ReceiptText}
                accent="indigo"
              />
              <DashboardStatCard
                title="Total Taxable Amount"
                value={formatCurrency(summary.totalTaxableAmount)}
                subtitle="completed sales before returns"
                icon={Scale}
                accent="violet"
              />
              <DashboardStatCard
                title="Total GST Collected"
                value={formatCurrency(summary.totalGst)}
                subtitle="net of recorded return tax"
                icon={IndianRupee}
                accent="emerald"
              />
            </section>

            <section className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5">
                <h2 className="text-base font-semibold text-content">
                  Taxable and non-taxable sales
                </h2>
                <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div className="rounded-control bg-surface-muted p-3">
                    <dt className="text-xs text-content-muted">Taxable sales</dt>
                    <dd className="mt-1 font-semibold text-content tabular-nums">
                      {formatCurrency(summary.taxableSalesAmount)}
                    </dd>
                    <p className="mt-1 text-xs text-content-muted">
                      {reportNumber(summary.taxableSalesCount)} transactions
                    </p>
                  </div>
                  <div className="rounded-control bg-surface-muted p-3">
                    <dt className="text-xs text-content-muted">
                      Non-taxable sales
                    </dt>
                    <dd className="mt-1 font-semibold text-content tabular-nums">
                      {formatCurrency(summary.nonTaxableSalesAmount)}
                    </dd>
                    <p className="mt-1 text-xs text-content-muted">
                      {reportNumber(summary.nonTaxableSalesCount)} transactions
                    </p>
                  </div>
                </dl>
              </div>
              <div className="rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5">
                <h2 className="text-base font-semibold text-content">
                  Return adjustments
                </h2>
                <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  {[
                    ["Returned amount", summary.totalReturnsAmount],
                    [
                      "Returned taxable amount",
                      summary.totalReturnsTaxableAmount,
                    ],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-control bg-surface-muted p-3">
                      <dt className="text-xs text-content-muted">{label}</dt>
                      <dd className="mt-1 font-semibold text-content tabular-nums">
                        {formatCurrency(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>

            <section className="overflow-hidden rounded-card border border-outline bg-surface shadow-card">
              <div className="border-b border-outline px-4 py-3.5 sm:px-5">
                <h2 className="text-base font-semibold text-content">
                  GST rate-wise summary
                </h2>
              </div>
              {rateSummary.length === 0 ? (
                <p className="px-5 py-8 text-sm text-content-muted">
                  No GST data is available for this range.
                </p>
              ) : (
                <>
                  <div className="no-scrollbar hidden max-h-[70vh] overflow-auto lg:block">
                    <table className="sm-table min-w-[640px]">
                      <thead>
                        <tr>
                          <th className={stickyTh}>GST rate</th>
                          <th className={`${stickyTh} text-right`}>Net taxable</th>
                          <th className={`${stickyTh} text-right`}>CGST</th>
                          <th className={`${stickyTh} text-right`}>SGST</th>
                          <th className={`${stickyTh} text-right`}>IGST</th>
                          <th className={`${stickyTh} text-right`}>Net GST</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rateSummary.map((row) => (
                          <tr key={row.gstRate}>
                            <td className="font-semibold text-content tabular-nums">
                              {row.gstRate}%
                            </td>
                            <td className="text-right text-content-muted tabular-nums">
                              {formatCurrency(row.taxableAmount)}
                            </td>
                            <td className="text-right text-content-muted tabular-nums">
                              {formatCurrency(row.cgstAmount)}
                            </td>
                            <td className="text-right text-content-muted tabular-nums">
                              {formatCurrency(row.sgstAmount)}
                            </td>
                            <td className="text-right text-content-muted tabular-nums">
                              {formatCurrency(row.igstAmount)}
                            </td>
                            <td className="text-right font-semibold text-content tabular-nums">
                              {formatCurrency(row.gstAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="space-y-2.5 p-3 lg:hidden">
                    {rateSummary.map((row) => (
                      <article key={row.gstRate} className="sm-mobile-card space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone="info">GST {row.gstRate}%</Badge>
                          <span className="text-sm font-bold text-content tabular-nums">
                            {formatCurrency(row.gstAmount)}
                          </span>
                        </div>
                        <dl className="grid grid-cols-2 gap-2 rounded-control bg-surface-muted p-2.5">
                          <div>
                            <dt className="text-content-muted">Net taxable</dt>
                            <dd className="mt-0.5 font-medium tabular-nums">{formatCurrency(row.taxableAmount)}</dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">CGST</dt>
                            <dd className="mt-0.5 font-medium tabular-nums">{formatCurrency(row.cgstAmount)}</dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">SGST</dt>
                            <dd className="mt-0.5 font-medium tabular-nums">{formatCurrency(row.sgstAmount)}</dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">IGST</dt>
                            <dd className="mt-0.5 font-medium tabular-nums">{formatCurrency(row.igstAmount)}</dd>
                          </div>
                        </dl>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </section>

            <section
              className="overflow-hidden rounded-card border border-outline bg-surface shadow-card"
              data-pagination-content="gst-transactions"
            >
              <div className="border-b border-neutral-100 px-4 py-3.5 sm:px-5">
                <h2 className="text-base font-semibold text-content">
                  Detailed transactions
                </h2>
              </div>
              {transactions.length === 0 ? (
                <EmptyState
                  title="No GST transactions found"
                  description="Try changing the date range or GST rate."
                />
              ) : (
                <>
                  {/* Desktop table (scroll container for the sticky header) */}
                  <div
                    className="sm-table-wrap hidden max-h-[70vh] overflow-auto rounded-none border-0 shadow-none xl:block"
                  >
                    <table className="sm-table min-w-[960px] w-full text-xs [&_td]:px-2.5 [&_th]:px-2.5">
                      <thead>
                        <tr>
                          <th className={stickyTh}>Type</th>
                          <th className={stickyTh}>Reference</th>
                          <th className={stickyTh}>Date</th>
                          <th className={stickyTh}>Customer</th>
                          <th className={stickyTh}>Taxable</th>
                          <th className={stickyTh}>GST rate</th>
                          <th className={stickyTh}>CGST</th>
                          <th className={stickyTh}>SGST</th>
                          <th className={stickyTh}>IGST</th>
                          <th className={stickyTh}>GST</th>
                          <th className={stickyTh}>Final amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {transactions.map((transaction) => (
                          <tr key={transaction._id}>
                            <td>
                              <Badge
                                tone={
                                  transaction.transactionType === "sale"
                                    ? "success"
                                    : "warning"
                                }
                              >
                                {transaction.transactionType === "sale"
                                  ? "Sale"
                                  : "Return"}
                              </Badge>
                            </td>
                            <td className="font-mono text-xs font-medium text-neutral-700">
                              {transaction.reference}
                              {transaction.transactionType === "return" &&
                                transaction.saleReference && (
                                  <span className="mt-1 block font-sans text-[10px] text-content-muted">
                                    Sale {transaction.saleReference}
                                  </span>
                                )}
                            </td>
                            <td className="text-neutral-600">
                              {formatDate(transaction.transactionDate)}
                            </td>
                            <td className="text-neutral-600">
                              {transaction.customerName || "—"}
                            </td>
                            <td className="text-neutral-600 tabular-nums">
                              {formatCurrency(transaction.taxableAmount)}
                            </td>
                            <td className="text-neutral-600">
                              {[
                                ...new Set(
                                  (transaction.taxBreakdown || [])
                                    .map((entry) => entry.taxRate)
                                    .filter((rate) => rate != null),
                                ),
                              ]
                                .map((rate) => `${rate}%`)
                                .join(", ") || "—"}
                            </td>
                            <td className="text-neutral-600 tabular-nums">
                              {formatCurrency(transaction.cgstAmount)}
                            </td>
                            <td className="text-neutral-600 tabular-nums">
                              {formatCurrency(transaction.sgstAmount)}
                            </td>
                            <td className="text-neutral-600 tabular-nums">
                              {formatCurrency(transaction.igstAmount)}
                            </td>
                            <td className="font-medium text-content tabular-nums">
                              {formatCurrency(transaction.taxTotal)}
                            </td>
                            <td className="font-semibold text-content tabular-nums">
                              {formatCurrency(transaction.finalAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div
                    className="grid grid-cols-1 gap-2.5 p-3 md:grid-cols-2 xl:hidden"
                  >
                    {transactions.map((transaction) => (
                      <article
                        key={transaction._id}
                        className="sm-mobile-card space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono font-semibold text-content break-all">
                              {transaction.reference}
                            </p>
                            {transaction.transactionType === "return" &&
                              transaction.saleReference && (
                                <p className="text-[11px] text-content-muted">
                                  Sale {transaction.saleReference}
                                </p>
                              )}
                            <p className="mt-0.5 text-content-muted">
                              {formatDate(transaction.transactionDate)} ·{" "}
                              {transaction.customerName || "—"}
                            </p>
                          </div>
                          <Badge
                            tone={
                              transaction.transactionType === "sale"
                                ? "success"
                                : "warning"
                            }
                          >
                            {transaction.transactionType === "sale"
                              ? "Sale"
                              : "Return"}
                          </Badge>
                        </div>
                        <dl className="grid grid-cols-2 gap-2 rounded-control bg-surface-muted p-2.5 min-[380px]:grid-cols-3">
                          <div>
                            <dt className="text-content-muted">Taxable</dt>
                            <dd className="mt-0.5 font-medium tabular-nums">
                              {formatCurrency(transaction.taxableAmount)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">GST</dt>
                            <dd className="mt-0.5 font-medium tabular-nums">
                              {formatCurrency(transaction.taxTotal)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">Final</dt>
                            <dd className="mt-0.5 font-semibold text-content tabular-nums">
                              {formatCurrency(transaction.finalAmount)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">Rate</dt>
                            <dd className="mt-0.5 tabular-nums">
                              {[
                                ...new Set(
                                  (transaction.taxBreakdown || [])
                                    .map((entry) => entry.taxRate)
                                    .filter((rate) => rate != null),
                                ),
                              ]
                                .map((rate) => `${rate}%`)
                                .join(", ") || "—"}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">CGST / SGST</dt>
                            <dd className="mt-0.5 tabular-nums">
                              {formatCurrency(transaction.cgstAmount)} / {formatCurrency(transaction.sgstAmount)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-content-muted">IGST</dt>
                            <dd className="mt-0.5 tabular-nums">
                              {formatCurrency(transaction.igstAmount)}
                            </dd>
                          </div>
                        </dl>
                      </article>
                    ))}
                  </div>
                  <div className="px-4 pb-4">
                    <Pagination
                      page={pagination?.page || page}
                      totalPages={pagination?.totalPages || 1}
                      total={pagination?.total || 0}
                      onPageChange={setPage}
                      scopeId="gst-transactions"
                      scrollBehavior="smooth"
                    />
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </div>
    </PageTransition>
  );
};
