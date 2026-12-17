import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  AlertTriangle,
  Barcode,
  Boxes,
  CalendarClock,
  CheckCircle2,
  Eye,
  History,
  Layers,
  Package,
  PackageX,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { getCategories } from "../../api/category.api";
import {
  adjustStock,
  getExpiringBatches,
  getInventoryList,
  getInventoryOverview,
} from "../../api/inventory.api";
import { useDebounce } from "../../hooks/useDebounce";
import { formatDate } from "../../utils/formatDate";
import { PageTransition } from "../../components/motion/PageTransition";
import { AnimatedCard } from "../../components/motion/AnimatedCard";
import { PageBanner } from "../../components/common/PageHeader";
import { Button } from "../../components/common/Button";
import { Badge } from "../../components/common/Badge";
import { Select } from "../../components/common/Select";
import { LoadingState } from "../../components/common/LoadingState";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { Pagination } from "../../components/common/Pagination";
import { DashboardStatCard } from "../../components/dashboard/DashboardStatCard";
import { StockStatusBadge } from "../../components/inventory/StockStatusBadge";
import { StockAdjustmentModal } from "../../components/inventory/StockAdjustmentModal";
import { ProductInventoryModal } from "../../components/inventory/ProductInventoryModal";
import { StockMovementHistory } from "../../components/inventory/StockMovementHistory";
import { SafeProductImage } from "../../components/products/SafeProductImage";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const SORT_OPTIONS = [
  { value: "name:asc", label: "Name (A–Z)" },
  { value: "totalStock:asc", label: "Stock: Low to High" },
  { value: "totalStock:desc", label: "Stock: High to Low" },
  { value: "minStockLevel:desc", label: "Highest Threshold" },
  { value: "updatedAt:desc", label: "Recently Updated" },
];

const STOCK_STATUS_OPTIONS = [
  { value: "all", label: "All Stock" },
  { value: "in_stock", label: "In Stock" },
  { value: "low_stock", label: "Low Stock" },
  { value: "out_of_stock", label: "Out of Stock" },
];

const TABS = [
  { key: "stock", label: "Stock Levels", icon: Boxes },
  { key: "movements", label: "Movement History", icon: History },
  { key: "expiring", label: "Expiring Batches", icon: CalendarClock },
];

// UI-only animation settings
const EASE = [0.22, 1, 0.36, 1];

// Sticky table header cell: solid background, sits above scrolling rows.
// The inset shadow replaces the bottom border, which doesn't follow
// sticky cells under border-collapse.
const stickyTh =
  "sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_var(--color-slate-200)]";

export const InventoryPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isNearExpiryFilter = searchParams.get("filter") === "near-expiry";
  const [activeTab, setActiveTab] = useState("stock");
  const [refreshTick, setRefreshTick] = useState(0);
  const [categoriesRefreshTick, setCategoriesRefreshTick] = useState(0);

  const [overview, setOverview] = useState({
    totalProducts: 0,
    totalStockUnits: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    expiringSoonCount: 0,
  });

  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [expiringBatches, setExpiringBatches] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [stockStatus, setStockStatus] = useState("all");
  const [sortOption, setSortOption] = useState("name:asc");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [expiringLoading, setExpiringLoading] = useState(false);
  const [loadedNearExpiryFilter, setLoadedNearExpiryFilter] = useState(null);
  const [expiringError, setExpiringError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [navigationFallback, setNavigationFallback] = useState("");

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjusting, setAdjusting] = useState(false);
  const [detailProductId, setDetailProductId] = useState(null);

  // UI-only state: mobile filter bottom sheet
  const [filtersOpen, setFiltersOpen] = useState(false);

  const debouncedSearch = useDebounce(search, 300);
  const notificationTarget = location.state?.notificationTarget;
  const targetBatchId =
    notificationTarget?.type === "expiry" ? notificationTarget.recordId : "";
  const targetProductId =
    notificationTarget?.type === "low_stock" ? notificationTarget.recordId : "";
  const visibleTab =
    notificationTarget?.type === "expiry" || isNearExpiryFilter
      ? "expiring"
      : notificationTarget?.type === "low_stock"
        ? "stock"
        : activeTab;
  const clearNotificationTarget = useCallback(() => {
    if (notificationTarget) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, navigate, notificationTarget]);
  const refreshInventory = useCallback(
    () => setRefreshTick((current) => current + 1),
    [],
  );
  const refreshCatalog = useCallback(() => {
    setRefreshTick((current) => current + 1);
    setCategoriesRefreshTick((current) => current + 1);
  }, []);
  useDashboardSync([DASHBOARD_EVENTS.INVENTORY_CHANGED], refreshInventory);
  useDashboardSync([DASHBOARD_EVENTS.PRODUCTS_CHANGED], refreshInventory);
  useDashboardSync([DASHBOARD_EVENTS.CATEGORIES_CHANGED], refreshCatalog);

  useEffect(() => {
    let active = true;
    getCategories({ isActive: "all", limit: 100 })
      .then((res) => {
        if (active) setCategories(res.data.categories || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [categoriesRefreshTick]);

  useEffect(() => {
    let active = true;
    getInventoryOverview()
      .then((res) => {
        if (active && res.data?.overview) {
          setOverview(res.data.overview);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [refreshTick]);

  useEffect(() => {
    let active = true;
    const [sortBy, sortOrder] = sortOption.split(":");

    getInventoryList({
      search: debouncedSearch,
      categoryId: categoryFilter,
      stockStatus,
      sortBy,
      sortOrder,
      page,
      limit: 12,
    })
      .then((res) => {
        if (!active) return;
        setItems(res.data.items || []);
        setPagination(
          res.data.pagination || { page: 1, totalPages: 1, total: 0 },
        );
        setError("");
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load inventory.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    debouncedSearch,
    categoryFilter,
    stockStatus,
    sortOption,
    page,
    refreshTick,
  ]);

  useEffect(() => {
    if (visibleTab !== "expiring") return undefined;
    let active = true;

    getExpiringBatches(
      targetBatchId
        ? { batchId: targetBatchId, limit: 1 }
        : isNearExpiryFilter
          ? { nearExpiry: "true", limit: 100 }
          : { days: 30, limit: 50 },
    )
      .then((res) => {
        if (!active) return;
        const batches = res.data.batches || [];
        if (targetBatchId && batches.length === 0) {
          setNavigationFallback(
            "This batch is no longer available. Showing the inventory list instead.",
          );
          clearNotificationTarget();
          setActiveTab("stock");
          return;
        }
        setExpiringBatches(batches);
      })
      .catch((requestError) => {
        if (!active) return;
        if (targetBatchId) {
          setNavigationFallback(
            requestError.message ||
              "Unable to load this batch. Showing inventory instead.",
          );
          clearNotificationTarget();
          setActiveTab("stock");
        } else {
          setExpiringError(
            requestError.message || "Unable to load expiring batches.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setExpiringLoading(false);
          setLoadedNearExpiryFilter(isNearExpiryFilter);
        }
      });

    return () => {
      active = false;
    };
  }, [
    clearNotificationTarget,
    isNearExpiryFilter,
    visibleTab,
    targetBatchId,
    refreshTick,
  ]);

  const handleAdjustStock = async (payload) => {
    setAdjusting(true);
    try {
      const response = await adjustStock(payload);
      const updated = response.data.product;
      setNotice(
        `Stock updated for "${updated.name}" → ${updated.totalStock} ${updated.unit}.`,
      );
      setAdjustTarget(null);
      setRefreshTick((t) => t + 1);
    } finally {
      setAdjusting(false);
    }
  };

  const categoryOptions = [
    { value: "", label: "All Categories" },
    ...categories.map((cat) => ({ value: cat._id, label: cat.name })),
  ];

  // UI-only derived values
  const activeFilterCount =
    (categoryFilter ? 1 : 0) +
    (stockStatus !== "all" ? 1 : 0) +
    (sortOption !== "name:asc" ? 1 : 0);

  const clearFilters = () => {
    setCategoryFilter("");
    setStockStatus("all");
    setSortOption("name:asc");
    setPage(1);
  };

  const clearNearExpiryFilter = () => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("filter");
    setSearchParams(nextParams, { replace: true });
    setActiveTab("stock");
  };

  const activeChips = [
    categoryFilter
      ? {
          key: "category",
          label:
            categories.find((c) => c._id === categoryFilter)?.name ||
            "Category",
          onRemove: () => {
            setCategoryFilter("");
            setPage(1);
          },
        }
      : null,
    stockStatus !== "all"
      ? {
          key: "stock",
          label:
            STOCK_STATUS_OPTIONS.find((o) => o.value === stockStatus)?.label ||
            "Stock",
          onRemove: () => {
            setStockStatus("all");
            setPage(1);
          },
        }
      : null,
    sortOption !== "name:asc"
      ? {
          key: "sort",
          label:
            SORT_OPTIONS.find((o) => o.value === sortOption)?.label || "Sorted",
          onRemove: () => {
            setSortOption("name:asc");
            setPage(1);
          },
        }
      : null,
  ].filter(Boolean);

  const categorySelect = (
    <Select
      aria-label="Filter by category"
      value={categoryFilter}
      onChange={(e) => {
        setCategoryFilter(e.target.value);
        setPage(1);
      }}
      options={categoryOptions}
    />
  );
  const stockSelect = (
    <Select
      aria-label="Filter by stock status"
      value={stockStatus}
      onChange={(e) => {
        setStockStatus(e.target.value);
        setPage(1);
      }}
      options={STOCK_STATUS_OPTIONS}
    />
  );
  const sortSelect = (
    <Select
      aria-label="Sort inventory"
      value={sortOption}
      onChange={(e) => {
        setSortOption(e.target.value);
        setPage(1);
      }}
      options={SORT_OPTIONS}
    />
  );

  return (
    <MotionConfig reducedMotion="user">
      <PageTransition>
        <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
          <PageBanner
            title="Inventory & Stock Management"
            subtitle="Monitor live stock levels, adjust quantities, and audit stock movements."
          />

          {/* Live Overview Cards */}
          <section
            aria-label="Inventory overview"
            className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
          >
            <DashboardStatCard
              title="Total Products"
              value={String(overview.totalProducts)}
              subtitle="active catalog SKUs"
              icon={Package}
              accent="indigo"
              delay={0}
            />
            <DashboardStatCard
              title="Total Stock Units"
              value={String(overview.totalStockUnits)}
              subtitle="across all batches"
              icon={Layers}
              accent="emerald"
              delay={0.04}
            />
            <DashboardStatCard
              title="Low Stock Items"
              value={String(overview.lowStockCount)}
              subtitle="at or below threshold"
              icon={AlertTriangle}
              accent="amber"
              delay={0.08}
            />
            <DashboardStatCard
              title="Out-of-Stock Items"
              value={String(overview.outOfStockCount)}
              subtitle="zero stock remaining"
              icon={PackageX}
              accent="violet"
              delay={0.12}
            />
          </section>

          <AnimatePresence initial={false}>
            {notice && (
              <motion.div
                key="notice"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                  <span className="font-medium break-words">{notice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotice("")}
                  className="inline-flex min-h-9 shrink-0 items-center rounded-lg px-3 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 active:scale-95"
                >
                  Dismiss
                </button>
              </motion.div>
            )}
          </AnimatePresence>
          {navigationFallback && !notificationTarget && (
            <div
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
            >
              {navigationFallback}
            </div>
          )}

          <AnimatedCard>
            {/* Tab Bar */}
            <div className="mb-5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="inline-flex gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
                {TABS.map(({ key, label, icon: Icon }) => (
                  <motion.button
                    key={key}
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      if (key === "expiring") {
                        setExpiringLoading(true);
                        setExpiringError("");
                      }
                      if (key !== "expiring" && isNearExpiryFilter) {
                        clearNearExpiryFilter();
                      }
                      clearNotificationTarget();
                      setNavigationFallback("");
                      setActiveTab(key);
                    }}
                    className={`relative inline-flex min-h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-inset sm:px-4 ${
                      visibleTab === key
                        ? "text-white"
                        : "text-slate-600 hover:bg-white hover:text-slate-900"
                    }`}
                  >
                    {visibleTab === key && (
                      <motion.span
                        layoutId="inventory-tab-indicator"
                        className="absolute inset-0 rounded-lg bg-indigo-600 shadow-sm"
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 34,
                        }}
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-2">
                      <Icon className="h-4 w-4" />
                      <span>{label}</span>
                      {key === "expiring" && overview.expiringSoonCount > 0 && (
                        <Badge tone="warning">
                          {overview.expiringSoonCount}
                        </Badge>
                      )}
                    </span>
                  </motion.button>
                ))}
              </div>
            </div>

            <motion.div
              key={visibleTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              {visibleTab === "movements" ? (
                <StockMovementHistory refreshKey={refreshTick} />
              ) : visibleTab === "expiring" ? (
                <>
                  {isNearExpiryFilter && (
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-3">
                      <div className="flex min-w-0 items-center gap-2 text-sm text-amber-900">
                        <CalendarClock className="h-4 w-4 shrink-0" />
                        <span className="font-medium">
                          Near Expiry filter applied
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={clearNearExpiryFilter}
                        className="inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                      >
                        Clear filter
                      </button>
                    </div>
                  )}
                  {expiringLoading ||
                  loadedNearExpiryFilter !== isNearExpiryFilter ||
                  (targetBatchId &&
                    !expiringBatches.some(
                      (batch) => batch._id === targetBatchId,
                    )) ? (
                    <LoadingState label="Checking expiring batches..." />
                  ) : expiringError ? (
                    <ErrorState
                      message={expiringError}
                      onRetry={() => {
                        setExpiringLoading(true);
                        setExpiringError("");
                        setRefreshTick((tick) => tick + 1);
                      }}
                    />
                  ) : expiringBatches.length === 0 ? (
                    <EmptyState
                      title={
                        isNearExpiryFilter
                          ? "No near-expiry batches"
                          : "No expiring batches within 30 days"
                      }
                      description={
                        isNearExpiryFilter
                          ? "In-stock active batches within the configured expiry window will appear here."
                          : "Batches with expiry dates approaching within 30 days will appear here."
                      }
                    />
                  ) : (
                    <>
                      {/* Tablet & Desktop Table (scroll container for the sticky header) */}
                      <div className="no-scrollbar hidden max-h-[70vh] overflow-auto rounded-2xl border border-slate-200/80 bg-white shadow-xs md:block">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                              <th className={`${stickyTh} py-3 pr-4 pl-5`}>
                                Product
                              </th>
                              <th className={`${stickyTh} px-3 py-3`}>
                                Batch No
                              </th>
                              <th
                                className={`${stickyTh} px-3 py-3 text-right`}
                              >
                                Qty
                              </th>
                              <th className={`${stickyTh} px-3 py-3`}>
                                Expiry Date
                              </th>
                              {isNearExpiryFilter && (
                                <th
                                  className={`${stickyTh} px-3 py-3 text-right`}
                                >
                                  Remaining
                                </th>
                              )}
                              <th
                                className={`${stickyTh} py-3 pr-5 pl-3 text-right`}
                              >
                                Status
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {expiringBatches.map((b, idx) => (
                              <motion.tr
                                key={b._id}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                  duration: 0.22,
                                  delay: 0.03 * Math.min(idx, 8),
                                  ease: "easeOut",
                                }}
                                className={`group transition-colors duration-150 ${
                                  b.isExpired
                                    ? "bg-rose-50/40 hover:bg-rose-50"
                                    : "hover:bg-slate-50"
                                }`}
                              >
                                <td className="py-3.5 pr-4 pl-5">
                                  <div className="flex items-center gap-3">
                                    <SafeProductImage
                                      src={b.productId?.imageUrl}
                                      alt={
                                        b.productId?.name || "Unknown product"
                                      }
                                      className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
                                      fallbackClassName="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 ring-1 ring-slate-200 ring-inset"
                                      iconClassName="h-[18px] w-[18px]"
                                    />
                                    <div className="min-w-0">
                                      <p className="font-semibold text-slate-900">
                                        {b.productId?.name || "Unknown"}
                                      </p>
                                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                                        {b.productId?.sku}
                                      </p>
                                      {b.productId?.barcode && (
                                        <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                                          {b.productId.barcode}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                </td>
                                <td className="px-3 py-3.5">
                                  <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs whitespace-nowrap text-slate-700">
                                    {b.batchNo}
                                  </span>
                                </td>
                                <td className="px-3 py-3.5 text-right font-semibold text-slate-900 tabular-nums">
                                  {b.quantity} {b.productId?.unit}
                                </td>
                                <td className="px-3 py-3.5 text-sm text-slate-600">
                                  {formatDate(b.expiryDate)}
                                </td>
                                {isNearExpiryFilter && (
                                  <td className="px-3 py-3.5 text-right font-medium text-amber-800 tabular-nums">
                                    {b.remainingDays}{" "}
                                    {b.remainingDays === 1 ? "day" : "days"}
                                  </td>
                                )}
                                <td className="py-3.5 pr-5 pl-3 text-right">
                                  <Badge
                                    tone={b.isExpired ? "danger" : "warning"}
                                  >
                                    {b.isExpired ? "Expired" : "Expiring Soon"}
                                  </Badge>
                                </td>
                              </motion.tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Cards */}
                      <div className="grid grid-cols-1 gap-3 md:hidden">
                        {expiringBatches.map((b, idx) => (
                          <motion.div
                            key={b._id}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.22,
                              delay: 0.03 * Math.min(idx, 8),
                              ease: "easeOut",
                            }}
                            className={`min-w-0 rounded-xl border bg-white p-4 ${
                              b.isExpired
                                ? "border-rose-200"
                                : "border-slate-200"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-3">
                                <SafeProductImage
                                  src={b.productId?.imageUrl}
                                  alt={b.productId?.name || "Unknown product"}
                                  className="h-12 w-12 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
                                  fallbackClassName="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 ring-1 ring-slate-200 ring-inset"
                                  iconClassName="h-[18px] w-[18px]"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-slate-900">
                                    {b.productId?.name || "Unknown"}
                                  </p>
                                  <p className="truncate font-mono text-[11px] text-slate-500">
                                    {b.productId?.sku}
                                  </p>
                                  {b.productId?.barcode && (
                                    <p className="truncate font-mono text-[10px] text-slate-400">
                                      {b.productId.barcode}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <Badge tone={b.isExpired ? "danger" : "warning"}>
                                {b.isExpired ? "Expired" : "Expiring Soon"}
                              </Badge>
                            </div>
                            <dl
                              className={`mt-3 grid gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs ${isNearExpiryFilter ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}
                            >
                              <div className="min-w-0">
                                <dt className="text-slate-500">Batch No</dt>
                                <dd className="mt-0.5 truncate font-mono font-medium text-slate-800">
                                  {b.batchNo}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-slate-500">Qty</dt>
                                <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                                  {b.quantity} {b.productId?.unit}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-slate-500">Expiry Date</dt>
                                <dd className="mt-0.5 font-medium text-slate-800">
                                  {formatDate(b.expiryDate)}
                                </dd>
                              </div>
                              {isNearExpiryFilter && (
                                <div>
                                  <dt className="text-slate-500">Remaining</dt>
                                  <dd className="mt-0.5 font-semibold text-amber-800 tabular-nums">
                                    {b.remainingDays}{" "}
                                    {b.remainingDays === 1 ? "day" : "days"}
                                  </dd>
                                </div>
                              )}
                            </dl>
                          </motion.div>
                        ))}
                      </div>
                    </>
                  )}
                </>
              ) : (
                <>
                  {/* Mobile: search + Filters button (opens bottom sheet) */}
                  <div className="mb-4 flex gap-2 sm:hidden">
                    <div className="group relative min-w-0 flex-1">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600" />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => {
                          setSearch(e.target.value);
                          setPage(1);
                        }}
                        placeholder="Search name, SKU, barcode"
                        className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 focus:outline-none"
                      />
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => setFiltersOpen(true)}
                      aria-haspopup="dialog"
                      className="relative inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                      Filters
                      {activeFilterCount > 0 && (
                        <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold text-white">
                          {activeFilterCount}
                        </span>
                      )}
                    </motion.button>
                  </div>

                  {/* Tablet & desktop: always-visible filter bar */}
                  <div className="mb-4 hidden grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid lg:grid-cols-12">
                    <div className="group relative min-w-0 sm:col-span-3 lg:col-span-5">
                      <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600" />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => {
                          setSearch(e.target.value);
                          setPage(1);
                        }}
                        placeholder="Search product name, SKU, or barcode..."
                        className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-3.5 pl-10 text-sm text-slate-900 transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 focus:outline-none"
                      />
                    </div>
                    <div className="min-w-0 lg:col-span-3">
                      {categorySelect}
                    </div>
                    <div className="min-w-0 lg:col-span-2">{stockSelect}</div>
                    <div className="min-w-0 lg:col-span-2">{sortSelect}</div>
                  </div>

                  {/* Active filter chips */}
                  <AnimatePresence initial={false}>
                    {activeChips.length > 0 && (
                      <motion.div
                        key="chips"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: "easeOut" }}
                        className="mb-4 overflow-hidden"
                      >
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {activeChips.map((chip) => (
                            <span
                              key={chip.key}
                              className="inline-flex max-w-full items-center gap-1 rounded-full bg-indigo-50 py-1 pr-1 pl-3 text-xs font-medium text-indigo-700 ring-1 ring-indigo-100 ring-inset"
                            >
                              <span className="truncate">{chip.label}</span>
                              <button
                                type="button"
                                onClick={chip.onRemove}
                                aria-label={`Remove filter ${chip.label}`}
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-indigo-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                          <button
                            type="button"
                            onClick={clearFilters}
                            className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Clear filters
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {loading ? (
                    <LoadingState label="Loading inventory..." />
                  ) : error ? (
                    <ErrorState
                      message={error}
                      onRetry={() => setRefreshTick((t) => t + 1)}
                    />
                  ) : items.length === 0 ? (
                    <EmptyState
                      title="No inventory items match"
                      description="Add products in the Products module or clear your current filters."
                    />
                  ) : (
                    <>
                      {/* Desktop Table (scroll container for the sticky header) */}
                      <div
                        className="hidden max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-white lg:block"
                        data-pagination-content="inventory"
                      >
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="text-xs font-semibold text-slate-500">
                              <th className={`${stickyTh} py-3 pr-4 pl-5`}>
                                Product
                              </th>
                              <th className={`${stickyTh} px-3 py-3`}>SKU</th>
                              <th className={`${stickyTh} px-3 py-3`}>
                                Barcode
                              </th>
                              <th className={`${stickyTh} px-3 py-3`}>
                                Category
                              </th>
                              <th
                                className={`${stickyTh} px-3 py-3 text-right`}
                              >
                                Available
                              </th>
                              <th
                                className={`${stickyTh} px-3 py-3 text-right`}
                              >
                                Min Level
                              </th>
                              <th
                                className={`${stickyTh} px-3 py-3 text-center`}
                              >
                                Status
                              </th>
                              <th
                                className={`${stickyTh} py-3 pr-5 pl-3 text-right`}
                              >
                                Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {items.map((item, idx) => (
                              <motion.tr
                                key={item._id}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                  duration: 0.22,
                                  delay: 0.03 * Math.min(idx, 8),
                                  ease: "easeOut",
                                }}
                                className="group transition-colors duration-150 hover:bg-slate-50"
                              >
                                <td className="py-3.5 pr-4 pl-5">
                                  <div className="flex items-center gap-3">
                                    <SafeProductImage
                                      src={item.imageUrl}
                                      alt={item.name}
                                      className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
                                      fallbackClassName="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 ring-1 ring-slate-200 ring-inset"
                                      iconClassName="h-[18px] w-[18px]"
                                    />
                                    <div className="min-w-0">
                                      <p className="truncate font-semibold text-slate-900">
                                        {item.name}
                                      </p>
                                      <p className="mt-0.5 text-xs text-slate-500">
                                        {item.activeBatches} active batch(es)
                                      </p>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-3 py-3.5">
                                  <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs whitespace-nowrap text-slate-700">
                                    {item.sku}
                                  </span>
                                </td>
                                <td className="px-3 py-3.5 font-mono text-xs text-slate-500">
                                  {item.barcode || "—"}
                                </td>
                                <td className="px-3 py-3.5 text-slate-600">
                                  {item.categoryId?.name || "—"}
                                </td>
                                <td className="px-3 py-3.5 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                                  {item.totalStock} {item.unit}
                                </td>
                                <td className="px-3 py-3.5 text-right whitespace-nowrap text-slate-500 tabular-nums">
                                  {item.minStockLevel} {item.unit}
                                </td>
                                <td className="px-3 py-3.5 text-center">
                                  <StockStatusBadge status={item.stockStatus} />
                                </td>
                                <td className="py-3.5 pr-5 pl-3 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <motion.div
                                      whileTap={{ scale: 0.95 }}
                                      className="inline-flex"
                                    >
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                          setDetailProductId(item._id)
                                        }
                                      >
                                        <Eye className="h-3.5 w-3.5" />
                                        Details
                                      </Button>
                                    </motion.div>
                                    <motion.div
                                      whileTap={{ scale: 0.95 }}
                                      className="inline-flex"
                                    >
                                      <Button
                                        size="sm"
                                        onClick={() => setAdjustTarget(item)}
                                      >
                                        <SlidersHorizontal className="h-3.5 w-3.5" />
                                        Adjust
                                      </Button>
                                    </motion.div>
                                  </div>
                                </td>
                              </motion.tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile & Tablet Cards */}
                      <div
                        className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:hidden"
                        data-pagination-content="inventory"
                      >
                        {items.map((item, idx) => (
                          <motion.div
                            key={item._id}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.22,
                              delay: 0.03 * Math.min(idx, 8),
                              ease: "easeOut",
                            }}
                            className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-3">
                                <SafeProductImage
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className="h-12 w-12 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
                                  fallbackClassName="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 ring-1 ring-slate-200 ring-inset"
                                  iconClassName="h-[18px] w-[18px]"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-slate-900">
                                    {item.name}
                                  </p>
                                  <p className="truncate text-xs text-slate-500">
                                    {item.categoryId?.name || "Uncategorized"}
                                  </p>
                                </div>
                              </div>
                              <StockStatusBadge status={item.stockStatus} />
                            </div>

                            <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
                              <span className="rounded-md bg-slate-100 px-2 py-1 font-mono break-all">
                                {item.sku}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 font-mono break-all">
                                <Barcode className="h-3 w-3 shrink-0" />
                                {item.barcode || "No barcode"}
                              </span>
                            </div>

                            <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs">
                              <span className="text-slate-500">
                                Min: {item.minStockLevel} {item.unit}
                              </span>
                              <span className="text-lg font-semibold text-slate-900 tabular-nums">
                                {item.totalStock} {item.unit}
                              </span>
                            </div>

                            <div className="mt-auto pt-4">
                              <div className="flex gap-2 border-t border-slate-100 pt-3">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="flex-1"
                                  onClick={() => setDetailProductId(item._id)}
                                >
                                  Details
                                </Button>
                                <Button
                                  size="sm"
                                  className="flex-1"
                                  onClick={() => setAdjustTarget(item)}
                                >
                                  Adjust Stock
                                </Button>
                              </div>
                            </div>
                          </motion.div>
                        ))}
                      </div>

                      <div className="mt-6 border-t border-slate-100 pt-4">
                        <Pagination
                          page={pagination.page}
                          totalPages={pagination.totalPages}
                          total={pagination.total}
                          onPageChange={setPage}
                          scopeId="inventory"
                          scrollKey={JSON.stringify([
                            searchParams.get("filter"),
                            debouncedSearch,
                            categoryFilter,
                            stockStatus,
                            sortOption,
                          ])}
                        />
                      </div>
                    </>
                  )}

                  {/* Mobile filter bottom sheet */}
                  <AnimatePresence>
                    {filtersOpen && (
                      <>
                        <motion.div
                          key="filters-backdrop"
                          className="fixed inset-0 z-40 bg-slate-900/40 sm:hidden"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          onClick={() => setFiltersOpen(false)}
                        />
                        <motion.div
                          key="filters-sheet"
                          role="dialog"
                          aria-modal="true"
                          aria-label="Filters"
                          className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl bg-white px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:hidden"
                          initial={{ y: "100%" }}
                          animate={{ y: 0 }}
                          exit={{ y: "100%" }}
                          transition={{ duration: 0.28, ease: EASE }}
                        >
                          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200" />
                          <div className="mb-4 flex items-center justify-between">
                            <h2 className="text-base font-semibold text-slate-900">
                              Filters
                            </h2>
                            <button
                              type="button"
                              onClick={() => setFiltersOpen(false)}
                              aria-label="Close filters"
                              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                            >
                              <X className="h-5 w-5" />
                            </button>
                          </div>

                          <div className="space-y-4">
                            <div>
                              <p className="mb-1.5 text-sm font-medium text-slate-700">
                                Category
                              </p>
                              {categorySelect}
                            </div>
                            <div>
                              <p className="mb-1.5 text-sm font-medium text-slate-700">
                                Stock status
                              </p>
                              {stockSelect}
                            </div>
                            <div>
                              <p className="mb-1.5 text-sm font-medium text-slate-700">
                                Sort by
                              </p>
                              {sortSelect}
                            </div>
                          </div>

                          <div className="mt-6 grid grid-cols-2 gap-3">
                            <Button variant="outline" onClick={clearFilters}>
                              <RotateCcw className="h-4 w-4" />
                              Reset
                            </Button>
                            <Button onClick={() => setFiltersOpen(false)}>
                              Show results
                            </Button>
                          </div>
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </>
              )}
            </motion.div>
          </AnimatedCard>
        </div>

        <StockAdjustmentModal
          product={adjustTarget}
          onClose={() => setAdjustTarget(null)}
          onSubmit={handleAdjustStock}
          submitting={adjusting}
        />

        <ProductInventoryModal
          productId={targetProductId || detailProductId}
          onClose={() => {
            setDetailProductId(null);
            setNavigationFallback("");
            if (targetProductId) setActiveTab("stock");
            clearNotificationTarget();
          }}
        />
      </PageTransition>
    </MotionConfig>
  );
};
