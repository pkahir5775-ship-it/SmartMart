import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Clock,
  IndianRupee,
  Package,
  PauseCircle,
  Receipt,
  RotateCcw,
  ShoppingCart
} from "lucide-react";
import { getHeldBills } from "../../api/heldBills.api";
import { getInventoryOverview } from "../../api/inventory.api";
import { getSales } from "../../api/sales.api";
import { getSalesReturns } from "../../api/salesReturns.api";
import { PageTransition } from "../../components/motion/PageTransition";
import { PageHeader } from "../../components/common/PageHeader";
import { Badge } from "../../components/common/Badge";
import { DashboardStatCard } from "../../components/dashboard/DashboardStatCard";
import { SectionHeading } from "../../components/dashboard/DashboardSectionPrimitives";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { DashboardSkeleton, LoadingState } from "../../components/common/LoadingState";
import { useAuthStore } from "../../store/useAuthStore";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDateTime } from "../../utils/formatDateTime";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const getTodayDateString = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatBannerDate = () =>
  new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(new Date());

const ICON_TONES = {
  primary: "bg-gradient-to-br from-primary-50 to-primary-200/80 text-primary-700 ring-1 ring-inset ring-primary-200/70",
  success: "bg-gradient-to-br from-success-50 to-success-200/80 text-success-700 ring-1 ring-inset ring-success-200/70",
  warning: "bg-gradient-to-br from-warning-50 to-warning-200/80 text-warning-700 ring-1 ring-inset ring-warning-200/70",
  neutral: "bg-gradient-to-br from-neutral-100 to-neutral-200 text-neutral-700 ring-1 ring-inset ring-neutral-200/80"
};

const COUNTER_SHORTCUTS = [
  {
    to: "/pos",
    title: "POS Billing Terminal",
    description: "Scan barcodes, build cart, apply coupons, and issue GST invoices.",
    icon: ShoppingCart,
    tone: "primary"
  },
  {
    to: "/sales",
    title: "Sales & Receipts",
    description: "Look up completed bills, download PDFs, or print customer receipts.",
    icon: Receipt,
    tone: "success"
  },
  {
    to: "/returns/new",
    title: "New Sales Return",
    description: "Search an original invoice and process eligible product returns.",
    icon: RotateCcw,
    tone: "warning"
  },
  {
    to: "/returns",
    title: "Return History",
    description: "Review recorded returns, restocked items, and refund tracking.",
    icon: Clock,
    tone: "neutral"
  }
];

export const CashierDashboardPage = () => {
  const reducedMotion = useReducedMotion();
  const user = useAuthStore((state) => state.user);
  const [salesRefreshKey, setSalesRefreshKey] = useState(0);
  const [returnsRefreshKey, setReturnsRefreshKey] = useState(0);
  const [heldBillsRefreshKey, setHeldBillsRefreshKey] = useState(0);
  const [inventoryRefreshKey, setInventoryRefreshKey] = useState(0);
  const initialRequestsRef = useRef(
    new Set(["sales", "returns", "heldBills", "inventory"]),
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dashboardData, setDashboardData] = useState({
    todaySalesCount: 0,
    todaySalesAmount: 0,
    recentSales: [],
    heldBills: [],
    todayReturnsCount: 0,
    todayRefundAmount: 0,
    catalogSummary: null
  });

  const finishInitialRequest = useCallback((name) => {
    const pending = initialRequestsRef.current;
    if (pending.delete(name) && pending.size === 0) setLoading(false);
  }, []);
  const refreshSales = useCallback(
    () => setSalesRefreshKey((current) => current + 1),
    [],
  );
  const refreshReturns = useCallback(
    () => setReturnsRefreshKey((current) => current + 1),
    [],
  );
  const refreshHeldBills = useCallback(
    () => setHeldBillsRefreshKey((current) => current + 1),
    [],
  );
  const refreshInventory = useCallback(
    () => setInventoryRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.SALES_CHANGED, DASHBOARD_EVENTS.SALES_RETURNS_CHANGED],
    refreshSales,
  );
  useDashboardSync([DASHBOARD_EVENTS.SALES_RETURNS_CHANGED], refreshReturns);
  useDashboardSync([DASHBOARD_EVENTS.HELD_BILLS_CHANGED], refreshHeldBills);
  useDashboardSync(
    [DASHBOARD_EVENTS.INVENTORY_CHANGED, DASHBOARD_EVENTS.PRODUCTS_CHANGED],
    refreshInventory,
  );

  useEffect(() => {
    let active = true;
    const today = getTodayDateString();

    Promise.all([
      getSales({ dateFrom: today, dateTo: today, page: 1, limit: 100 }),
      getSales({ page: 1, limit: 6 })
    ])
      .then(([todaySalesRes, recentSalesRes]) => {
        if (!active) return;
        const todaySales = todaySalesRes.data?.sales || [];
        setDashboardData((current) => ({
          ...current,
          todaySalesCount:
            todaySalesRes.data?.pagination?.total ?? todaySales.length,
          todaySalesAmount: todaySales.reduce(
            (sum, sale) => sum + (Number(sale.totalAmount) || 0),
            0
          ),
          recentSales: recentSalesRes.data?.sales || []
        }));
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message || "Unable to load counter overview.");
        }
      })
      .finally(() => {
        if (active) finishInitialRequest("sales");
      });

    return () => {
      active = false;
    };
  }, [finishInitialRequest, salesRefreshKey]);

  useEffect(() => {
    let active = true;
    const today = getTodayDateString();
    getSalesReturns({ dateFrom: today, dateTo: today, page: 1, limit: 50 })
      .then((response) => {
        if (!active) return;
        const returns = response.data?.returns || [];
        setDashboardData((current) => ({
          ...current,
          todayReturnsCount:
            response.data?.pagination?.total ?? returns.length,
          todayRefundAmount: returns.reduce(
            (sum, item) => sum + (Number(item.refundAmount) || 0),
            0
          )
        }));
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message || "Unable to load return overview.");
        }
      })
      .finally(() => {
        if (active) finishInitialRequest("returns");
      });
    return () => {
      active = false;
    };
  }, [finishInitialRequest, returnsRefreshKey]);

  useEffect(() => {
    let active = true;
    getHeldBills()
      .then((response) => {
        if (active) {
          setDashboardData((current) => ({
            ...current,
            heldBills: response.data?.heldBills || []
          }));
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message || "Unable to load held bills.");
        }
      })
      .finally(() => {
        if (active) finishInitialRequest("heldBills");
      });
    return () => {
      active = false;
    };
  }, [finishInitialRequest, heldBillsRefreshKey]);

  useEffect(() => {
    let active = true;
    getInventoryOverview()
      .then((response) => {
        if (active) {
          setDashboardData((current) => ({
            ...current,
            catalogSummary: response.data?.overview || null
          }));
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message || "Unable to load inventory overview.");
        }
      })
      .finally(() => {
        if (active) finishInitialRequest("inventory");
      });
    return () => {
      active = false;
    };
  }, [finishInitialRequest, inventoryRefreshKey]);

  const retry = () => {
    setLoading(true);
    setError("");
    initialRequestsRef.current = new Set([
      "sales",
      "returns",
      "heldBills",
      "inventory"
    ]);
    setSalesRefreshKey((current) => current + 1);
    setReturnsRefreshKey((current) => current + 1);
    setHeldBillsRefreshKey((current) => current + 1);
    setInventoryRefreshKey((current) => current + 1);
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-[1440px] space-y-5 sm:space-y-6">
        <section className="sm-surface-banner p-4 sm:p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-primary-100/50 blur-3xl"
          />
          <div className="relative">
            <PageHeader
              title="Cashier Dashboard"
              subtitle={`Welcome back, ${user?.name || "Cashier"}. Manage POS billing, held bills, receipts, and customer returns.`}
              className="mb-0"
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">{formatBannerDate()}</Badge>
                  <Badge tone="success" dot>
                    Counter Ready
                  </Badge>
                  <Link
                    to="/pos"
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-b from-primary-600 to-primary-700 px-4 text-xs font-semibold text-white shadow-[0_1px_2px_rgb(67_56_202_/_0.25),0_6px_14px_-4px_rgb(79_70_229_/_0.45)] ring-1 ring-inset ring-white/15 transition-all hover:from-primary-500 hover:to-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 sm:text-sm"
                  >
                    <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                    Open POS Terminal
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              }
            />
          </div>
        </section>

        <section aria-labelledby="cashier-metrics-title" className="space-y-4">
          <SectionHeading
            id="cashier-metrics-title"
            title="Today's counter activity"
            description="Live bills, held carts, returns, and product availability."
            badge={<Badge tone="info" dot>Today</Badge>}
          />

          {error ? (
            <ErrorState message={error} onRetry={retry} />
          ) : loading ? (
            <DashboardSkeleton cards={4} />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <DashboardStatCard
                title="Today's Bills"
                value={String(dashboardData.todaySalesCount)}
                subtitle={`${formatCurrency(dashboardData.todaySalesAmount)} billed today`}
                icon={IndianRupee}
                tone="primary"
                featured
                delay={0}
              />
              <DashboardStatCard
                title="Held Bills"
                value={String(dashboardData.heldBills.length)}
                subtitle={
                  dashboardData.heldBills.length > 0
                    ? "Waiting at POS counter to resume"
                    : "No bills currently on hold"
                }
                icon={PauseCircle}
                tone={dashboardData.heldBills.length > 0 ? "warning" : "neutral"}
                delay={0.04}
              />
              <DashboardStatCard
                title="Today's Returns"
                value={String(dashboardData.todayReturnsCount)}
                subtitle={`${formatCurrency(dashboardData.todayRefundAmount)} refund value`}
                icon={RotateCcw}
                tone={dashboardData.todayReturnsCount > 0 ? "warning" : "success"}
                delay={0.08}
              />
              <DashboardStatCard
                title="Active Catalog SKUs"
                value={String(dashboardData.catalogSummary?.totalProducts ?? 0)}
                subtitle={`${dashboardData.catalogSummary?.totalStockUnits ?? 0} sellable units in store`}
                icon={Package}
                tone="success"
                delay={0.12}
              />
            </div>
          )}
        </section>

        <section aria-labelledby="cashier-shortcuts-title" className="space-y-4">
          <SectionHeading
            id="cashier-shortcuts-title"
            title="Quick counter actions"
            description="Jump directly into your authorized billing and receipt workflows."
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {COUNTER_SHORTCUTS.map(({ to, title, description, icon: Icon, tone }, idx) => (
              <motion.div
                key={to}
                initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: reducedMotion ? 0 : 0.22,
                  delay: reducedMotion ? 0 : 0.04 * idx,
                  ease: [0.22, 1, 0.36, 1]
                }}
              >
                <Link
                  to={to}
                  className="group flex h-full min-w-0 flex-col justify-between rounded-card border border-outline bg-surface p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-[var(--shadow-card-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  <div>
                    <span
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${
                        ICON_TONES[tone] || ICON_TONES.primary
                      }`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="mt-3.5 text-sm font-bold tracking-[-0.01em] text-content transition-colors group-hover:text-primary-700">
                      {title}
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-content-muted">
                      {description}
                    </p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1 border-t border-neutral-100 pt-3 text-xs font-semibold text-primary-700">
                    Open Workflow
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1" aria-hidden="true" />
                  </span>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        <section
          aria-label="Recent bills and held carts"
          className="grid grid-cols-1 gap-5 lg:grid-cols-12"
        >
          <div className="flex flex-col rounded-card border border-outline bg-surface shadow-card lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline/80 px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <h2 className="text-base font-bold tracking-[-0.015em] text-content">
                  Recent completed sales
                </h2>
                <p className="mt-0.5 text-xs text-content-muted">
                  Latest receipts saved at checkout.
                </p>
              </div>
              <Link
                to="/sales"
                className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-control border border-outline bg-surface px-3 text-xs font-semibold text-primary-700 transition-colors hover:border-primary-200 hover:bg-primary-50"
              >
                All Sales
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {loading ? (
              <LoadingState label="Loading recent sales..." />
            ) : dashboardData.recentSales.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No completed sales yet"
                  description="Completed counter bills will appear here."
                  action={
                    <Link
                      to="/pos"
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-control bg-primary-600 px-3.5 text-xs font-semibold text-white hover:bg-primary-700"
                    >
                      Start Billing
                    </Link>
                  }
                />
              </div>
            ) : (
              <>
                <div className="no-scrollbar hidden overflow-x-auto sm:block">
                  <table className="sm-table">
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>Customer</th>
                        <th>Time</th>
                        <th className="text-right">Total</th>
                        <th className="text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboardData.recentSales.map((sale) => (
                        <tr key={sale._id}>
                          <td className="font-mono text-xs font-semibold text-content">
                            {sale.saleNumber}
                          </td>
                          <td className="text-neutral-700">
                            {sale.customerName || "Walk-in Customer"}
                          </td>
                          <td className="whitespace-nowrap text-xs text-content-muted">
                            {formatDateTime(sale.saleDate)}
                          </td>
                          <td className="text-right font-semibold text-content tabular-nums">
                            {formatCurrency(sale.totalAmount)}
                          </td>
                          <td className="text-right">
                            <Link
                              to={`/sales/${sale._id}`}
                              className="inline-flex min-h-8 items-center rounded-control px-2.5 text-xs font-semibold text-primary-700 hover:bg-primary-50"
                            >
                              View
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-neutral-100 sm:hidden">
                  {dashboardData.recentSales.map((sale) => (
                    <Link
                      key={sale._id}
                      to={`/sales/${sale._id}`}
                      className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-neutral-50"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-content">
                          {sale.saleNumber}
                        </p>
                        <p className="mt-0.5 truncate text-sm text-neutral-700">
                          {sale.customerName || "Walk-in Customer"}
                        </p>
                        <p className="mt-0.5 text-xs text-content-muted">
                          {formatDateTime(sale.saleDate)}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-content tabular-nums">
                        {formatCurrency(sale.totalAmount)}
                      </span>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="flex flex-col rounded-card border border-outline bg-surface shadow-card lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline/80 px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <h2 className="text-base font-bold tracking-[-0.015em] text-content">
                  Held bills queue
                </h2>
                <p className="mt-0.5 text-xs text-content-muted">
                  Paused customer carts ready in POS.
                </p>
              </div>
              <Badge tone={dashboardData.heldBills.length > 0 ? "warning" : "neutral"} dot={dashboardData.heldBills.length > 0}>
                {dashboardData.heldBills.length} held
              </Badge>
            </div>

            {loading ? (
              <LoadingState label="Checking held bills..." />
            ) : dashboardData.heldBills.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={PauseCircle}
                  title="No bills on hold"
                  description="Use Hold Bill in the POS terminal to pause a customer cart."
                />
              </div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {dashboardData.heldBills.slice(0, 6).map((bill) => {
                  const itemCount = Array.isArray(bill.items)
                    ? bill.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
                    : 0;
                  return (
                    <div
                      key={bill._id}
                      className="flex flex-wrap items-center justify-between gap-2.5 p-4 transition-colors hover:bg-neutral-50 sm:flex-nowrap sm:gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-content">
                          {bill.holdNumber}
                        </p>
                        <p className="mt-0.5 text-xs text-content-muted">
                          {itemCount} {itemCount === 1 ? "item" : "items"}
                          {bill.note ? ` · ${bill.note}` : ""}
                        </p>
                      </div>
                      <Link
                        to="/pos"
                        className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-control border border-outline bg-surface px-3 text-xs font-semibold text-primary-700 transition-colors hover:border-primary-200 hover:bg-primary-50"
                      >
                        Resume in POS
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </PageTransition>
  );
};
