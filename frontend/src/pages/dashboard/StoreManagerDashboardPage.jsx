import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CalendarClock,
  IndianRupee,
  Package,
  Receipt,
  Scale,
  ShoppingCart,
  Wallet
} from "lucide-react";
import {
  getInventoryOverview,
  getLowStockProducts
} from "../../api/inventory.api";
import { getPurchaseOrders } from "../../api/purchase.api";
import {
  getSalesAnalytics,
  getSalesAnalyticsTrends
} from "../../api/sales.api";
import { PageTransition } from "../../components/motion/PageTransition";
import { PageHeader } from "../../components/common/PageHeader";
import { Badge } from "../../components/common/Badge";
import { SalesTrendChart } from "../../components/analytics/SalesTrendChart";
import { LowStockOverview } from "../../components/dashboard/LowStockOverview";
import { PoStatusBadge } from "../../components/purchases/PoStatusBadge";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { DashboardSkeleton, LoadingState } from "../../components/common/LoadingState";
import { useAuthStore } from "../../store/useAuthStore";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDate } from "../../utils/formatDate";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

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

const ICON_TONES = {
  primary: "bg-primary-50 text-primary-700 ring-1 ring-primary-100",
  success: "bg-success-50 text-success-700 ring-1 ring-success-200/70",
  warning: "bg-warning-50 text-warning-700 ring-1 ring-warning-200/70",
  danger: "bg-danger-50 text-danger-700 ring-1 ring-danger-200/70",
  neutral: "bg-neutral-100 text-neutral-700 ring-1 ring-neutral-200/70"
};

const MANAGER_SHORTCUTS = [
  { to: "/pos", label: "POS Terminal", icon: ShoppingCart },
  { to: "/inventory", label: "Inventory & Batches", icon: Boxes },
  { to: "/purchases", label: "Purchases & GRN", icon: Wallet },
  { to: "/stock-valuation", label: "Stock Valuation", icon: Scale },
  { to: "/gst-report", label: "GST Report", icon: Receipt }
];

const MetricCard = ({ title, value, subtitle, icon: Icon, tone = "primary", delay = 0 }) => {
  const reducedMotion = useReducedMotion();

  return (
    <motion.article
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reducedMotion ? 0 : 0.22,
        delay: reducedMotion ? 0 : delay,
        ease: [0.22, 1, 0.36, 1]
      }}
      whileHover={reducedMotion ? undefined : { y: -2 }}
      className="flex h-full min-w-0 flex-col justify-between rounded-card border border-outline bg-surface p-4 shadow-card transition-shadow duration-150 hover:border-primary-200/80 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-content-muted">
            {title}
          </h3>
          <p className="mt-2 break-words text-xl font-semibold tracking-tight text-content tabular-nums sm:text-2xl">
            {value}
          </p>
        </div>
        {Icon && (
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-control ${
              ICON_TONES[tone] || ICON_TONES.primary
            }`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
      </div>
      {subtitle && (
        <p className="mt-2.5 text-xs leading-5 text-content-muted">{subtitle}</p>
      )}
    </motion.article>
  );
};

const SectionHeading = ({ id, title, description, badge }) => (
  <div className="flex flex-wrap items-start justify-between gap-3">
    <div>
      <h2 id={id} className="text-base font-semibold text-content">{title}</h2>
      {description && (
        <p className="mt-0.5 text-xs leading-5 text-content-muted">{description}</p>
      )}
    </div>
    {badge}
  </div>
);

const NearExpiryCard = ({ count }) => (
  <Link
    to="/inventory?filter=near-expiry"
    aria-label="View all near-expiry batches"
    className="group block min-w-0 rounded-card focus:outline-none focus-visible:ring-2 focus-visible:ring-warning-700 focus-visible:ring-offset-2"
  >
    <div className="flex h-full min-h-32 flex-col justify-between rounded-card border border-warning-200 bg-surface p-4 shadow-card transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-warning-700/40 group-hover:bg-warning-50/40 group-hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-content-muted">
            Near Expiry Products
          </h3>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-content tabular-nums">
            {count}
          </p>
          <p className="mt-1 text-xs leading-5 text-content-muted">
            In-stock batches within the configured expiry window.
          </p>
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-warning-50 text-warning-700 ring-1 ring-warning-200/70">
          <CalendarClock className="h-5 w-5" aria-hidden="true" />
        </span>
      </div>
      <span className="mt-4 inline-flex min-h-9 items-center justify-between gap-2 border-t border-warning-200/80 pt-3 text-sm font-semibold text-warning-800">
        View All
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
    </div>
  </Link>
);

export const StoreManagerDashboardPage = () => {
  const user = useAuthStore((state) => state.user);
  const [inventoryRefreshKey, setInventoryRefreshKey] = useState(0);
  const [salesRefreshKey, setSalesRefreshKey] = useState(0);
  const [purchaseRefreshKey, setPurchaseRefreshKey] = useState(0);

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

  const [purchaseResult, setPurchaseResult] = useState({
    orders: [],
    total: 0,
    loading: true,
    error: ""
  });
  const refreshInventory = useCallback(
    () => setInventoryRefreshKey((current) => current + 1),
    [],
  );
  const refreshSales = useCallback(
    () => setSalesRefreshKey((current) => current + 1),
    [],
  );
  const refreshPurchases = useCallback(
    () => setPurchaseRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [
      DASHBOARD_EVENTS.INVENTORY_CHANGED,
      DASHBOARD_EVENTS.PRODUCTS_CHANGED,
      DASHBOARD_EVENTS.CATEGORIES_CHANGED,
    ],
    refreshInventory,
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.SALES_CHANGED, DASHBOARD_EVENTS.SALES_RETURNS_CHANGED],
    refreshSales,
  );
  useDashboardSync(
    [
      DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED,
      DASHBOARD_EVENTS.GOODS_RECEIPTS_CHANGED,
      DASHBOARD_EVENTS.SUPPLIER_PAYMENTS_CHANGED,
    ],
    refreshPurchases,
  );

  useEffect(() => {
    let active = true;

    Promise.all([
      getInventoryOverview(),
      getLowStockProducts({ includeOutOfStock: "true", limit: 5 })
    ])
      .then(([overviewRes, lowStockRes]) => {
        if (!active) return;
        setInventoryStats(overviewRes.data?.overview || null);
        setLowStockItems(lowStockRes.data?.products || []);
      })
      .catch((error) => {
        if (active) {
          setInventoryError(error.message || "Unable to load inventory alerts.");
        }
      })
      .finally(() => {
        if (active) setLoadingInventory(false);
      });

    return () => {
      active = false;
    };
  }, [inventoryRefreshKey]);

  useEffect(() => {
    let active = true;
    const range = getLast30Days();

    Promise.all([
      getSalesAnalytics(range),
      getSalesAnalyticsTrends({ ...range, granularity: "daily" })
    ])
      .then(([summaryResponse, trendsResponse]) => {
        if (active) {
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
      })
      .catch((error) => {
        if (active) {
          setSalesResult({
            summary: null,
            trends: [],
            loading: false,
            error: error.message || "Unable to load sales overview."
          });
        }
      });

    return () => {
      active = false;
    };
  }, [salesRefreshKey]);

  useEffect(() => {
    let active = true;
    getPurchaseOrders({ page: 1, limit: 5 })
      .then((response) => {
        if (!active) return;
        setPurchaseResult({
          orders: response.data?.purchaseOrders || [],
          total: response.data?.pagination?.total || 0,
          loading: false,
          error: ""
        });
      })
      .catch((error) => {
        if (active) {
          setPurchaseResult({
            orders: [],
            total: 0,
            loading: false,
            error: error.message || "Unable to load purchase orders."
          });
        }
      });

    return () => {
      active = false;
    };
  }, [purchaseRefreshKey]);

  const retryAll = () => {
    setLoadingInventory(true);
    setInventoryError("");
    setSalesResult((current) => ({ ...current, loading: true, error: "" }));
    setPurchaseResult((current) => ({ ...current, loading: true, error: "" }));
    setInventoryRefreshKey((current) => current + 1);
    setSalesRefreshKey((current) => current + 1);
    setPurchaseRefreshKey((current) => current + 1);
  };

  const lowAndOutCount = inventoryStats
    ? inventoryStats.lowStockCount + inventoryStats.outOfStockCount
    : 0;
  const salesSummary = salesResult.summary;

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
          title: "Sales Returns",
          value: formatCurrency(salesSummary.salesReturns),
          subtitle: "Accepted return amounts",
          icon: IndianRupee,
          tone: "warning"
        },
        {
          title: "Tax Collected",
          value: formatCurrency(salesSummary.totalTax),
          subtitle: "Saved sale tax totals",
          icon: Scale,
          tone: "success"
        }
      ]
    : [];

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <section className="rounded-panel border border-outline bg-surface p-4 shadow-card sm:p-6">
          <PageHeader
            title="Store Manager Dashboard"
            subtitle={`Welcome back, ${user?.name || "Store Manager"}. Monitor store sales, stock health, and incoming restocks.`}
            className="mb-0"
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">Last 30 days</Badge>
                <Badge tone="success">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-success-600" aria-hidden="true" />
                    Store Operations
                  </span>
                </Badge>
              </div>
            }
          />

          <div className="mt-4 flex flex-wrap gap-2 border-t border-neutral-100 pt-4">
            {MANAGER_SHORTCUTS.map(({ to, label, icon: Icon }) => (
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

        <section aria-labelledby="manager-sales-title" className="space-y-4">
          <SectionHeading
            id="manager-sales-title"
            title="Sales performance"
            description="Store sales, returns, and tax totals over the last 30 days."
            badge={<Badge tone="info">Last 30 days</Badge>}
          />

          {salesResult.error ? (
            <ErrorState message={salesResult.error} onRetry={retryAll} />
          ) : salesResult.loading ? (
            <DashboardSkeleton cards={3} />
          ) : !salesSummary ? (
            <EmptyState
              title="Sales summary unavailable"
              description="There is no sales summary to display for this period."
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {salesMetrics.map((metric, idx) => (
                  <MetricCard key={metric.title} {...metric} delay={idx * 0.03} />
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

        <section aria-labelledby="manager-inventory-title" className="space-y-4">
          <SectionHeading
            id="manager-inventory-title"
            title="Inventory & expiry health"
            description="Live stock levels, reorder alerts, and near-expiry batches."
            badge={<Badge tone="info">Live inventory</Badge>}
          />

          {inventoryError ? (
            <ErrorState message={inventoryError} onRetry={retryAll} />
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
                <MetricCard
                  title="Total Products"
                  value={String(inventoryStats.totalProducts)}
                  subtitle={`${inventoryStats.totalStockUnits ?? 0} total units`}
                  icon={Package}
                  tone="success"
                  delay={0}
                />
                <MetricCard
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

        <section aria-labelledby="manager-purchases-title" className="space-y-4">
          <SectionHeading
            id="manager-purchases-title"
            title="Recent purchase orders"
            description="Latest vendor orders and receiving status."
            badge={
              <Link
                to="/purchases"
                className="inline-flex min-h-8 items-center gap-1 rounded-control px-2.5 text-xs font-semibold text-primary-700 transition-colors hover:bg-primary-50"
              >
                Manage Purchases
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          />

          {purchaseResult.error ? (
            <ErrorState message={purchaseResult.error} onRetry={retryAll} />
          ) : purchaseResult.loading ? (
            <div className="rounded-card border border-outline bg-surface">
              <LoadingState label="Loading recent purchase orders..." />
            </div>
          ) : purchaseResult.orders.length === 0 ? (
            <EmptyState
              title="No purchase orders yet"
              description="Create a purchase order in Purchases to restock inventory."
              action={
                <Link
                  to="/purchases"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-control bg-primary-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-primary-700"
                >
                  Open Purchases
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              }
            />
          ) : (
            <div className="overflow-hidden rounded-card border border-outline bg-surface shadow-card">
              <div className="hidden overflow-x-auto md:block">
                <table className="sm-table">
                  <thead>
                    <tr>
                      <th>PO Number</th>
                      <th>Supplier</th>
                      <th>Order Date</th>
                      <th className="text-right">Total</th>
                      <th className="text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {purchaseResult.orders.map((po) => (
                      <tr key={po._id}>
                        <td className="font-mono text-xs font-semibold text-content">
                          {po.poNumber}
                        </td>
                        <td className="font-medium text-neutral-700">
                          {po.supplierId?.name || "—"}
                        </td>
                        <td className="text-xs text-content-muted">
                          {formatDate(po.orderDate)}
                        </td>
                        <td className="text-right font-semibold text-content tabular-nums">
                          {formatCurrency(po.totalAmount)}
                        </td>
                        <td className="text-right">
                          <PoStatusBadge status={po.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="divide-y divide-neutral-100 md:hidden">
                {purchaseResult.orders.map((po) => (
                  <div key={po._id} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-content">
                        {po.poNumber}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-medium text-neutral-700">
                        {po.supplierId?.name || "—"}
                      </p>
                      <p className="mt-0.5 text-xs text-content-muted">
                        {formatDate(po.orderDate)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold text-content tabular-nums">
                        {formatCurrency(po.totalAmount)}
                      </p>
                      <div className="mt-1">
                        <PoStatusBadge status={po.status} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </PageTransition>
  );
};
