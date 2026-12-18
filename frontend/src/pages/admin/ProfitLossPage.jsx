import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesCombined,
  Download,
  FileSpreadsheet,
  IndianRupee,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet
} from "lucide-react";
import { useDashboardSync } from "../../providers/RealtimeContext";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import {
  createExpense,
  deleteExpense,
  getExpenses,
  getProfitLossPdf,
  getProfitLossReport,
  updateExpense
} from "../../api/profitLoss.api";
import { Button } from "../../components/common/Button";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import {
  DashboardSkeleton,
  TableSkeleton
} from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import { PageHeader } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { Pagination } from "../../components/common/Pagination";
import { formatCurrency } from "../../utils/formatCurrency";
import {
  getIndiaFiscalYearStart,
  getIndiaTodayDate
} from "../../utils/indiaBusinessDate";
import { createProfitLossWorkbook } from "../../utils/profitLossExcel";
import "./ProfitLossPage.css";

const EXPENSE_CATEGORIES = [
  "Shop Rent",
  "Employee Salaries",
  "Electricity",
  "Internet & Telephone",
  "Maintenance & Repairs",
  "Transportation",
  "Packaging",
  "Marketing",
  "Other Expenses"
];

const PAYMENT_METHODS = [
  ["cash", "Cash"],
  ["upi", "UPI"],
  ["card", "Card"],
  ["bank_transfer", "Bank transfer"],
  ["cheque", "Cheque"],
  ["other", "Other"]
];

const inputClass = "sm-input";

const todayDate = () => getIndiaTodayDate();

const currentFiscalYearStart = (date = new Date()) =>
  getIndiaFiscalYearStart(date);

const fiscalYearRange = (startYear, today = todayDate()) => {
  const dateFrom = `${startYear}-04-01`;
  const fullYearEnd = `${startYear + 1}-03-31`;
  return {
    dateFrom,
    dateTo: startYear === currentFiscalYearStart() && today < fullYearEnd
      ? today
      : fullYearEnd
  };
};

const initialRange = () => fiscalYearRange(currentFiscalYearStart());

const currencyText = (value) =>
  value == null ? "Unavailable" : formatCurrency(Number(value));

const errorText = (error, fallback) =>
  error?.response?.data?.message || error?.message || fallback;

const formatExpenseDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "UTC"
  }).format(date);
};

const formatMonth = (value) =>
  new Intl.DateTimeFormat("en-IN", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC"
  }).format(new Date(`${value}T00:00:00.000Z`));

const compactCurrency = (value) => {
  if (value == null) return "Unavailable";
  const amount = Number(value) || 0;
  if (Math.abs(amount) >= 1_000_000) {
    return `₹${(amount / 1_000_000).toFixed(1)}m`;
  }
  if (Math.abs(amount) >= 1_000) {
    return `₹${(amount / 1_000).toFixed(1)}k`;
  }
  return `₹${Math.round(amount)}`;
};

const downloadBlob = (blob, filename) => {
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
};

const SummaryCard = ({ icon: Icon, title, description, value, tone = "indigo" }) => {
  const reducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(currencyText(value));
  const isProfit = title === "Gross Profit" || title === "Net Profit / Loss";
  const isLoss = isProfit && typeof value === "number" && value < 0;
  const tones = {
    indigo: "bg-primary-50 text-primary-700 ring-primary-200/80",
    violet: "bg-violet-50 text-violet-700 ring-violet-200/80",
    emerald: "bg-success-50 text-success-700 ring-success-200/80",
    rose: "bg-danger-50 text-danger-700 ring-danger-200/80",
    amber: "bg-warning-50 text-warning-700 ring-warning-200/80",
    blue: "bg-sky-50 text-sky-700 ring-sky-200/80"
  };

  useEffect(() => {
    if (value == null || reducedMotion) return undefined;
    const controls = animate(0, Number(value), {
      duration: 0.65,
      ease: "easeOut",
      onUpdate: (current) => setDisplayValue(formatCurrency(current))
    });
    return () => controls.stop();
  }, [reducedMotion, value]);
  const shownValue =
    value == null
      ? "Unavailable"
      : reducedMotion
        ? formatCurrency(Number(value))
        : displayValue;

  return (
    <motion.article
      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={reducedMotion ? undefined : { y: -2 }}
      transition={{ duration: reducedMotion ? 0 : 0.22 }}
      className="flex min-h-36 min-w-0 flex-col justify-between rounded-card border border-outline bg-surface p-4 shadow-card transition-shadow hover:shadow-[var(--shadow-card-hover)] sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-content-muted">{title}</p>
          <p
            className={`mt-2 break-words text-xl font-bold tracking-tight tabular-nums sm:text-2xl ${
              isLoss ? "text-danger-700" : isProfit ? "text-success-700" : "text-content"
            }`}
            aria-label={`${title}: ${shownValue}`}
          >
            {shownValue}
          </p>
        </div>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${tones[tone]}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-[11px] leading-relaxed text-content-muted">
        {isProfit && value != null ? (
          isLoss ? (
            <ArrowDownRight className="h-3.5 w-3.5 shrink-0 text-danger-600" aria-hidden="true" />
          ) : (
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-success-600" aria-hidden="true" />
          )
        ) : null}
        <span>{description}</span>
      </div>
    </motion.article>
  );
};

const ChartPanel = ({ title, subtitle, children }) => (
  <section className="min-w-0 overflow-hidden rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5">
    <div className="mb-4">
      <h2 className="text-sm font-semibold text-content sm:text-base">{title}</h2>
      <p className="mt-1 text-xs text-content-muted">{subtitle}</p>
    </div>
    {children}
  </section>
);

const ChartEmpty = ({ description }) => (
  <div className="flex h-64 items-center justify-center rounded-xl bg-surface-muted px-4 text-center text-sm text-content-muted">
    {description}
  </div>
);

const ExpenseDialog = ({
  isOpen,
  expense,
  onClose,
  onSubmit,
  saving,
  error
}) => {
  const [form, setForm] = useState(() => ({
    title: expense?.title || "",
    category: expense?.category || EXPENSE_CATEGORIES[0],
    amount: expense ? String(expense.amount ?? "") : "",
    expenseDate: expense
      ? String(expense.expenseDate || "").slice(0, 10)
      : todayDate(),
    paymentMethod: expense?.paymentMethod || "cash",
    paidTo: expense?.paidTo || "",
    referenceNumber: expense?.referenceNumber || "",
    description: expense?.description || ""
  }));

  const updateField = (field, value) =>
    setForm((current) => ({ ...current, [field]: value }));

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? () => {} : onClose}
      title={expense ? "Edit expense" : "Add operating expense"}
      maxWidth="max-w-2xl"
      centered
    >
      <form
        className="max-h-[70dvh] space-y-4 overflow-y-auto pr-1"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(form);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs font-medium text-content sm:col-span-2">
            Expense title
            <input
              className={inputClass}
              value={form.title}
              onChange={(event) => updateField("title", event.target.value)}
              maxLength={120}
              required
              autoFocus
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-content">
            Category
            <select
              className={inputClass}
              value={form.category}
              onChange={(event) => updateField("category", event.target.value)}
              required
            >
              {EXPENSE_CATEGORIES.map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 text-xs font-medium text-content">
            Amount (INR)
            <input
              className={inputClass}
              type="number"
              min="0.01"
              step="0.01"
              value={form.amount}
              onChange={(event) => updateField("amount", event.target.value)}
              required
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-content">
            Expense date
            <input
              className={inputClass}
              type="date"
              value={form.expenseDate}
              onChange={(event) => updateField("expenseDate", event.target.value)}
              required
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-content">
            Payment method
            <select
              className={inputClass}
              value={form.paymentMethod}
              onChange={(event) => updateField("paymentMethod", event.target.value)}
            >
              {PAYMENT_METHODS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 text-xs font-medium text-content">
            Paid to / vendor
            <input
              className={inputClass}
              value={form.paidTo}
              onChange={(event) => updateField("paidTo", event.target.value)}
              maxLength={120}
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-content">
            Reference number
            <input
              className={inputClass}
              value={form.referenceNumber}
              onChange={(event) => updateField("referenceNumber", event.target.value)}
              maxLength={80}
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-content sm:col-span-2">
            Description / notes
            <textarea
              className={`${inputClass} min-h-20 resize-y py-2`}
              value={form.description}
              onChange={(event) => updateField("description", event.target.value)}
              maxLength={500}
            />
          </label>
        </div>
        {error && <p role="alert" className="text-xs font-medium text-danger-700">{error}</p>}
        <div className="flex flex-col-reverse gap-2 border-t border-outline pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" type="button" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
            {expense ? "Save changes" : "Add expense"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

const ExpenseRow = ({ expense, onEdit, onDelete, reducedMotion }) => (
  <motion.tr
    initial={reducedMotion ? false : { opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={reducedMotion ? undefined : { opacity: 0 }}
    transition={{ duration: reducedMotion ? 0 : 0.16 }}
  >
    <td>
      <p className="font-medium text-content">{expense.title}</p>
      {expense.description && (
        <p className="mt-0.5 max-w-xs truncate text-xs text-content-muted">
          {expense.description}
        </p>
      )}
    </td>
    <td className="text-content-muted">{expense.category}</td>
    <td className="whitespace-nowrap text-content-muted">
      {formatExpenseDate(expense.expenseDate)}
    </td>
    <td className="text-right font-semibold whitespace-nowrap tabular-nums text-content">
      {formatCurrency(expense.amount)}
    </td>
    <td className="text-content-muted">{expense.paidTo || "—"}</td>
    <td>
      <div className="flex justify-end gap-1.5">
        <button
          type="button"
          className="sm-icon-btn"
          aria-label={`Edit ${expense.title}`}
          onClick={() => onEdit(expense)}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="sm-icon-btn text-danger-700 hover:border-danger-200 hover:bg-danger-50"
          aria-label={`Delete ${expense.title}`}
          onClick={() => onDelete(expense)}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </td>
  </motion.tr>
);

export const ProfitLossPage = () => {
  const reducedMotion = useReducedMotion();
  const initialFiscalYear = String(currentFiscalYearStart());
  const [range, setRange] = useState(initialRange);
  const [financialYear, setFinancialYear] = useState(initialFiscalYear);
  const [refreshKey, setRefreshKey] = useState(0);
  const [expenseRefreshKey, setExpenseRefreshKey] = useState(0);
  const [reportResult, setReportResult] = useState({
    key: "",
    report: null,
    error: ""
  });
  const [expenseResult, setExpenseResult] = useState({
    key: "",
    expenses: [],
    pagination: { page: 1, totalPages: 1, total: 0 },
    error: ""
  });
  const [expenseSearch, setExpenseSearch] = useState("");
  const deferredSearch = useDeferredValue(expenseSearch);
  const [expenseCategory, setExpenseCategory] = useState("all");
  const [expensePage, setExpensePage] = useState(1);
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [expenseFormError, setExpenseFormError] = useState("");
  const [savingExpense, setSavingExpense] = useState(false);
  const [deletingExpense, setDeletingExpense] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState("");
  const [exportError, setExportError] = useState("");

  const invalidDateRange = Boolean(
    range.dateFrom && range.dateTo && range.dateFrom > range.dateTo
  );
  const reportKey = `${JSON.stringify(range)}:${refreshKey}`;
  const expenseQuery = useMemo(
    () => ({
      ...range,
      search: deferredSearch,
      category: expenseCategory,
      page: expensePage,
      limit: 10,
      refreshKey: expenseRefreshKey
    }),
    [deferredSearch, expenseCategory, expensePage, expenseRefreshKey, range]
  );
  const expenseKey = JSON.stringify(expenseQuery);

  const refreshReport = useCallback(
    () => setRefreshKey((current) => current + 1),
    []
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.SALES_CHANGED, DASHBOARD_EVENTS.SALES_RETURNS_CHANGED],
    refreshReport
  );

  useEffect(() => {
    if (invalidDateRange) return undefined;
    let active = true;
    getProfitLossReport(range)
      .then((response) => {
        if (!active) return;
        setReportResult({
          key: reportKey,
          report: response.data,
          error: ""
        });
      })
      .catch((error) => {
        if (!active) return;
        setReportResult({
          key: reportKey,
          report: null,
          error: errorText(error, "Unable to load the P&L report.")
        });
      });
    return () => {
      active = false;
    };
  }, [invalidDateRange, range, reportKey]);

  useEffect(() => {
    if (invalidDateRange) return undefined;
    let active = true;
    const params = {
      dateFrom: expenseQuery.dateFrom,
      dateTo: expenseQuery.dateTo,
      search: expenseQuery.search,
      category: expenseQuery.category,
      page: expenseQuery.page,
      limit: expenseQuery.limit
    };
    getExpenses(params)
      .then((response) => {
        if (!active) return;
        setExpenseResult({
          key: expenseKey,
          expenses: response.data.expenses || [],
          pagination: response.data.pagination || {
            page: expensePage,
            totalPages: 1,
            total: 0
          },
          error: ""
        });
      })
      .catch((error) => {
        if (!active) return;
        setExpenseResult({
          key: expenseKey,
          expenses: [],
          pagination: { page: expensePage, totalPages: 1, total: 0 },
          error: errorText(error, "Unable to load operating expenses.")
        });
      });
    return () => {
      active = false;
    };
  }, [expenseKey, expensePage, expenseQuery, invalidDateRange]);

  const report = reportResult.key === reportKey ? reportResult.report : null;
  const reportLoading = !invalidDateRange && reportResult.key !== reportKey;
  const reportError = invalidDateRange
    ? "End date must be on or after start date."
    : reportResult.key === reportKey
      ? reportResult.error
      : "";
  const expensesCurrent = expenseResult.key === expenseKey;
  const expenses = expensesCurrent ? expenseResult.expenses : [];
  const expensesLoading = !invalidDateRange && !expensesCurrent;
  const expensesError = expensesCurrent ? expenseResult.error : "";
  const summary = report?.summary || {};

  const updateRange = (field, value) => {
    setFinancialYear("custom");
    setRange((current) => ({ ...current, [field]: value }));
  };

  const selectFiscalYear = (value) => {
    setFinancialYear(value);
    if (value !== "custom") {
      setRange(fiscalYearRange(Number(value)));
    }
  };

  const openNewExpense = () => {
    setEditingExpense(null);
    setExpenseFormError("");
    setExpenseDialogOpen(true);
  };

  const openEditExpense = (expense) => {
    setEditingExpense(expense);
    setExpenseFormError("");
    setExpenseDialogOpen(true);
  };

  const saveExpense = async (form) => {
    const amount = Number(form.amount);
    if (
      !form.title.trim() ||
      !form.category ||
      !form.expenseDate ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      setExpenseFormError("Enter a title, category, valid amount, and date.");
      return;
    }
    setSavingExpense(true);
    setExpenseFormError("");
    const payload = { ...form, title: form.title.trim(), amount };
    try {
      if (editingExpense) {
        await updateExpense(editingExpense._id, payload);
      } else {
        await createExpense(payload);
      }
      setExpenseDialogOpen(false);
      setEditingExpense(null);
      setExpenseRefreshKey((current) => current + 1);
      refreshReport();
    } catch (error) {
      setExpenseFormError(errorText(error, "Unable to save this expense."));
    } finally {
      setSavingExpense(false);
    }
  };

  const confirmDeleteExpense = async () => {
    if (!deletingExpense) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteExpense(deletingExpense._id);
      setDeletingExpense(null);
      setExpenseRefreshKey((current) => current + 1);
      refreshReport();
    } catch (error) {
      setDeleteError(errorText(error, "Unable to delete this expense."));
    } finally {
      setDeleting(false);
    }
  };

  const exportExcel = async () => {
    if (!report) return;
    setExporting("excel");
    setExportError("");
    try {
      const workbook = createProfitLossWorkbook(report);
      const buffer = await workbook.xlsx.writeBuffer();
      downloadBlob(
        new Blob([buffer], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        }),
        `SmartMart-Profit-Loss-${range.dateFrom}-to-${range.dateTo}.xlsx`
      );
    } catch (error) {
      setExportError(errorText(error, "Unable to create the Excel export."));
    } finally {
      setExporting("");
    }
  };

  const exportPdf = async () => {
    setExporting("pdf");
    setExportError("");
    try {
      const blob = await getProfitLossPdf(range);
      downloadBlob(
        blob,
        `SmartMart-Profit-Loss-${range.dateFrom}-to-${range.dateTo}.pdf`
      );
    } catch (error) {
      setExportError(errorText(error, "Unable to download the PDF export."));
    } finally {
      setExporting("");
    }
  };

  const fiscalYearOptions = Array.from(
    { length: 6 },
    (_value, index) => currentFiscalYearStart() - index
  );
  const hasActivity = Boolean(
    report &&
      (summary.totalRevenue ||
        summary.salesReturns ||
        summary.totalDiscounts ||
        summary.operatingExpenses)
  );
  const chartColors = ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#8b5cf6", "#f43f5e"];
  const chartTooltip = (value, name) => [
    value == null ? "Unavailable" : formatCurrency(Number(value)),
    name
  ];
  const chartTooltipStyle = {
    borderRadius: 12,
    borderColor: "#e2e8f0",
    fontSize: 12,
    boxShadow: "0 8px 24px -8px rgb(15 23 42 / 0.12)"
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-[1480px] space-y-5 sm:space-y-6">
        <PageHeader
          title="Profit & Loss Report"
          subtitle="A transparent view of revenue, recorded costs, and operating expenses."
          actions={
            <>
              <Button
                variant="outline"
                onClick={exportPdf}
                disabled={!report || reportLoading || Boolean(exporting)}
              >
                {exporting === "pdf" ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <Download />
                )}
                Export PDF
              </Button>
              <Button
                variant="outline"
                onClick={exportExcel}
                disabled={!report || reportLoading || Boolean(exporting)}
              >
                {exporting === "excel" ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <FileSpreadsheet />
                )}
                Export Excel
              </Button>
            </>
          }
        />

        <section className="sm-filter-bar">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(180px,0.8fr)_minmax(160px,1fr)_minmax(160px,1fr)_auto] lg:items-end">
            <label className="space-y-1.5 text-xs font-medium text-content">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-content-muted" />
                Financial year
              </span>
              <select
                className={inputClass}
                value={financialYear}
                onChange={(event) => selectFiscalYear(event.target.value)}
                aria-label="Financial year"
              >
                {fiscalYearOptions.map((startYear) => (
                  <option key={startYear} value={String(startYear)}>
                    FY {startYear}–{String(startYear + 1).slice(-2)}
                  </option>
                ))}
                <option value="custom">Custom date range</option>
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-content">
              Start date
              <input
                className={inputClass}
                type="date"
                value={range.dateFrom}
                onChange={(event) => updateRange("dateFrom", event.target.value)}
                aria-label="Report start date"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-content">
              End date
              <input
                className={inputClass}
                type="date"
                value={range.dateTo}
                onChange={(event) => updateRange("dateTo", event.target.value)}
                aria-label="Report end date"
              />
            </label>
            <Button
              variant="outline"
              onClick={refreshReport}
              disabled={reportLoading || Boolean(exporting)}
              className="w-full lg:w-auto"
            >
              <RefreshCw className={reportLoading ? "animate-spin" : ""} />
              Refresh report
            </Button>
          </div>
          {invalidDateRange && (
            <p role="alert" className="mt-3 text-xs font-medium text-danger-700">
              End date must be on or after start date.
            </p>
          )}
        </section>

        {exportError && (
          <NoticeBanner
            tone="error"
            message={exportError}
            onDismiss={() => setExportError("")}
          />
        )}
        {reportError ? (
          <ErrorState
            message={reportError}
            onRetry={refreshReport}
          />
        ) : reportLoading ? (
          <div aria-label="Loading profit and loss summary">
            <DashboardSkeleton cards={8} />
          </div>
        ) : report ? (
          <>
            {!summary.costCoverage?.complete && (
              <section
                role="status"
                className="flex flex-col gap-2 rounded-card border border-warning-200 bg-warning-50 p-4 text-sm text-warning-900 sm:flex-row sm:items-start"
              >
                <TrendingDown className="mt-0.5 h-5 w-5 shrink-0 text-warning-700" />
                <div>
                  <p className="font-semibold">Historical cost data is incomplete</p>
                  <p className="mt-1 text-xs leading-relaxed text-warning-800">
                    {summary.costCoverage?.unknownLines || 0} sale or return line(s)
                    {" "}do not have a reliable recorded batch cost. COGS, gross
                    profit, and net profit are therefore shown as unavailable rather
                    than estimated from current product costs.
                  </p>
                </div>
              </section>
            )}

            <section
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 2xl:grid-cols-4"
              aria-label="Profit and loss summary"
            >
              <SummaryCard
                icon={IndianRupee}
                title="Total Revenue"
                description="Sales before discounts, returns, and GST"
                value={summary.totalRevenue}
                tone="indigo"
              />
              <SummaryCard
                icon={TrendingDown}
                title="Sales Returns"
                description="Accepted returns, excluding GST"
                value={summary.salesReturns}
                tone="rose"
              />
              <SummaryCard
                icon={Wallet}
                title="Total Discounts"
                description="Recorded sale and coupon discounts"
                value={summary.totalDiscounts}
                tone="amber"
              />
              <SummaryCard
                icon={ChartNoAxesCombined}
                title="Net Revenue"
                description="Revenue less returns and discounts"
                value={summary.netRevenue}
                tone="violet"
              />
              <SummaryCard
                icon={IndianRupee}
                title="Cost of Goods Sold"
                description="Original batch costs, net of returned goods"
                value={summary.costOfGoodsSold}
                tone="blue"
              />
              <SummaryCard
                icon={TrendingUp}
                title="Gross Profit"
                description="Net revenue less cost of goods sold"
                value={summary.grossProfit}
                tone={summary.grossProfit != null && summary.grossProfit < 0 ? "rose" : "emerald"}
              />
              <SummaryCard
                icon={Wallet}
                title="Operating Expenses"
                description="Recorded expenses in the selected period"
                value={summary.operatingExpenses}
                tone="amber"
              />
              <SummaryCard
                icon={summary.netProfit != null && summary.netProfit < 0 ? TrendingDown : TrendingUp}
                title="Net Profit / Loss"
                description="Gross profit less operating expenses"
                value={summary.netProfit}
                tone={summary.netProfit != null && summary.netProfit < 0 ? "rose" : "emerald"}
              />
            </section>

            {hasActivity ? (
              <section className="grid gap-4 xl:grid-cols-2">
                <ChartPanel
                  title="Revenue vs expenses"
                  subtitle="Month-wise net revenue, COGS, operating expenses, and profit."
                >
                  {report.monthly.length === 0 ? (
                    <ChartEmpty description="No monthly financial data for this period." />
                  ) : (
                    <div className="h-72 min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={report.monthly} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" vertical={false} />
                          <XAxis dataKey="month" tickFormatter={formatMonth} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} minTickGap={18} />
                          <YAxis tickFormatter={compactCurrency} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} width={56} />
                          <Tooltip labelFormatter={formatMonth} formatter={chartTooltip} contentStyle={chartTooltipStyle} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#4f46e5" fill="#4f46e5" fillOpacity={0.1} strokeWidth={2} />
                          <Area type="monotone" dataKey="cogs" name="COGS" stroke="#0ea5e9" fill="#0ea5e9" fillOpacity={0.08} strokeWidth={2} connectNulls={false} />
                          <Line type="monotone" dataKey="operatingExpenses" name="Operating expenses" stroke="#f59e0b" strokeWidth={2} dot={false} />
                          <Line type="monotone" dataKey="netProfit" name="Net profit / loss" stroke="#10b981" strokeWidth={2} dot={false} connectNulls={false} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </ChartPanel>

                <ChartPanel
                  title="Profit & loss breakdown"
                  subtitle="Net revenue and the cost deductions that determine profitability."
                >
                  <div className="h-72 min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={report.breakdown}
                        layout="vertical"
                        margin={{ top: 4, right: 16, left: 0, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" horizontal={false} />
                        <XAxis type="number" tickFormatter={compactCurrency} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                        <YAxis type="category" dataKey="label" width={132} tick={{ fontSize: 10, fill: "#475569" }} axisLine={false} tickLine={false} />
                        <Tooltip formatter={chartTooltip} contentStyle={chartTooltipStyle} />
                        <Bar dataKey="value" name="Amount" radius={[0, 6, 6, 0]} maxBarSize={24}>
                          {report.breakdown.map((item) => (
                            <Cell
                              key={item.label}
                              fill={
                                item.value == null
                                  ? "#cbd5e1"
                                  : item.value < 0
                                    ? "#e11d48"
                                    : "#4f46e5"
                              }
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ChartPanel>

                <ChartPanel
                  title="Monthly profit trend"
                  subtitle="Positive and negative net profit by month."
                >
                  {report.monthly.length === 0 ? (
                    <ChartEmpty description="No monthly profit data for this period." />
                  ) : (
                    <div className="h-72 min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={report.monthly} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" vertical={false} />
                          <XAxis dataKey="month" tickFormatter={formatMonth} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} minTickGap={18} />
                          <YAxis tickFormatter={compactCurrency} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} width={56} />
                          <ReferenceLine y={0} stroke="#94a3b8" />
                          <Tooltip labelFormatter={formatMonth} formatter={chartTooltip} contentStyle={chartTooltipStyle} />
                          <Area type="monotone" dataKey="netProfit" name="Net profit / loss" stroke="#10b981" fill="#10b981" fillOpacity={0.15} strokeWidth={2.5} connectNulls={false} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </ChartPanel>

                <ChartPanel
                  title="Expense category breakdown"
                  subtitle="Distribution of operating expenses recorded in this period."
                >
                  {report.expensesByCategory.length === 0 ? (
                    <ChartEmpty description="No operating expenses recorded for this period." />
                  ) : (
                    <div className="h-72 min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={report.expensesByCategory}
                            dataKey="value"
                            nameKey="category"
                            innerRadius="52%"
                            outerRadius="78%"
                            paddingAngle={2}
                            stroke="#fff"
                            strokeWidth={2}
                          >
                            {report.expensesByCategory.map((item, index) => (
                              <Cell key={item.category} fill={chartColors[index % chartColors.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={chartTooltip} contentStyle={chartTooltipStyle} />
                          <Legend verticalAlign="bottom" height={40} wrapperStyle={{ fontSize: 10 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </ChartPanel>
              </section>
            ) : (
              <EmptyState
                icon={ChartNoAxesCombined}
                title="No financial activity in this period"
                description="Sales, returns, and operating expenses will appear here when recorded."
              />
            )}

            <section className="overflow-hidden rounded-card border border-outline bg-surface shadow-card">
              <div className="flex flex-col gap-3 border-b border-outline px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div>
                  <h2 className="text-sm font-semibold text-content sm:text-base">Operating expenses</h2>
                  <p className="mt-1 text-xs text-content-muted">
                    Expenses recorded from {range.dateFrom} through {range.dateTo}.
                  </p>
                </div>
                <Button onClick={openNewExpense}>
                  <Plus />
                  Add expense
                </Button>
              </div>
              <div className="grid gap-3 p-4 sm:grid-cols-[minmax(200px,1fr)_minmax(180px,240px)] sm:px-5">
                <label className="relative">
                  <span className="sr-only">Search expenses</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted" />
                  <input
                    className={`${inputClass} pl-9`}
                    placeholder="Search title, vendor, or reference"
                    value={expenseSearch}
                    onChange={(event) => {
                      setExpenseSearch(event.target.value);
                      setExpensePage(1);
                    }}
                    aria-label="Search expenses"
                  />
                </label>
                <label>
                  <span className="sr-only">Filter expenses by category</span>
                  <select
                    className={inputClass}
                    value={expenseCategory}
                    onChange={(event) => {
                      setExpenseCategory(event.target.value);
                      setExpensePage(1);
                    }}
                    aria-label="Filter expenses by category"
                  >
                    <option value="all">All categories</option>
                    {EXPENSE_CATEGORIES.map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                </label>
              </div>
              {expensesError ? (
                <div className="p-4 sm:px-5">
                  <ErrorState
                    message={expensesError}
                    onRetry={() => setExpenseRefreshKey((current) => current + 1)}
                  />
                </div>
              ) : expensesLoading ? (
                <div className="px-4 pb-5 sm:px-5" aria-label="Loading expenses">
                  <TableSkeleton rows={4} columns={6} />
                </div>
              ) : expenses.length === 0 ? (
                <div className="px-4 pb-5 sm:px-5">
                  <EmptyState
                    icon={Wallet}
                    title="No expenses found"
                    description="Add an operating expense or adjust the search and category filters."
                    action={<Button onClick={openNewExpense}><Plus />Add expense</Button>}
                  />
                </div>
              ) : (
                <div data-pagination-scope>
                  <div className="space-y-2.5 px-4 pb-4 md:hidden">
                    {expenses.map((expense) => (
                      <article key={expense._id} className="sm-mobile-card">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-content break-words">
                              {expense.title}
                            </p>
                            <p className="mt-0.5 text-xs text-content-muted">
                              {expense.category} · {formatExpenseDate(expense.expenseDate)}
                            </p>
                          </div>
                          <p className="shrink-0 font-bold text-content tabular-nums">
                            {formatCurrency(expense.amount)}
                          </p>
                        </div>
                        {(expense.paidTo || expense.description) && (
                          <p className="mt-2 text-xs text-content-muted">
                            {[expense.paidTo, expense.description].filter(Boolean).join(" · ")}
                          </p>
                        )}
                        <div className="mt-3 flex justify-end gap-1.5 border-t border-outline pt-2.5">
                          <button
                            type="button"
                            className="sm-icon-btn"
                            aria-label={`Edit ${expense.title}`}
                            onClick={() => openEditExpense(expense)}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="sm-icon-btn text-danger-700 hover:border-danger-200 hover:bg-danger-50"
                            aria-label={`Delete ${expense.title}`}
                            onClick={() => {
                              setDeleteError("");
                              setDeletingExpense(expense);
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>

                  <div className="profit-loss-scroll hidden overflow-x-auto md:block">
                    <table className="sm-table min-w-[760px]">
                      <thead>
                        <tr>
                          <th>Expense</th>
                          <th>Category</th>
                          <th>Date</th>
                          <th className="text-right">Amount</th>
                          <th>Paid to</th>
                          <th className="text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        <AnimatePresence initial={false}>
                          {expenses.map((expense) => (
                            <ExpenseRow
                              key={expense._id}
                              expense={expense}
                              reducedMotion={reducedMotion}
                              onEdit={openEditExpense}
                              onDelete={(item) => {
                                setDeleteError("");
                                setDeletingExpense(item);
                              }}
                            />
                          ))}
                        </AnimatePresence>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {expensesCurrent && expenses.length > 0 && (
                <div className="px-4 pb-4 sm:px-5">
                  <Pagination
                    page={expenseResult.pagination.page || expensePage}
                    totalPages={expenseResult.pagination.totalPages || 1}
                    total={expenseResult.pagination.total || 0}
                    onPageChange={setExpensePage}
                    disabled={expensesLoading}
                    scopeId="profit-loss-expenses"
                    scrollBehavior="smooth"
                  />
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>

      <ExpenseDialog
        key={
          expenseDialogOpen
            ? editingExpense?._id || "new-expense"
            : "closed-expense-dialog"
        }
        isOpen={expenseDialogOpen}
        expense={editingExpense}
        onClose={() => {
          setExpenseDialogOpen(false);
          setEditingExpense(null);
        }}
        onSubmit={saveExpense}
        saving={savingExpense}
        error={expenseFormError}
      />
      <ConfirmDialog
        isOpen={Boolean(deletingExpense)}
        onClose={() => {
          if (!deleting) setDeletingExpense(null);
        }}
        onConfirm={confirmDeleteExpense}
        title="Delete expense"
        message={
          deletingExpense
            ? `Delete "${deletingExpense.title}" (${formatCurrency(deletingExpense.amount)})? This cannot be undone.`
            : "Delete this expense?"
        }
        confirmLabel="Delete expense"
        loading={deleting}
      />
      {deleteError && (
        <div className="fixed bottom-4 right-4 z-[60] max-w-sm">
          <NoticeBanner
            tone="error"
            message={deleteError}
            onDismiss={() => setDeleteError("")}
          />
        </div>
      )}
    </PageTransition>
  );
};
