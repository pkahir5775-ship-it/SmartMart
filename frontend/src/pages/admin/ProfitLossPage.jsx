import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  MotionConfig,
  animate,
  motion,
  useReducedMotion,
} from "motion/react";
import {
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
  YAxis,
} from "recharts";
import {
  CalendarDays,
  Check,
  ChevronDown,
  CircleAlert,
  ChartNoAxesCombined,
  Download,
  FileSpreadsheet,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useDashboardSync } from "../../providers/RealtimeContext";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import {
  createExpense,
  deleteExpense,
  getExpenses,
  getProfitLossPdf,
  getProfitLossReport,
  updateExpense,
} from "../../api/profitLoss.api";
import { Button } from "../../components/common/Button";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import {
  DashboardSkeleton,
  LoadingState,
  TableSkeleton,
} from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import { PageHeader } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { Pagination } from "../../components/common/Pagination";
import { formatCurrency } from "../../utils/formatCurrency";
import {
  getIndiaFiscalYearStart,
  getIndiaTodayDate,
} from "../../utils/indiaBusinessDate";
// Lazy-loaded on demand
// import { createProfitLossWorkbook } from "../../utils/profitLossExcel";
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
  "Other Expenses",
];

const PAYMENT_METHODS = [
  ["cash", "Cash"],
  ["upi", "UPI"],
  ["card", "Card"],
  ["bank_transfer", "Bank transfer"],
  ["cheque", "Cheque"],
  ["other", "Other"],
];

const inputClass = "sm-input";

// Palette matched to the reference dashboard: teal-blue, gold, brick red,
// plum, green, slate and a neutral grey. Used for charts and legends only.
const CHART_COLORS = {
  blue: "#0b7aa3",
  gold: "#e3ac1f",
  red: "#a93b2e",
  plum: "#8a4a7d",
  green: "#3ba55d",
  slate: "#4a5a75",
  grey: "#b8bcc4",
  grid: "#e5e9f0",
  axis: "#4b5563",
};

const PIE_COLORS = [
  CHART_COLORS.blue,
  CHART_COLORS.red,
  CHART_COLORS.gold,
  CHART_COLORS.plum,
  CHART_COLORS.green,
  CHART_COLORS.slate,
  CHART_COLORS.grey,
];

const todayDate = () => getIndiaTodayDate();

const currentFiscalYearStart = (date = new Date()) =>
  getIndiaFiscalYearStart(date);

const fiscalYearRange = (startYear, today = todayDate()) => {
  const dateFrom = `${startYear}-04-01`;
  const fullYearEnd = `${startYear + 1}-03-31`;
  return {
    dateFrom,
    dateTo:
      startYear === currentFiscalYearStart() && today < fullYearEnd
        ? today
        : fullYearEnd,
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
    timeZone: "UTC",
  }).format(date);
};

const formatMonth = (value) =>
  new Intl.DateTimeFormat("en-IN", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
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

// Display-only ratio used for the margin figures; never sent anywhere.
const percentOf = (part, whole) => {
  if (part == null || whole == null) return null;
  const base = Number(whole);
  if (!Number.isFinite(base) || base <= 0) return null;
  return `${((Number(part) / base) * 100).toFixed(1)}%`;
};

const formatPercentTick = (value) => `${value}%`;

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

/* -------------------------------------------------------------------------- */
/*  Quick ranges popup (date filter shortcut)                                  */
/* -------------------------------------------------------------------------- */

const isoToUtc = (iso) => new Date(`${iso}T00:00:00.000Z`);
const utcToIso = (date) => date.toISOString().slice(0, 10);
const shiftDays = (iso, days) => {
  const date = isoToUtc(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return utcToIso(date);
};
const monthStart = (iso) => `${iso.slice(0, 7)}-01`;

const buildQuickRanges = (today) => {
  const thisMonthStart = monthStart(today);
  const lastMonthEnd = shiftDays(thisMonthStart, -1);
  const month = Number(today.slice(5, 7));
  const quarterStartMonth =
    month >= 4 ? 4 + 3 * Math.floor((month - 4) / 3) : 1;
  const quarterStart = `${today.slice(0, 4)}-${String(quarterStartMonth).padStart(2, "0")}-01`;
  return [
    {
      id: "today",
      label: "Today",
      hint: "Sales recorded today",
      dateFrom: today,
      dateTo: today,
    },
    {
      id: "7d",
      label: "Last 7 days",
      hint: "Including today",
      dateFrom: shiftDays(today, -6),
      dateTo: today,
    },
    {
      id: "30d",
      label: "Last 30 days",
      hint: "Including today",
      dateFrom: shiftDays(today, -29),
      dateTo: today,
    },
    {
      id: "month",
      label: "This month",
      hint: "Month to date",
      dateFrom: thisMonthStart,
      dateTo: today,
    },
    {
      id: "lastMonth",
      label: "Last month",
      hint: "Full previous month",
      dateFrom: monthStart(lastMonthEnd),
      dateTo: lastMonthEnd,
    },
    {
      id: "quarter",
      label: "This quarter",
      hint: "Financial quarter to date",
      dateFrom: quarterStart,
      dateTo: today,
    },
  ];
};

const QuickRangeMenu = ({ range, onSelect, disabled }) => {
  const reducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const options = useMemo(() => buildQuickRanges(todayDate()), []);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const choose = (option) => {
    onSelect({ dateFrom: option.dateFrom, dateTo: option.dateTo });
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div ref={wrapperRef} className="relative w-full sm:w-auto">
      <Button
        ref={triggerRef}
        variant="outline"
        onClick={() => setOpen((current) => !current)}
        disabled={disabled}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="profit-loss-quick-ranges"
        className="h-[var(--spacing-control)]! w-full sm:w-auto"
      >
        <CalendarDays aria-hidden="true" />
        Quick ranges
        <ChevronDown
          aria-hidden="true"
          className={`transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        />
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div
            key="quick-ranges"
            id="profit-loss-quick-ranges"
            role="group"
            aria-label="Quick date ranges"
            initial={reducedMotion ? false : { opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              reducedMotion ? undefined : { opacity: 0, y: -6, scale: 0.98 }
            }
            transition={{ duration: reducedMotion ? 0 : 0.14, ease: "easeOut" }}
            className="absolute left-0 right-0 top-full z-30 mt-2 origin-top sm:right-auto rounded-card border border-outline bg-surface p-1.5 shadow-overlay sm:w-72 lg:left-auto lg:right-0"
          >
            <p className="px-3 pb-1 pt-2 text-xs font-medium text-content-muted">
              Set the report period
            </p>
            <ul className="space-y-0.5">
              {options.map((option) => {
                const active =
                  option.dateFrom === range.dateFrom &&
                  option.dateTo === range.dateTo;
                return (
                  <li key={option.id}>
                    <button
                      type="button"
                      onClick={() => choose(option)}
                      aria-pressed={active}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-control px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
                        active
                          ? "bg-primary-50 text-primary-700"
                          : "text-neutral-700 hover:bg-neutral-50"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">
                          {option.label}
                        </span>
                        <span className="block text-xs text-content-muted">
                          {option.dateFrom === option.dateTo
                            ? option.dateFrom
                            : `${option.dateFrom} to ${option.dateTo}`}
                        </span>
                      </span>
                      {active && (
                        <Check
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Responsive and motion helpers                                             */
/* -------------------------------------------------------------------------- */

// Matches everything below Tailwind's `sm` breakpoint (phones only).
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

const EASE_OUT = [0.22, 1, 0.36, 1];

// Fade and slide up. `order` staggers neighbouring elements.
const reveal = (reducedMotion, order = 0, inView = false) => {
  const shown = { opacity: 1, y: 0 };
  return {
    initial: reducedMotion ? false : { opacity: 0, y: 12 },
    ...(inView
      ? { whileInView: shown, viewport: { once: true, amount: 0.05 } }
      : { animate: shown }),
    transition: {
      duration: reducedMotion ? 0 : 0.35,
      delay: reducedMotion ? 0 : order * 0.06,
      ease: EASE_OUT,
    },
  };
};

// These use the CSS `translate` / `scale` properties, so they never fight the
// `transform` that motion writes for the entrance animation.
const cardHover =
  "motion-safe:transition-[translate,box-shadow] motion-safe:duration-200 motion-safe:hover:-translate-y-0.5 hover:shadow-overlay";
const pressable = "motion-safe:active:scale-[0.97]";
const iconPressable = "motion-safe:transition motion-safe:active:scale-90";

/* -------------------------------------------------------------------------- */
/*  Mobile filter bottom sheet                                                */
/* -------------------------------------------------------------------------- */

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Holds a draft copy of the filters. Nothing is requested until Apply.
const MobileFilterSheet = ({
  values,
  fiscalYearOptions,
  onApply,
  onReset,
  onClose,
}) => {
  const reducedMotion = useReducedMotion();
  const [draft, setDraft] = useState(values);
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const quickRanges = useMemo(() => buildQuickRanges(todayDate()), []);
  const invalid = Boolean(
    draft.dateFrom && draft.dateTo && draft.dateFrom > draft.dateTo,
  );

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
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
  }, []);

  const update = (changes) =>
    setDraft((current) => ({ ...current, ...changes }));

  const selectYear = (value) =>
    update({
      financialYear: value,
      ...(value !== "custom" ? fiscalYearRange(Number(value)) : {}),
    });

  // 16px text stops iOS from zooming the page when a field is focused.
  const fieldClass = `${inputClass} w-full min-w-0 text-base!`;
  const labelClass =
    "block min-w-0 space-y-1.5 text-xs font-medium text-content";

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:hidden">
      <motion.div
        data-testid="filter-backdrop"
        className="absolute inset-0 bg-black/45"
        aria-hidden="true"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.2 }}
      />
      <motion.div
        ref={panelRef}
        id="profit-loss-filter-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profit-loss-filter-title"
        className="relative flex max-h-[90dvh] w-full max-w-[32rem] min-w-0 flex-col overflow-hidden rounded-2xl border border-outline bg-surface shadow-overlay"
        initial={reducedMotion ? false : { y: "100%" }}
        animate={{ y: 0 }}
        exit={reducedMotion ? { opacity: 0 } : { y: "100%" }}
        transition={{ duration: reducedMotion ? 0 : 0.28, ease: EASE_OUT }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-outline px-4 py-3">
          <h2
            id="profit-loss-filter-title"
            className="text-base font-semibold text-content"
          >
            Filters
          </h2>
          <button
            ref={closeRef}
            type="button"
            className={`sm-icon-btn ${iconPressable}`}
            aria-label="Close filters"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            if (!invalid) onApply(draft);
          }}
        >
          <div className="min-h-0 min-w-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto overscroll-contain px-4 py-4">
            <div className="space-y-3">
              <p className="text-xs font-semibold text-content">
                Report period
              </p>
              <label className={labelClass}>
                Financial year
                <select
                  className={fieldClass}
                  value={draft.financialYear}
                  onChange={(event) => selectYear(event.target.value)}
                >
                  {fiscalYearOptions.map((startYear) => (
                    <option key={startYear} value={String(startYear)}>
                      FY {startYear}–{String(startYear + 1).slice(-2)}
                    </option>
                  ))}
                  <option value="custom">Custom date range</option>
                </select>
              </label>
              <div className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                <label className={labelClass}>
                  Start date
                  <input
                    className={fieldClass}
                    type="date"
                    value={draft.dateFrom}
                    onChange={(event) =>
                      update({
                        dateFrom: event.target.value,
                        financialYear: "custom",
                      })
                    }
                  />
                </label>
                <label className={labelClass}>
                  End date
                  <input
                    className={fieldClass}
                    type="date"
                    value={draft.dateTo}
                    onChange={(event) =>
                      update({
                        dateTo: event.target.value,
                        financialYear: "custom",
                      })
                    }
                  />
                </label>
              </div>
              {invalid && (
                <p role="alert" className="text-xs font-medium text-danger-700">
                  End date must be on or after start date.
                </p>
              )}
              <div
                role="group"
                aria-label="Quick date ranges"
                className="grid grid-cols-2 gap-2"
              >
                {quickRanges.map((option) => {
                  const active =
                    option.dateFrom === draft.dateFrom &&
                    option.dateTo === draft.dateTo;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        update({
                          dateFrom: option.dateFrom,
                          dateTo: option.dateTo,
                          financialYear: "custom",
                        })
                      }
                      className={`min-h-10 cursor-pointer rounded-control border px-3 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${pressable} ${
                        active
                          ? "border-primary-100 bg-primary-50 text-primary-700"
                          : "border-outline text-neutral-700"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 border-t border-outline pt-4">
              <p className="text-xs font-semibold text-content">
                Operating expenses
              </p>
              <label className={labelClass}>
                Search expenses
                <input
                  className={fieldClass}
                  type="search"
                  placeholder="Search title, vendor, or reference"
                  value={draft.search}
                  onChange={(event) => update({ search: event.target.value })}
                />
              </label>
              <label className={labelClass}>
                Category
                <select
                  className={fieldClass}
                  value={draft.category}
                  onChange={(event) => update({ category: event.target.value })}
                >
                  <option value="all">All categories</option>
                  {EXPENSE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-3 border-t border-outline px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <Button
              type="button"
              variant="outline"
              onClick={onReset}
              className={`w-full ${pressable}`}
            >
              Reset Filters
            </Button>
            <Button
              type="submit"
              disabled={invalid}
              className={`w-full ${pressable}`}
            >
              Apply Filters
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  KPI cards                                                                  */
/* -------------------------------------------------------------------------- */

const useAnimatedCurrency = (value) => {
  const reducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(currencyText(value));

  useEffect(() => {
    if (value == null || reducedMotion) return undefined;
    const controls = animate(0, Number(value), {
      duration: 0.65,
      ease: "easeOut",
      onUpdate: (current) => setDisplayValue(formatCurrency(current)),
    });
    return () => controls.stop();
  }, [reducedMotion, value]);

  if (value == null) return "Unavailable";
  return reducedMotion ? formatCurrency(Number(value)) : displayValue;
};

const KpiCard = ({ label, value, text, signed, order }) => {
  const reducedMotion = useReducedMotion();
  const animated = useAnimatedCurrency(text === undefined ? value : null);
  const shown = text !== undefined ? text : animated;
  const unavailable = text === undefined && value == null;
  const negative = typeof value === "number" && value < 0;

  let tone = "text-content";
  if (unavailable) tone = "text-neutral-500";
  else if (signed && text === undefined) {
    tone = negative ? "text-danger-700" : "text-success-700";
  }

  return (
    <motion.article
      {...reveal(reducedMotion, order)}
      className={`flex h-full min-h-24 min-w-0 flex-col justify-center rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5 ${cardHover}`}
    >
      <p className="text-sm leading-5 text-content-muted">{label}</p>
      <p
        className={`mt-1.5 [overflow-wrap:anywhere] text-2xl max-sm:text-xl leading-8 font-bold tracking-tight tabular-nums ${tone}`}
        aria-label={`${label}: ${shown}`}
      >
        {shown}
      </p>
    </motion.article>
  );
};

/* -------------------------------------------------------------------------- */
/*  Statement: the eight figures, laid out the way an accountant reads them    */
/* -------------------------------------------------------------------------- */

const StatementRow = ({ label, hint, value, deduction, emphasis, signed }) => {
  const unavailable = value == null;
  const negative = typeof value === "number" && value < 0;
  const shown = unavailable
    ? "Unavailable"
    : deduction && Number(value) > 0
      ? `− ${formatCurrency(Number(value))}`
      : formatCurrency(Number(value));

  let valueTone = "text-content";
  if (unavailable) valueTone = "text-neutral-500";
  else if (signed)
    valueTone = negative ? "text-danger-700" : "text-success-700";
  else if (deduction) valueTone = "text-neutral-700";

  return (
    <li
      className={`flex items-baseline justify-between gap-4 px-4 py-3 sm:px-5 ${
        emphasis ? "bg-surface-muted" : ""
      }`}
    >
      <div className="min-w-0">
        <p
          className={`text-sm ${
            emphasis
              ? "font-semibold text-content"
              : "font-medium text-neutral-700"
          }`}
        >
          {label}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-content-muted">
          {hint}
        </p>
      </div>
      <p
        className={`shrink-0 text-right tabular-nums ${valueTone} ${
          emphasis ? "text-base font-bold sm:text-lg" : "text-sm font-semibold"
        }`}
        aria-label={`${label}: ${shown}`}
      >
        {shown}
      </p>
    </li>
  );
};

const StatementPanel = ({ summary, reducedMotion }) => (
  <motion.section
    {...reveal(reducedMotion, 0, true)}
    aria-label="Profit and loss summary"
    className="min-w-0 overflow-hidden rounded-card border border-outline bg-surface shadow-card"
  >
    <div className="border-b border-outline px-4 py-4 sm:px-5">
      <h2 className="text-base font-semibold leading-6 text-content">
        Profit and loss statement
      </h2>
      <p className="mt-1 text-xs leading-5 text-content-muted">
        From sales to net result. Deductions are shown with a minus sign.
      </p>
    </div>
    <ul className="divide-y divide-outline">
      <StatementRow
        label="Total revenue"
        hint="Sales before discounts, returns, and GST"
        value={summary.totalRevenue}
      />
      <StatementRow
        label="Sales returns"
        hint="Accepted returns, excluding GST"
        value={summary.salesReturns}
        deduction
      />
      <StatementRow
        label="Total discounts"
        hint="Recorded sale and coupon discounts"
        value={summary.totalDiscounts}
        deduction
      />
      <StatementRow
        label="Net revenue"
        hint="Revenue less returns and discounts"
        value={summary.netRevenue}
        emphasis
      />
      <StatementRow
        label="Cost of goods sold"
        hint="Original batch costs, net of returned goods"
        value={summary.costOfGoodsSold}
        deduction
      />
      <StatementRow
        label="Gross profit"
        hint="Net revenue less cost of goods sold"
        value={summary.grossProfit}
        emphasis
        signed
      />
      <StatementRow
        label="Operating expenses"
        hint="Recorded expenses in the selected period"
        value={summary.operatingExpenses}
        deduction
      />
      <StatementRow
        label="Net profit / loss"
        hint="Gross profit less operating expenses"
        value={summary.netProfit}
        emphasis
        signed
      />
    </ul>
  </motion.section>
);

/* -------------------------------------------------------------------------- */
/*  Charts                                                                     */
/* -------------------------------------------------------------------------- */

const ChartPanel = ({ title, subtitle, children, order = 0 }) => {
  const reducedMotion = useReducedMotion();

  return (
    <motion.section
      {...reveal(reducedMotion, order, true)}
      className={`flex h-full min-w-0 flex-col overflow-hidden rounded-card border border-outline bg-surface p-4 shadow-card sm:p-5 ${cardHover}`}
    >
      <div className="mb-4">
        <h2 className="text-base font-semibold leading-6 text-content">
          {title}
        </h2>
        <p className="mt-1 text-xs leading-5 text-content-muted">{subtitle}</p>
      </div>
      {children}
    </motion.section>
  );
};

// Fills the remaining height of its panel so neighbouring cards line up.
const ChartBox = ({ children, className = "min-h-64 flex-1 sm:min-h-72" }) => (
  <div className={`relative min-w-0 ${className}`}>
    <div className="absolute inset-0">{children}</div>
  </div>
);

const ChartEmpty = ({ description }) => (
  <div className="flex min-h-64 flex-1 items-center justify-center rounded-control bg-surface-muted px-4 text-center text-sm text-content-muted sm:min-h-72">
    {description}
  </div>
);

/* -------------------------------------------------------------------------- */
/*  Expense dialog and rows                                                    */
/* -------------------------------------------------------------------------- */

const ExpenseDialog = ({
  isOpen,
  expense,
  onClose,
  onSubmit,
  saving,
  error,
}) => {
  const reducedMotion = useReducedMotion();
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
    description: expense?.description || "",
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
        className="max-h-[70dvh] space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain pr-1 max-sm:[&_input]:text-base! max-sm:[&_select]:text-base! max-sm:[&_textarea]:text-base! [&_fieldset]:min-w-0 [&_label]:min-w-0"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(form);
        }}
      >
        <fieldset className="space-y-4" disabled={saving}>
          <legend className="text-xs font-semibold text-content">
            What was it for?
          </legend>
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
                onChange={(event) =>
                  updateField("category", event.target.value)
                }
                required
              >
                {EXPENSE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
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
                inputMode="decimal"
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
                onChange={(event) =>
                  updateField("expenseDate", event.target.value)
                }
                required
              />
            </label>
          </div>
        </fieldset>

        <fieldset
          className="space-y-4 border-t border-outline pt-4"
          disabled={saving}
        >
          <legend className="text-xs font-semibold text-content">
            How it was paid
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-medium text-content">
              Payment method
              <select
                className={inputClass}
                value={form.paymentMethod}
                onChange={(event) =>
                  updateField("paymentMethod", event.target.value)
                }
              >
                {PAYMENT_METHODS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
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
            <label className="space-y-1.5 text-xs font-medium text-content sm:col-span-2">
              Reference number
              <input
                className={inputClass}
                value={form.referenceNumber}
                onChange={(event) =>
                  updateField("referenceNumber", event.target.value)
                }
                maxLength={80}
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-content sm:col-span-2">
              Description / notes
              <textarea
                className={`${inputClass} min-h-20 resize-y py-2`}
                value={form.description}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
                maxLength={500}
              />
            </label>
          </div>
        </fieldset>

        <AnimatePresence initial={false}>
          {error && (
            <motion.p
              key="expense-form-error"
              role="alert"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.16 }}
              className="overflow-hidden rounded-control border border-danger-200 bg-danger-50 px-3 py-2 text-xs font-medium text-danger-700"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        <div className="flex flex-col-reverse gap-3 border-t border-outline pt-4 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            type="button"
            onClick={onClose}
            disabled={saving}
            className={pressable}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={saving} className={pressable}>
            {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
            {expense ? "Save changes" : "Add expense"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

const CategoryChip = ({ children }) => (
  <span className="inline-flex max-w-full items-center rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-medium text-primary-700 ring-1 ring-primary-100">
    <span className="truncate">{children}</span>
  </span>
);

const ExpenseRow = ({ expense, onEdit, onDelete, reducedMotion }) => (
  <motion.tr
    initial={reducedMotion ? false : { opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={reducedMotion ? undefined : { opacity: 0 }}
    transition={{ duration: reducedMotion ? 0 : 0.16 }}
  >
    <td>
      <p className="truncate font-medium text-content" title={expense.title}>
        {expense.title}
      </p>
      {expense.description && (
        <p
          className="mt-0.5 truncate text-xs text-content-muted"
          title={expense.description}
        >
          {expense.description}
        </p>
      )}
    </td>
    <td>
      <CategoryChip>{expense.category}</CategoryChip>
    </td>
    <td className="whitespace-nowrap text-content-muted">
      {formatExpenseDate(expense.expenseDate)}
    </td>
    <td className="text-right font-semibold whitespace-nowrap tabular-nums text-content">
      {formatCurrency(expense.amount)}
    </td>
    <td
      className="truncate text-content-muted"
      title={expense.paidTo || undefined}
    >
      {expense.paidTo || "—"}
    </td>
    <td>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          className={`sm-icon-btn ${iconPressable}`}
          aria-label={`Edit ${expense.title}`}
          onClick={() => onEdit(expense)}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`sm-icon-btn text-danger-700 hover:border-danger-200 hover:bg-danger-50 ${iconPressable}`}
          aria-label={`Delete ${expense.title}`}
          onClick={() => onDelete(expense)}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </td>
  </motion.tr>
);

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

export const ProfitLossPage = () => {
  const reducedMotion = useReducedMotion();
  const isMobile = useIsMobile();
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const initialFiscalYear = String(currentFiscalYearStart());
  const [range, setRange] = useState(initialRange);
  const [financialYear, setFinancialYear] = useState(initialFiscalYear);
  const [refreshKey, setRefreshKey] = useState(0);
  const [expenseRefreshKey, setExpenseRefreshKey] = useState(0);
  const [reportResult, setReportResult] = useState({
    key: "",
    report: null,
    error: "",
  });
  const [expenseResult, setExpenseResult] = useState({
    key: "",
    expenses: [],
    pagination: { page: 1, totalPages: 1, total: 0 },
    error: "",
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
    range.dateFrom && range.dateTo && range.dateFrom > range.dateTo,
  );
  const reportKey = `${JSON.stringify(range)}:${refreshKey}`;
  const expenseQuery = useMemo(
    () => ({
      ...range,
      search: deferredSearch,
      category: expenseCategory,
      page: expensePage,
      limit: 10,
      refreshKey: expenseRefreshKey,
    }),
    [deferredSearch, expenseCategory, expensePage, expenseRefreshKey, range],
  );
  const expenseKey = JSON.stringify(expenseQuery);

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
    getProfitLossReport(range)
      .then((response) => {
        if (!active) return;
        setReportResult({
          key: reportKey,
          report: response.data,
          error: "",
        });
      })
      .catch((error) => {
        if (!active) return;
        setReportResult({
          key: reportKey,
          report: null,
          error: errorText(error, "Unable to load the P&L report."),
        });
      });
    return () => {
      active = false;
    };
  }, [invalidDateRange, range, reportKey]);

  useEffect(() => {
    // Wait for the deferred search to catch up, to avoid a stale extra request.
    if (invalidDateRange || deferredSearch !== expenseSearch) return undefined;
    let active = true;
    const params = {
      dateFrom: expenseQuery.dateFrom,
      dateTo: expenseQuery.dateTo,
      search: expenseQuery.search,
      category: expenseQuery.category,
      page: expenseQuery.page,
      limit: expenseQuery.limit,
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
            total: 0,
          },
          error: "",
        });
      })
      .catch((error) => {
        if (!active) return;
        setExpenseResult({
          key: expenseKey,
          expenses: [],
          pagination: { page: expensePage, totalPages: 1, total: 0 },
          error: errorText(error, "Unable to load operating expenses."),
        });
      });
    return () => {
      active = false;
    };
  }, [
    deferredSearch,
    expenseKey,
    expensePage,
    expenseQuery,
    expenseSearch,
    invalidDateRange,
  ]);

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

  const closeFilterSheet = useCallback(() => setFilterSheetOpen(false), []);

  // Close the sheet if the screen grows past phone width (e.g. on rotation).
  if (filterSheetOpen && !isMobile) setFilterSheetOpen(false);

  // Only changed values are written, so unchanged filters trigger no requests.
  const applyFilters = (next) => {
    if (next.dateFrom !== range.dateFrom || next.dateTo !== range.dateTo) {
      setRange({ dateFrom: next.dateFrom, dateTo: next.dateTo });
    }
    setFinancialYear(next.financialYear);
    if (next.search !== expenseSearch || next.category !== expenseCategory) {
      setExpenseSearch(next.search);
      setExpenseCategory(next.category);
      setExpensePage(1);
    }
    setFilterSheetOpen(false);
  };

  const resetFilters = () =>
    applyFilters({
      ...initialRange(),
      financialYear: initialFiscalYear,
      search: "",
      category: "all",
    });

  const defaultRange = initialRange();
  const activeFilterCount = [
    range.dateFrom !== defaultRange.dateFrom ||
      range.dateTo !== defaultRange.dateTo,
    expenseSearch.trim() !== "",
    expenseCategory !== "all",
  ].filter(Boolean).length;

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
      const { createProfitLossWorkbook } = await import("../../utils/profitLossExcel.js");
      const workbook = createProfitLossWorkbook(report);
      const buffer = await workbook.xlsx.writeBuffer();
      downloadBlob(
        new Blob([buffer], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        `SmartMart-Profit-Loss-${range.dateFrom}-to-${range.dateTo}.xlsx`,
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
        `SmartMart-Profit-Loss-${range.dateFrom}-to-${range.dateTo}.pdf`,
      );
    } catch (error) {
      setExportError(errorText(error, "Unable to download the PDF export."));
    } finally {
      setExporting("");
    }
  };

  const fiscalYearOptions = Array.from(
    { length: 6 },
    (_value, index) => currentFiscalYearStart() - index,
  );
  const hasActivity = Boolean(
    report &&
    (summary.totalRevenue ||
      summary.salesReturns ||
      summary.totalDiscounts ||
      summary.operatingExpenses),
  );
  const chartTooltip = (value, name) => [
    value == null ? "Unavailable" : formatCurrency(Number(value)),
    name,
  ];
  const comboTooltip = (value, name) =>
    name === "Net margin"
      ? [value == null ? "Unavailable" : `${value}%`, name]
      : chartTooltip(value, name);
  const monthlyChart = (report?.monthly || []).map((entry) => ({
    ...entry,
    margin:
      entry.netProfit == null || !(Number(entry.revenue) > 0)
        ? null
        : Number(
            ((Number(entry.netProfit) / Number(entry.revenue)) * 100).toFixed(
              1,
            ),
          ),
  }));
  const chartTooltipStyle = {
    borderRadius: 12,
    borderColor: CHART_COLORS.grid,
    fontSize: 12,
    boxShadow: "0 8px 24px -8px rgb(15 23 42 / 0.12)",
  };
  const axisTick = { fontSize: 11, fill: CHART_COLORS.axis };
  const axisTickSmall = { fontSize: 10, fill: CHART_COLORS.axis };

  return (
    <MotionConfig reducedMotion="user">
      <PageTransition>
        <div className="mx-auto w-full min-w-0 max-w-[1480px] space-y-4 sm:space-y-5">
          <PageHeader
            title="Profit & Loss Report"
            subtitle="A transparent view of revenue, recorded costs, and operating expenses."
            className="mb-0"
            actions={
              <div className="grid w-full grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:contents">
                <Button
                  variant="outline"
                  onClick={exportPdf}
                  disabled={!report || reportLoading || Boolean(exporting)}
                  className={`min-w-0 flex-1 max-sm:h-[var(--spacing-control)]! max-sm:w-full sm:flex-none ${pressable}`}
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
                  className={`min-w-0 flex-1 max-sm:h-[var(--spacing-control)]! max-sm:w-full sm:flex-none ${pressable}`}
                >
                  {exporting === "excel" ? (
                    <LoaderCircle className="animate-spin" />
                  ) : (
                    <FileSpreadsheet />
                  )}
                  Export Excel
                </Button>
              </div>
            }
          />

          <motion.div {...reveal(reducedMotion)} className="pt-1 sm:hidden">
            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={() => setFilterSheetOpen(true)}
                disabled={Boolean(exporting)}
                aria-haspopup="dialog"
                aria-expanded={filterSheetOpen}
                className={`h-[var(--spacing-control)]! min-w-0 flex-1 ${pressable}`}
              >
                <SlidersHorizontal aria-hidden="true" />
                Filters
                {activeFilterCount > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-50 px-1.5 text-[11px] font-semibold text-primary-700 ring-1 ring-primary-100">
                    {activeFilterCount}
                    <span className="sr-only"> active</span>
                  </span>
                )}
              </Button>
              <Button
                variant="outline"
                onClick={refreshReport}
                disabled={reportLoading || Boolean(exporting)}
                aria-label="Refresh report"
                className={`h-[var(--spacing-control)]! shrink-0 ${pressable}`}
              >
                <RefreshCw
                  aria-hidden="true"
                  className={reportLoading ? "animate-spin" : ""}
                />
              </Button>
            </div>
            <p className="mt-2 text-xs text-content-muted">
              {formatExpenseDate(range.dateFrom)} to{" "}
              {formatExpenseDate(range.dateTo)}
            </p>
          </motion.div>

          <section
            className="sm-filter-bar max-sm:hidden!"
            aria-label="Report period"
          >
            <div className="grid gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-[minmax(180px,0.9fr)_minmax(150px,1fr)_minmax(150px,1fr)_auto] xl:items-end">
              <label className="space-y-1.5 text-xs font-medium text-content">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays
                    className="h-3.5 w-3.5 text-content-muted"
                    aria-hidden="true"
                  />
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
                  onChange={(event) =>
                    updateRange("dateFrom", event.target.value)
                  }
                  aria-label="Report start date"
                />
              </label>
              <label className="space-y-1.5 text-xs font-medium text-content">
                End date
                <input
                  className={inputClass}
                  type="date"
                  value={range.dateTo}
                  onChange={(event) =>
                    updateRange("dateTo", event.target.value)
                  }
                  aria-label="Report end date"
                />
              </label>
              <div className="flex flex-col gap-3 sm:col-span-3 sm:flex-row sm:justify-end xl:col-span-1 xl:justify-start">
                <QuickRangeMenu
                  range={range}
                  disabled={Boolean(exporting)}
                  onSelect={(next) => {
                    setFinancialYear("custom");
                    setRange(next);
                  }}
                />
                <Button
                  variant="outline"
                  onClick={refreshReport}
                  disabled={reportLoading || Boolean(exporting)}
                  className="h-[var(--spacing-control)]! w-full sm:w-auto"
                >
                  <RefreshCw className={reportLoading ? "animate-spin" : ""} />
                  Refresh report
                </Button>
              </div>
            </div>
            <AnimatePresence initial={false}>
              {invalidDateRange && (
                <motion.p
                  key="range-error"
                  role="alert"
                  initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                  transition={{ duration: reducedMotion ? 0 : 0.16 }}
                  className="mt-3 overflow-hidden text-xs font-medium text-danger-700"
                >
                  End date must be on or after start date.
                </motion.p>
              )}
            </AnimatePresence>
          </section>

          {exportError && (
            <NoticeBanner
              tone="error"
              message={exportError}
              onDismiss={() => setExportError("")}
            />
          )}
          {reportError ? (
            <ErrorState message={reportError} onRetry={refreshReport} />
          ) : reportLoading ? (
            <div aria-label="Loading profit and loss summary">
              <DashboardSkeleton cards={8} />
            </div>
          ) : report ? (
            <>
              {!summary.costCoverage?.complete && (
                <section
                  role="status"
                  className="flex flex-col gap-2 rounded-card border border-warning-200 bg-warning-50 p-4 text-sm text-warning-800 sm:flex-row sm:items-start sm:p-5"
                >
                  <CircleAlert
                    className="mt-0.5 h-5 w-5 shrink-0 text-warning-700"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold">
                      Historical cost data is incomplete
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-warning-800">
                      {summary.costCoverage?.unknownLines || 0} sale or return
                      line(s) do not have a reliable recorded batch cost. COGS,
                      gross profit, and net profit are therefore shown as
                      unavailable rather than estimated from current product
                      costs.
                    </p>
                  </div>
                </section>
              )}

              <section
                className="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
                aria-label="Key figures and monthly trend"
              >
                <div className="grid h-full grid-cols-1 auto-rows-fr gap-4 min-[420px]:grid-cols-2 sm:gap-5">
                  <KpiCard
                    order={0}
                    label="Total revenue"
                    value={summary.totalRevenue}
                  />
                  <KpiCard
                    order={1}
                    label="Net revenue"
                    value={summary.netRevenue}
                  />
                  <KpiCard
                    order={2}
                    label="Gross profit"
                    value={summary.grossProfit}
                    signed
                  />
                  <KpiCard
                    order={3}
                    label="Gross margin"
                    text={
                      percentOf(summary.grossProfit, summary.netRevenue) ?? "—"
                    }
                  />
                  <KpiCard
                    order={4}
                    label="Operating expenses"
                    value={summary.operatingExpenses}
                  />
                  <KpiCard
                    order={5}
                    label="Net profit / loss"
                    value={summary.netProfit}
                    signed
                  />
                </div>

                <ChartPanel
                  order={2}
                  title="Revenue and expenses by month"
                  subtitle="Monthly revenue and operating expenses, with net margin on the right axis."
                >
                  {monthlyChart.length === 0 || !hasActivity ? (
                    <ChartEmpty description="No monthly financial data for this period." />
                  ) : (
                    <ChartBox>
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart
                          data={monthlyChart}
                          margin={{ top: 4, right: 4, left: 0, bottom: 4 }}
                        >
                          <CartesianGrid
                            stroke={CHART_COLORS.grid}
                            vertical={false}
                          />
                          <XAxis
                            dataKey="month"
                            tickFormatter={formatMonth}
                            tick={axisTick}
                            axisLine={{ stroke: CHART_COLORS.grid }}
                            tickLine={false}
                            minTickGap={12}
                          />
                          <YAxis
                            yAxisId="left"
                            tickFormatter={compactCurrency}
                            tick={axisTickSmall}
                            axisLine={false}
                            tickLine={false}
                            width={isMobile ? 46 : 56}
                          />
                          <YAxis
                            yAxisId="right"
                            orientation="right"
                            tickFormatter={formatPercentTick}
                            tick={axisTickSmall}
                            axisLine={false}
                            tickLine={false}
                            width={isMobile ? 34 : 44}
                          />
                          <Tooltip
                            labelFormatter={formatMonth}
                            formatter={comboTooltip}
                            contentStyle={chartTooltipStyle}
                          />
                          <Legend
                            verticalAlign="top"
                            align="left"
                            iconType="circle"
                            iconSize={9}
                            wrapperStyle={{ fontSize: 12, paddingBottom: 8 }}
                          />
                          <Bar
                            isAnimationActive={!reducedMotion}
                            yAxisId="left"
                            dataKey="revenue"
                            name="Revenue"
                            fill={CHART_COLORS.blue}
                            maxBarSize={18}
                          />
                          <Bar
                            isAnimationActive={!reducedMotion}
                            yAxisId="left"
                            dataKey="operatingExpenses"
                            name="Expenses"
                            fill={CHART_COLORS.gold}
                            maxBarSize={18}
                          />
                          <Line
                            isAnimationActive={!reducedMotion}
                            yAxisId="right"
                            type="linear"
                            dataKey="margin"
                            name="Net margin"
                            stroke={CHART_COLORS.red}
                            strokeWidth={1.75}
                            dot={false}
                            connectNulls={false}
                          />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </ChartBox>
                  )}
                </ChartPanel>
              </section>

              {hasActivity ? (
                <section
                  className="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
                  aria-label="Profit trend and expenses"
                >
                  <ChartPanel
                    title="Net profit by month"
                    subtitle="Net profit or loss, with net margin on the right axis."
                  >
                    {monthlyChart.length === 0 ? (
                      <ChartEmpty description="No monthly profit data for this period." />
                    ) : (
                      <ChartBox>
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart
                            data={monthlyChart}
                            margin={{ top: 4, right: 4, left: 0, bottom: 4 }}
                          >
                            <CartesianGrid
                              stroke={CHART_COLORS.grid}
                              vertical={false}
                            />
                            <XAxis
                              dataKey="month"
                              tickFormatter={formatMonth}
                              tick={axisTick}
                              axisLine={{ stroke: CHART_COLORS.grid }}
                              tickLine={false}
                              minTickGap={12}
                            />
                            <YAxis
                              yAxisId="left"
                              tickFormatter={compactCurrency}
                              tick={axisTickSmall}
                              axisLine={false}
                              tickLine={false}
                              width={isMobile ? 46 : 56}
                            />
                            <YAxis
                              yAxisId="right"
                              orientation="right"
                              tickFormatter={formatPercentTick}
                              tick={axisTickSmall}
                              axisLine={false}
                              tickLine={false}
                              width={isMobile ? 34 : 44}
                            />
                            <ReferenceLine
                              yAxisId="left"
                              y={0}
                              stroke={CHART_COLORS.grey}
                            />
                            <Tooltip
                              labelFormatter={formatMonth}
                              formatter={comboTooltip}
                              contentStyle={chartTooltipStyle}
                            />
                            <Legend
                              verticalAlign="top"
                              align="left"
                              iconType="plainline"
                              iconSize={16}
                              wrapperStyle={{ fontSize: 12, paddingBottom: 8 }}
                            />
                            <Line
                              isAnimationActive={!reducedMotion}
                              yAxisId="left"
                              type="linear"
                              dataKey="netProfit"
                              name="Net profit / loss"
                              stroke={CHART_COLORS.blue}
                              strokeWidth={1.75}
                              dot={false}
                              connectNulls={false}
                            />
                            <Line
                              isAnimationActive={!reducedMotion}
                              yAxisId="right"
                              type="linear"
                              dataKey="margin"
                              name="Net margin"
                              stroke={CHART_COLORS.gold}
                              strokeWidth={1.75}
                              dot={false}
                              connectNulls={false}
                            />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </ChartBox>
                    )}
                  </ChartPanel>

                  <ChartPanel
                    order={1}
                    title="Expenses by category"
                    subtitle="Operating expenses recorded in this period."
                  >
                    {report.expensesByCategory.length === 0 ? (
                      <ChartEmpty description="No operating expenses recorded for this period." />
                    ) : (
                      <div className="flex min-w-0 flex-1 flex-col items-center gap-4 sm:flex-row">
                        <ChartBox className="h-56 w-full flex-none sm:h-60 sm:w-1/2">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                isAnimationActive={!reducedMotion}
                                data={report.expensesByCategory}
                                dataKey="value"
                                nameKey="category"
                                innerRadius="36%"
                                outerRadius="96%"
                                paddingAngle={0}
                                stroke="#fff"
                                strokeWidth={1}
                              >
                                {report.expensesByCategory.map(
                                  (item, index) => (
                                    <Cell
                                      key={item.category}
                                      fill={
                                        PIE_COLORS[index % PIE_COLORS.length]
                                      }
                                    />
                                  ),
                                )}
                              </Pie>
                              <Tooltip
                                formatter={chartTooltip}
                                contentStyle={chartTooltipStyle}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                        </ChartBox>
                        <ul
                          className="w-full min-w-0 space-y-2 sm:w-1/2"
                          aria-label="Expense categories"
                        >
                          {report.expensesByCategory.map((item, index) => (
                            <li
                              key={item.category}
                              className="flex items-center justify-between gap-3 text-xs"
                            >
                              <span className="flex min-w-0 items-center gap-2 text-neutral-700">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{
                                    backgroundColor:
                                      PIE_COLORS[index % PIE_COLORS.length],
                                  }}
                                  aria-hidden="true"
                                />
                                <span className="truncate">
                                  {item.category}
                                </span>
                              </span>
                              <span className="shrink-0 font-medium tabular-nums text-content">
                                {compactCurrency(item.value)}
                              </span>
                            </li>
                          ))}
                        </ul>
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

              <section
                className={`grid grid-cols-1 gap-4 sm:gap-5 ${hasActivity ? "xl:grid-cols-2" : ""}`}
                aria-label="Statement and breakdown"
              >
                <StatementPanel
                  summary={summary}
                  reducedMotion={reducedMotion}
                />
                {hasActivity && (
                  <ChartPanel
                    order={1}
                    title="Profit & loss breakdown"
                    subtitle="Net revenue and the cost deductions that determine profitability."
                  >
                    <ChartBox>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={report.breakdown}
                          layout="vertical"
                          margin={{
                            top: 4,
                            right: isMobile ? 8 : 16,
                            left: 0,
                            bottom: 4,
                          }}
                        >
                          <CartesianGrid
                            stroke={CHART_COLORS.grid}
                            horizontal={false}
                          />
                          <XAxis
                            type="number"
                            tickFormatter={compactCurrency}
                            tick={axisTickSmall}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            type="category"
                            dataKey="label"
                            width={isMobile ? 92 : 112}
                            tick={{ fontSize: 10, fill: CHART_COLORS.axis }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            formatter={chartTooltip}
                            contentStyle={chartTooltipStyle}
                          />
                          <Bar
                            dataKey="value"
                            name="Amount"
                            maxBarSize={22}
                            isAnimationActive={!reducedMotion}
                          >
                            {report.breakdown.map((item) => (
                              <Cell
                                key={item.label}
                                fill={
                                  item.value == null
                                    ? CHART_COLORS.grey
                                    : item.value < 0
                                      ? CHART_COLORS.red
                                      : CHART_COLORS.blue
                                }
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </ChartBox>
                  </ChartPanel>
                )}
              </section>

              <motion.section
                {...reveal(reducedMotion, 0, true)}
                className="min-w-0 overflow-hidden rounded-card border border-outline bg-surface shadow-card"
              >
                <div className="flex flex-col gap-3 border-b border-outline px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div>
                    <h2 className="text-base font-semibold leading-6 text-content">
                      Operating expenses
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-content-muted">
                      Expenses recorded from {range.dateFrom} through{" "}
                      {range.dateTo}
                      {expensesCurrent && !expensesError
                        ? ` (${expenseResult.pagination.total || 0} found).`
                        : "."}
                    </p>
                  </div>
                  <Button
                    onClick={openNewExpense}
                    className={`w-full shrink-0 sm:w-auto ${pressable}`}
                  >
                    <Plus />
                    Add expense
                  </Button>
                </div>
                <div className="grid gap-3 border-b border-outline bg-surface-muted px-4 py-4 max-sm:hidden sm:grid-cols-[minmax(200px,1fr)_minmax(180px,240px)] sm:gap-4 sm:px-5">
                  <label className="relative">
                    <span className="sr-only">Search expenses</span>
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
                      aria-hidden="true"
                    />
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
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {expensesError ? (
                  <div className="px-4 py-4 sm:px-5">
                    <ErrorState
                      message={expensesError}
                      onRetry={() =>
                        setExpenseRefreshKey((current) => current + 1)
                      }
                    />
                  </div>
                ) : expensesLoading ? (
                  <div
                    className="px-4 py-4 sm:px-5"
                    aria-label="Loading expenses"
                  >
                    <div className="hidden lg:block">
                      <TableSkeleton rows={4} columns={6} />
                    </div>
                    <div className="lg:hidden">
                      <LoadingState label="Loading expenses..." />
                    </div>
                  </div>
                ) : expenses.length === 0 ? (
                  <div className="px-4 py-4 sm:px-5">
                    <EmptyState
                      icon={Wallet}
                      title="No expenses found"
                      description="Add an operating expense or adjust the search and category filters."
                      action={
                        <Button onClick={openNewExpense}>
                          <Plus />
                          Add expense
                        </Button>
                      }
                    />
                  </div>
                ) : (
                  <div data-pagination-scope>
                    <div className="space-y-3 px-4 py-4 sm:px-5 lg:hidden">
                      {expenses.map((expense, index) => (
                        <motion.article
                          key={expense._id}
                          {...reveal(reducedMotion, Math.min(index, 5), true)}
                          className="sm-mobile-card min-w-0 p-4! [overflow-wrap:anywhere] sm:p-5!"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                            <p className="min-w-0 flex-1 basis-20 font-semibold leading-6 text-content">
                              {expense.title}
                            </p>
                            <p className="ml-auto font-bold leading-6 tabular-nums text-content">
                              {formatCurrency(expense.amount)}
                            </p>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                            <CategoryChip>{expense.category}</CategoryChip>
                            <span className="text-xs text-content-muted">
                              {formatExpenseDate(expense.expenseDate)}
                            </span>
                          </div>
                          <div className="mt-4 flex flex-col gap-3 border-t border-outline pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                            {(expense.paidTo || expense.description) && (
                              <p className="min-w-0 text-xs leading-5 text-content-muted">
                                {[expense.paidTo, expense.description]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            )}
                            <div className="ml-auto flex shrink-0 items-center gap-3">
                              <button
                                type="button"
                                className={`sm-icon-btn inline-flex h-10! w-10! items-center justify-center ${iconPressable}`}
                                aria-label={`Edit ${expense.title}`}
                                onClick={() => openEditExpense(expense)}
                              >
                                <Pencil
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              </button>
                              <button
                                type="button"
                                className={`sm-icon-btn inline-flex h-10! w-10! items-center justify-center text-danger-700 hover:border-danger-200 hover:bg-danger-50 ${iconPressable}`}
                                aria-label={`Delete ${expense.title}`}
                                onClick={() => {
                                  setDeleteError("");
                                  setDeletingExpense(expense);
                                }}
                              >
                                <Trash2
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              </button>
                            </div>
                          </div>
                        </motion.article>
                      ))}
                    </div>

                    <div className="profit-loss-scroll hidden overflow-x-auto lg:block">
                      <table className="sm-table w-full min-w-[780px] table-fixed [&_th]:whitespace-nowrap [&_th]:align-middle [&_td]:align-middle">
                        <colgroup>
                          <col />
                          <col className="w-36" />
                          <col className="w-28" />
                          <col className="w-28" />
                          <col className="w-32" />
                          <col className="w-28" />
                        </colgroup>
                        <thead>
                          <tr>
                            <th className="text-left">Expense</th>
                            <th className="text-left">Category</th>
                            <th className="text-left">Date</th>
                            <th className="text-right">Amount</th>
                            <th className="text-left">Paid to</th>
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
                  <div className="border-t border-outline px-4 py-4 sm:px-5">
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
              </motion.section>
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
          <div className="fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[60] sm:inset-x-auto sm:right-4 sm:max-w-sm">
            <NoticeBanner
              tone="error"
              message={deleteError}
              onDismiss={() => setDeleteError("")}
            />
          </div>
        )}
      </PageTransition>
      {createPortal(
        <AnimatePresence>
          {filterSheetOpen && (
            <MobileFilterSheet
              key="filter-sheet"
              values={{
                ...range,
                financialYear,
                search: expenseSearch,
                category: expenseCategory,
              }}
              fiscalYearOptions={fiscalYearOptions}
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
