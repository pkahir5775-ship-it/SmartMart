import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ChartNoAxesCombined,
  IndianRupee,
  Package,
  Receipt,
  Scale,
  ShoppingCart,
  UserCog,
  Wallet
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
import { SalesTrendChart } from "../../components/analytics/SalesTrendChart";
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
  { to: "/purchases", label: "Purchases & GRN", icon: Wallet },
  { to: "/stock-valuation", label: "Stock Valuation", icon: Scale },
  { to: "/employees", label: "Employee Requests", icon: UserCog }
];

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

  const salesMetrics = salesSummary
    ? [
        {
          title: "Gross Sales",
          value: formatCurrency(salesSummary.grossSales),
          subtitle: "Completed sales before returns",
          icon: IndianRupee,
          tone: "primary"
        },
        {
          title: "Net Sales",
          value: formatCurrency(salesSummary.netSales),
          subtitle: "Gross sales less returns",
          icon: IndianRupee,
          tone: "success"
        },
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
          tone: "primary"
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
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <section
          className="rounded-panel border border-outline bg-surface p-4 shadow-card sm:p-6"
        >
          <PageHeader
            title="Admin Dashboard"
            subtitle={`Welcome back, ${user?.name || "Admin"}. Review your store's recent sales and inventory health.`}
            className="mb-0"
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">Last 30 days</Badge>
                <Badge tone="success">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-success-600" aria-hidden="true" />
                    Live Store Data
                  </span>
                </Badge>
              </div>
            }
          />

          <div className="mt-4 flex flex-wrap gap-2 border-t border-neutral-100 pt-4">
            {QUICK_SHORTCUTS.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                className="inline-flex min-h-9 items-center gap-2 rounded-control border border-outline bg-surface-muted px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:border-primary-200 hover:bg-primary-50/70 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                <Icon className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                {label}
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="sales-performance-title" className="space-y-4">
          <SectionHeading
            id="sales-performance-title"
            title="Sales performance"
            description="Saved sales, returns, refunds, and tax for the last 30 days."
            badge={<Badge tone="info">Last 30 days</Badge>}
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
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {salesMetrics.map((metric, idx) => (
                  <DashboardStatCard key={metric.title} {...metric} delay={idx * 0.03} />
                ))}
              </div>
              <SalesTrendChart
                data={salesResult.trends}
                granularity="daily"
                title="Daily net sales overview"
                revenueLabel="Net sales"
              />
            </>
          )}
        </section>

        <section aria-labelledby="inventory-health-title" className="space-y-4">
          <SectionHeading
            id="inventory-health-title"
            title="Inventory health"
            description="Current product availability and stock alerts."
            badge={<Badge tone="info">Live inventory</Badge>}
          />

          {inventoryError ? (
            <ErrorState message={inventoryError} onRetry={retryDashboardData} />
          ) : loadingInventory ? (
            <DashboardSkeleton cards={3} />
          ) : !inventoryStats ? (
            <EmptyState
              title="Inventory overview unavailable"
              description="There is no inventory summary to display."
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
              </div>

              <LowStockOverview items={lowStockItems} />
            </>
          )}
        </section>
      </div>
    </PageTransition>
  );
};
