import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  FileSpreadsheet,
  IndianRupee,
  Package,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Warehouse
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
import { LazySalesTrendChart } from "../../components/analytics/LazySalesTrendChart";
import { DashboardStatCard } from "../../components/dashboard/DashboardStatCard";
import {
  NearExpiryCard,
  SectionHeading
} from "../../components/dashboard/DashboardSectionPrimitives";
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

const MANAGER_SHORTCUTS = [
  { to: "/pos", label: "POS Terminal", icon: ShoppingCart },
  { to: "/inventory", label: "Inventory & Batches", icon: Boxes },
  { to: "/purchases", label: "Purchases & GRN", icon: ShoppingBag },
  { to: "/stock-valuation", label: "Stock Valuation", icon: Warehouse },
  { to: "/gst-report", label: "GST Report", icon: FileSpreadsheet }
];

const formatBannerDate = () =>
  new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(new Date());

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
          icon: FileSpreadsheet,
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
              title="Store Manager Dashboard"
              subtitle={`Welcome back, ${user?.name || "Store Manager"}. Monitor store sales, stock health, and incoming restocks.`}
              className="mb-0"
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">{formatBannerDate()}</Badge>
                  <Badge tone="success" dot>
                    Store Operations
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
              {MANAGER_SHORTCUTS.map(({ to, label, icon: Icon }) => (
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

        <section aria-labelledby="manager-sales-title" className="space-y-4">
          <SectionHeading
            id="manager-sales-title"
            title="Sales performance"
            description="Store sales, returns, and tax totals over the last 30 days."
            badge={<Badge tone="info" dot>Last 30 days</Badge>}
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {salesMetrics.map((metric, idx) => (
                <DashboardStatCard key={metric.title} {...metric} delay={idx * 0.03} />
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="manager-inventory-title" className="space-y-4">
          <SectionHeading
            id="manager-inventory-title"
            title="Revenue trend & inventory health"
            description="Daily net sales velocity alongside live stock levels, reorder alerts, and near-expiry batches."
            badge={<Badge tone="info" dot>Live inventory</Badge>}
          />

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-8">
              {salesResult.error ? (
                <ErrorState message={salesResult.error} onRetry={retryAll} />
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
                <ErrorState message={inventoryError} onRetry={retryAll} />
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
        </section>

        <section
          aria-labelledby="manager-purchases-title"
          className="grid grid-cols-1 gap-4 xl:grid-cols-12"
        >
          <div className="min-w-0 xl:col-span-5">
            {!inventoryError && !loadingInventory && inventoryStats ? (
              <LowStockOverview items={lowStockItems} />
            ) : loadingInventory ? (
              <div className="sm-shimmer h-72 rounded-card border border-outline shadow-card" />
            ) : null}
          </div>

          <div className="min-w-0 space-y-3 xl:col-span-7">
            <div className="flex h-full flex-col overflow-hidden rounded-card border border-outline bg-surface shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline/80 px-4 py-3.5 sm:px-5">
                <div>
                  <h2 id="manager-purchases-title" className="text-base font-bold tracking-[-0.015em] text-content">
                    Recent purchase orders
                  </h2>
                  <p className="mt-0.5 text-xs text-content-muted">
                    Latest vendor orders and receiving status.
                  </p>
                </div>
                <Link
                  to="/purchases"
                  className="inline-flex min-h-9 items-center gap-1 rounded-control border border-outline bg-surface px-3 text-xs font-semibold text-primary-700 transition-colors hover:border-primary-200 hover:bg-primary-50"
                >
                  Manage Purchases
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {purchaseResult.error ? (
                <div className="p-4">
                  <ErrorState message={purchaseResult.error} onRetry={retryAll} />
                </div>
              ) : purchaseResult.loading ? (
                <LoadingState label="Loading recent purchase orders..." />
              ) : purchaseResult.orders.length === 0 ? (
                <div className="p-4">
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
                </div>
              ) : (
                <>
                  <div className="no-scrollbar hidden overflow-x-auto lg:block">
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

                  <div className="divide-y divide-neutral-100 lg:hidden">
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
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </PageTransition>
  );
};
