import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  ChartNoAxesCombined,
  IndianRupee,
  Package,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  UserCog,
  Warehouse
} from "lucide-react";
import {
  getInventoryOverview,
  getLowStockProducts
} from "../../api/inventory.api";
import {
  getSalesAnalytics,
  getSalesAnalyticsTrends
} from "../../api/sales.api";
import { PageTransition } from "../../components/motion/PageTransition";
import { PageHeader } from "../../components/common/PageHeader";
import { Badge } from "../../components/common/Badge";
import { LazySalesTrendChart } from "../../components/analytics/LazySalesTrendChart";
import { DashboardStatCard } from "../../components/dashboard/DashboardStatCard";
import {
  NearExpiryCard,
  SectionHeading
} from "../../components/dashboard/DashboardSectionPrimitives";
import { LowStockOverview } from "../../components/dashboard/LowStockOverview";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { DashboardSkeleton } from "../../components/common/LoadingState";
import { useAuthStore } from "../../store/useAuthStore";
import { formatCurrency } from "../../utils/formatCurrency";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const SALES_SYNC_EVENTS = Object.freeze([
  DASHBOARD_EVENTS.SALES_CHANGED,
  DASHBOARD_EVENTS.SALES_RETURNS_CHANGED
]);
const INVENTORY_SYNC_EVENTS = Object.freeze([
  DASHBOARD_EVENTS.INVENTORY_CHANGED,
  DASHBOARD_EVENTS.PRODUCTS_CHANGED,
  DASHBOARD_EVENTS.CATEGORIES_CHANGED
]);

const getLast30Days = () => {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 29);
  const toDateString = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };
  return { dateFrom: toDateString(start), dateTo: toDateString(end) };
};

const QUICK_SHORTCUTS = [
  { to: "/pos", label: "POS Terminal", icon: ShoppingCart },
  { to: "/analytics", label: "Sales Analytics", icon: ChartNoAxesCombined },
  { to: "/purchases", label: "Purchases & GRN", icon: ShoppingBag },
  { to: "/stock-valuation", label: "Stock Valuation", icon: Warehouse },
  { to: "/employees", label: "Employee Requests", icon: UserCog }
];

const formatBannerDate = () =>
  new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(new Date());

export const AdminDashboardPage = () => {
  const user = useAuthStore((state) => state.user);
  const [inventoryStats, setInventoryStats] = useState(null);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [loadingInventory, setLoadingInventory] = useState(true);
  const [inventoryError, setInventoryError] = useState("");
  const [salesResult, setSalesResult] = useState({
    summary: null,
    trends: [],
    loading: true,
    error: ""
  });
  const activeRef = useRef(false);
  const inventoryRequestRef = useRef(null);
  const salesRequestRef = useRef(null);

  const refreshInventoryData = useCallback(() => {
    if (inventoryRequestRef.current) return inventoryRequestRef.current;

    const request = (async () => {
      try {
        const [overviewRes, lowStockRes] = await Promise.all([
          getInventoryOverview(),
          getLowStockProducts({ includeOutOfStock: "true", limit: 5 })
        ]);
        if (!activeRef.current) return;
        setInventoryStats(overviewRes.data?.overview || null);
        setLowStockItems(lowStockRes.data?.products || []);
      } catch (error) {
        if (activeRef.current) {
          setInventoryError(error.message || "Unable to load inventory alerts.");
        }
      } finally {
        if (activeRef.current) setLoadingInventory(false);
      }
    })();
    inventoryRequestRef.current = request;
    request.then(() => {
      if (inventoryRequestRef.current === request) {
        inventoryRequestRef.current = null;
      }
    });
    return request;
  }, []);

  const refreshSalesData = useCallback(() => {
    if (salesRequestRef.current) return salesRequestRef.current;

    const request = (async () => {
      const range = getLast30Days();
      try {
        const [summaryResponse, trendsResponse] = await Promise.all([
          getSalesAnalytics(range),
          getSalesAnalyticsTrends({ ...range, granularity: "daily" })
        ]);
        if (activeRef.current) {
          setSalesResult({
            summary: summaryResponse.data.summary || null,
            trends: (trendsResponse.data.trends || []).map((bucket) => ({
              ...bucket,
              revenue: bucket.netRevenue ?? bucket.revenue
            })),
            loading: false,
            error: ""
          });
        }
      } catch (error) {
        if (activeRef.current) {
          setSalesResult({
            summary: null,
            trends: [],
            loading: false,
            error: error.message || "Unable to load sales overview."
          });
        }
      }
    })();
    salesRequestRef.current = request;
    request.then(() => {
      if (salesRequestRef.current === request) {
        salesRequestRef.current = null;
      }
    });
    return request;
  }, []);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  useDashboardSync(SALES_SYNC_EVENTS, refreshSalesData);
  useDashboardSync(INVENTORY_SYNC_EVENTS, refreshInventoryData);

  useEffect(() => {
    void refreshInventoryData();
    void refreshSalesData();
  }, [refreshInventoryData, refreshSalesData]);

  const lowAndOutCount = inventoryStats
    ? inventoryStats.lowStockCount + inventoryStats.outOfStockCount
    : 0;
  const salesSummary = salesResult.summary;
  const retryDashboardData = () => {
    setLoadingInventory(true);
    setInventoryError("");
    setSalesResult((current) => ({ ...current, loading: true, error: "" }));
    void refreshInventoryData();
    void refreshSalesData();
  };

  const primarySalesMetrics = salesSummary
    ? [
        {
          title: "Net Sales",
          value: formatCurrency(salesSummary.netSales),
          subtitle: "Gross sales less returns",
          icon: TrendingUp,
          tone: "success",
          featured: true
        },
        {
          title: "Gross Sales",
          value: formatCurrency(salesSummary.grossSales),
          subtitle: "Completed sales before returns",
          icon: IndianRupee,
          tone: "primary"
        },
        {
          title: "Completed Sales",
          value: String(salesSummary.totalSales),
          subtitle: "Completed transactions",
          icon: Receipt,
          tone: "primary"
        },
        {
          title: "Average Sale",
          value: formatCurrency(salesSummary.averageSaleValue),
          subtitle: "Per completed sale",
          icon: ShoppingCart,
          tone: "violet"
        }
      ]
    : [];

  const secondarySalesMetrics = salesSummary
    ? [
        {
          title: "Sales Returns",
          value: formatCurrency(salesSummary.salesReturns),
          subtitle: "Accepted return amounts",
          icon: IndianRupee,
          tone: "warning"
        },
        {
          title: "Pending Manual Refunds",
          value: formatCurrency(salesSummary.pendingRefundTotal),
          subtitle: "Tracked separately; not deducted again",
          icon: IndianRupee,
          tone: "neutral"
        },
        {
          title: "Discounts",
          value: formatCurrency(salesSummary.totalDiscounts),
          subtitle: "Saved discounts on completed sales",
          icon: Receipt,
          tone: "warning"
        },
        {
          title: "Tax Collected",
          value: formatCurrency(salesSummary.totalTax),
          subtitle: "Saved sale tax totals",
          icon: IndianRupee,
          tone: "success"
        }
      ]
    : [];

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
              title="Admin Dashboard"
              subtitle={`Welcome back, ${user?.name || "Admin"}. Review your store's recent sales and inventory health.`}
              className="mb-0"
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">{formatBannerDate()}</Badge>
                  <Badge tone="success" dot>
                    Live Store Data
                  </Badge>
                  <Link
                    to="/pos"
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-b from-primary-600 to-primary-700 px-4 text-xs font-semibold text-white shadow-[0_1px_2px_rgb(67_56_202_/_0.25),0_6px_14px_-4px_rgb(79_70_229_/_0.45)] ring-1 ring-inset ring-white/15 transition-all hover:from-primary-500 hover:to-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 sm:text-sm"
                  >
                    <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                    Open POS
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              }
            />

            <div className="no-scrollbar mt-4 flex items-center gap-2 overflow-x-auto border-t border-outline/70 pt-4">
              <span className="shrink-0 pr-1 text-[10px] font-bold uppercase tracking-[0.1em] text-neutral-400">
                Quick Access
              </span>
              {QUICK_SHORTCUTS.map(({ to, label, icon: Icon }) => (
                <Link
                  key={to}
                  to={to}
                  className="group inline-flex min-h-9 shrink-0 items-center gap-2 rounded-xl border border-outline bg-surface/90 px-3 py-1.5 text-xs font-semibold text-neutral-700 shadow-xs transition-all hover:-translate-y-px hover:border-primary-200 hover:bg-primary-50/70 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 whitespace-nowrap"
                >
                  <Icon className="h-3.5 w-3.5 text-primary-600 transition-transform group-hover:scale-110 shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-[120px] sm:max-w-none">{label}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="sales-performance-title" className="space-y-4">
          <SectionHeading
            id="sales-performance-title"
            title="Sales performance"
            description="Saved sales, returns, refunds, and tax for the last 30 days."
            badge={<Badge tone="info" dot>Last 30 days</Badge>}
          />

          {salesResult.error ? (
            <ErrorState message={salesResult.error} onRetry={retryDashboardData} />
          ) : salesResult.loading ? (
            <DashboardSkeleton cards={4} />
          ) : !salesSummary ? (
            <EmptyState
              title="Sales summary unavailable"
              description="There is no sales summary to display for this period."
            />
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {primarySalesMetrics.map((metric, idx) => (
                  <DashboardStatCard key={metric.title} {...metric} delay={idx * 0.035} />
                ))}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {secondarySalesMetrics.map((metric, idx) => (
                  <DashboardStatCard key={metric.title} {...metric} delay={0.12 + idx * 0.03} />
                ))}
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="inventory-health-title" className="space-y-4">
          <SectionHeading
            id="inventory-health-title"
            title="Revenue trend & inventory health"
            description="Daily net sales velocity alongside live stock availability and expiry alerts."
            badge={<Badge tone="info" dot>Live inventory</Badge>}
          />

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-8">
              {salesResult.error ? (
                <ErrorState message={salesResult.error} onRetry={retryDashboardData} />
              ) : salesResult.loading ? (
                <div className="sm-shimmer h-[22rem] rounded-card border border-outline shadow-card" />
              ) : (
                <LazySalesTrendChart
                  data={salesResult.trends}
                  granularity="daily"
                  title="Daily net sales overview"
                  revenueLabel="Net sales"
                />
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-3 xl:col-span-4">
              {inventoryError ? (
                <ErrorState message={inventoryError} onRetry={retryDashboardData} />
              ) : loadingInventory ? (
                <div className="space-y-3">
                  <div className="sm-shimmer h-28 rounded-card border border-outline shadow-card" />
                  <div className="sm-shimmer h-28 rounded-card border border-outline shadow-card" />
                  <div className="sm-shimmer h-36 rounded-card border border-outline shadow-card" />
                </div>
              ) : !inventoryStats ? (
                <EmptyState
                  title="Inventory overview unavailable"
                  description="There is no inventory summary to display."
                />
              ) : (
                <>
                  <DashboardStatCard
                    title="Total Products"
                    value={String(inventoryStats.totalProducts)}
                    subtitle={`${inventoryStats.totalStockUnits ?? 0} total units`}
                    icon={Package}
                    tone="success"
                    delay={0}
                  />
                  <DashboardStatCard
                    title="Low / Out of Stock"
                    value={String(lowAndOutCount)}
                    subtitle={`${inventoryStats.outOfStockCount} out of stock; needs attention`}
                    icon={AlertTriangle}
                    tone={lowAndOutCount > 0 ? "warning" : "success"}
                    delay={0.04}
                  />
                  <NearExpiryCard count={String(inventoryStats.expiringSoonCount ?? 0)} />
                </>
              )}
            </div>
          </div>

          {!inventoryError && !loadingInventory && inventoryStats && (
            <LowStockOverview items={lowStockItems} />
          )}
        </section>
      </div>
    </PageTransition>
  );
};
