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
import { LoadingState } from "../../components/common/LoadingState";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { Pagination } from "../../components/common/Pagination";
import { DashboardStatCard } from "../../components/dashboard/DashboardStatCard";
import { formatCurrency } from "../../utils/formatCurrency";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const INPUT_CLASS =
  "h-11 w-full rounded-control border border-outline bg-surface px-3 text-sm text-content outline-none transition-colors hover:border-neutral-300 focus:border-primary-600 focus:ring-4 focus:ring-primary-600/10";

// Sticky table header cell: solid background, sits above scrolling rows.
// The inset shadow replaces the bottom border, which doesn't follow
// sticky cells under border-collapse.
const stickyTh =
  "sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_var(--color-slate-200)]";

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

  const exportFilename = (extension) =>
    `SmartMart-GST-Report-${range.dateFrom || "all"}-to-${range.dateTo || "all"}${
      gstRate === "" ? "" : `-rate-${gstRate}`
    }-page-${page}.${extension}`;

  const exportExcel = async () => {
    if (!report || exportingExcel) return;
    setExportError("");
    setExportingExcel(true);
    try {
      const { createGstReportWorkbook } =
        await import("../../utils/gstReportExcel.js");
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
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            {exportError}
          </p>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-medium text-slate-500">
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
                className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  datePreset === preset
                    ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                    : "bg-slate-50 text-slate-600 hover:bg-slate-100"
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label>
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                From date
              </span>
              <span className="relative block">
                <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
            <label>
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
                To date
              </span>
              <span className="relative block">
                <CalendarDays className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
            <label>
              <span className="mb-1.5 block text-xs font-medium text-slate-600">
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
          <p className="mt-4 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
            HSN reporting is unavailable because HSN codes are not stored in the
            current product or transaction schemas.
          </p>
        </section>

        {error ? (
          <ErrorState
            message={error}
            onRetry={() => setRefreshKey((current) => current + 1)}
          />
        ) : loading ? (
          <LoadingState label="Loading detailed GST report..." />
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
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <h2 className="text-base font-semibold text-slate-900">
                  Taxable and non-taxable sales
                </h2>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-xs text-slate-500">Taxable sales</dt>
                    <dd className="mt-1 font-semibold text-slate-900">
                      {formatCurrency(summary.taxableSalesAmount)}
                    </dd>
                    <p className="mt-1 text-xs text-slate-500">
                      {reportNumber(summary.taxableSalesCount)} transactions
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-xs text-slate-500">
                      Non-taxable sales
                    </dt>
                    <dd className="mt-1 font-semibold text-slate-900">
                      {formatCurrency(summary.nonTaxableSalesAmount)}
                    </dd>
                    <p className="mt-1 text-xs text-slate-500">
                      {reportNumber(summary.nonTaxableSalesCount)} transactions
                    </p>
                  </div>
                </dl>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <h2 className="text-base font-semibold text-slate-900">
                  Return adjustments
                </h2>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  {[
                    ["Returned amount", summary.totalReturnsAmount],
                    [
                      "Returned taxable amount",
                      summary.totalReturnsTaxableAmount,
                    ],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl bg-slate-50 p-3">
                      <dt className="text-xs text-slate-500">{label}</dt>
                      <dd className="mt-1 font-semibold text-slate-900">
                        {formatCurrency(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5">
                <h2 className="text-base font-semibold text-slate-900">
                  GST rate-wise summary
                </h2>
              </div>
              {rateSummary.length === 0 ? (
                <p className="px-5 py-8 text-sm text-slate-500">
                  No GST data is available for this range.
                </p>
              ) : (
                <div className="no-scrollbar max-h-[70vh] overflow-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className={`${stickyTh} px-4 py-3`}>GST rate</th>
                        <th className={`${stickyTh} px-4 py-3`}>Net taxable</th>
                        <th className={`${stickyTh} px-4 py-3`}>CGST</th>
                        <th className={`${stickyTh} px-4 py-3`}>SGST</th>
                        <th className={`${stickyTh} px-4 py-3`}>IGST</th>
                        <th className={`${stickyTh} px-4 py-3`}>Net GST</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rateSummary.map((row) => (
                        <tr key={row.gstRate}>
                          <td className="px-4 py-3 font-semibold text-slate-800">
                            {row.gstRate}%
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {formatCurrency(row.taxableAmount)}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {formatCurrency(row.cgstAmount)}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {formatCurrency(row.sgstAmount)}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {formatCurrency(row.igstAmount)}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800">
                            {formatCurrency(row.gstAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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
                    className="hidden max-h-[70vh] overflow-x-hidden overflow-y-auto lg:block"
                  >
                    <table className="sm-table w-full text-xs [&_td]:px-2.5 [&_th]:px-2.5">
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
                    className="divide-y divide-neutral-100 lg:hidden"
                  >
                    {transactions.map((transaction) => (
                      <article
                        key={transaction._id}
                        className="space-y-2 p-4 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono font-semibold text-content">
                              {transaction.reference}
                            </p>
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
                        <dl className="grid grid-cols-3 gap-2 rounded-control bg-surface-muted p-2.5">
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
