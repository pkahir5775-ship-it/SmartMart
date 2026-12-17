import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  CheckCircle,
  CheckCircle2,
  ClipboardList,
  Edit2,
  Eye,
  PackageCheck,
  Plus,
  RotateCcw,
  Search,
  Wallet,
  X,
  XCircle,
  SlidersHorizontal,
} from "lucide-react";
import { getSuppliers } from "../../api/supplier.api";
import { getProducts } from "../../api/product.api";
import {
  approvePurchaseOrder,
  cancelPurchaseOrder,
  createPurchaseOrder,
  getPurchaseOrders,
  updatePurchaseOrder,
} from "../../api/purchase.api";
import { createGrn, getGrns } from "../../api/grn.api";
import { useDebounce } from "../../hooks/useDebounce";
import { formatCurrency } from "../../utils/formatCurrency";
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
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { Pagination } from "../../components/common/Pagination";
import { PoStatusBadge } from "../../components/purchases/PoStatusBadge";
import { PurchaseOrderFormModal } from "../../components/purchases/PurchaseOrderFormModal";
import { PurchaseOrderDetailModal } from "../../components/purchases/PurchaseOrderDetailModal";
import { GrnReceiveModal } from "../../components/purchases/GrnReceiveModal";
import { GrnDetailModal } from "../../components/purchases/GrnDetailModal";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

const TABS = [
  { key: "orders", label: "Purchase Orders", icon: Wallet },
  { key: "grns", label: "GRN History", icon: ClipboardList },
];

const PO_STATUS_OPTIONS = [
  { value: "all", label: "All Statuses" },
  { value: "draft", label: "Draft" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "partially_received", label: "Partially Received" },
  { value: "received", label: "Received" },
  { value: "cancelled", label: "Cancelled" },
];

const searchInputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white pr-3.5 pl-10 text-sm text-slate-900 transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 focus:outline-none";

const searchIconClass =
  "pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-indigo-600";

const tableWrapClass =
  "no-scrollbar overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-xs";

const tableHeadClass =
  "border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500";

const mobileCardClass =
  "flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4 text-xs";

const iconBtn =
  "inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors focus:outline-none focus-visible:ring-2";

const EASE = [0.22, 1, 0.36, 1];

const rowMotion = (idx) => ({
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  transition: {
    duration: 0.22,
    delay: 0.03 * Math.min(idx, 8),
    ease: "easeOut",
  },
});

const iconButtonMotion = {
  whileTap: { scale: 0.9 },
};

const liftMotion = {
  whileTap: { scale: 0.95 },
};

export const PurchasesPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const notificationTarget = location.state?.notificationTarget;
  const visibleTab =
    notificationTarget?.type === "purchase_order"
      ? "orders"
      : notificationTarget?.type === "goods_receipt"
        ? "grns"
        : null;
  const [activeTab, setActiveTab] = useState("orders");
  const [refreshTick, setRefreshTick] = useState(0);
  const [ordersRefreshTick, setOrdersRefreshTick] = useState(0);
  const [grnsRefreshTick, setGrnsRefreshTick] = useState(0);
  const [optionsRefreshTick, setOptionsRefreshTick] = useState(0);

  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);

  const [orders, setOrders] = useState([]);
  const [ordersPagination, setOrdersPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });

  const [poSearch, setPoSearch] = useState("");
  const [poSupplierFilter, setPoSupplierFilter] = useState("");
  const [poStatusFilter, setPoStatusFilter] = useState("all");
  const [poPage, setPoPage] = useState(1);

  const [grns, setGrns] = useState([]);
  const [grnsPagination, setGrnsPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });
  const [grnSearch, setGrnSearch] = useState("");
  const [grnPage, setGrnPage] = useState(1);

  const [loadingOrders, setLoadingOrders] = useState(true);
  const [loadingGrns, setLoadingGrns] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [poFormOpen, setPoFormOpen] = useState(false);
  const [editingPo, setEditingPo] = useState(null);
  const [savingPo, setSavingPo] = useState(false);

  const [detailPoId, setDetailPoId] = useState(null);
  const [receivePo, setReceivePo] = useState(null);
  const [savingGrn, setSavingGrn] = useState(false);
  const [viewingGrn, setViewingGrn] = useState(null);
  const [viewingGrnId, setViewingGrnId] = useState(null);

  const [confirmAction, setConfirmAction] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // UI-only state: mobile filter bottom sheet
  const [filtersOpen, setFiltersOpen] = useState(false);

  const debouncedPoSearch = useDebounce(poSearch, 300);
  const debouncedGrnSearch = useDebounce(grnSearch, 300);
  const displayedTab = visibleTab || activeTab;
  const clearNotificationTarget = useCallback(() => {
    if (notificationTarget) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, navigate, notificationTarget]);
  const refreshOrders = useCallback(
    () => setOrdersRefreshTick((current) => current + 1),
    [],
  );
  const refreshGrns = useCallback(() => {
    setOrdersRefreshTick((current) => current + 1);
    setGrnsRefreshTick((current) => current + 1);
  }, []);
  const refreshOptions = useCallback(
    () => setOptionsRefreshTick((current) => current + 1),
    [],
  );
  useDashboardSync(
    [
      DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED,
      DASHBOARD_EVENTS.SUPPLIER_PAYMENTS_CHANGED,
    ],
    refreshOrders,
  );
  useDashboardSync([DASHBOARD_EVENTS.GOODS_RECEIPTS_CHANGED], refreshGrns);
  useDashboardSync(
    [DASHBOARD_EVENTS.SUPPLIERS_CHANGED, DASHBOARD_EVENTS.PRODUCTS_CHANGED],
    refreshOptions,
  );

  // Active PO filter count
  const activePoFilterCount =
    (poSupplierFilter ? 1 : 0) + (poStatusFilter !== "all" ? 1 : 0);

  const hasActivePoFilters = activePoFilterCount > 0;

  const clearPoFilters = () => {
    setPoSupplierFilter("");
    setPoStatusFilter("all");
    setPoPage(1);
  };

  useEffect(() => {
    let active = true;

    Promise.all([
      getSuppliers({ isActive: "all", limit: 100 }),
      getProducts({ isActive: "true", limit: 100 }),
    ])
      .then(([supRes, prodRes]) => {
        if (!active) return;
        setSuppliers(supRes.data.suppliers || []);
        setProducts(prodRes.data.products || []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [optionsRefreshTick]);

  useEffect(() => {
    let active = true;

    getPurchaseOrders({
      search: debouncedPoSearch,
      supplierId: poSupplierFilter,
      status: poStatusFilter,
      page: poPage,
      limit: 12,
    })
      .then((res) => {
        if (!active) return;

        setOrders(res.data.purchaseOrders || []);
        setOrdersPagination(
          res.data.pagination || { page: 1, totalPages: 1, total: 0 },
        );
        setError("");
      })
      .catch((err) => {
        if (active) {
          setError(err.message || "Unable to load purchase orders.");
        }
      })
      .finally(() => {
        if (active) setLoadingOrders(false);
      });

    return () => {
      active = false;
    };
  }, [
    debouncedPoSearch,
    poSupplierFilter,
    poStatusFilter,
    poPage,
    refreshTick,
    ordersRefreshTick,
  ]);

  useEffect(() => {
    if (displayedTab !== "grns") return undefined;

    let active = true;

    getGrns({
      search: debouncedGrnSearch,
      page: grnPage,
      limit: 12,
    })
      .then((res) => {
        if (!active) return;

        setGrns(res.data.grns || []);
        setGrnsPagination(
          res.data.pagination || { page: 1, totalPages: 1, total: 0 },
        );
        setError("");
      })
      .catch((err) => {
        if (active) {
          setError(err.message || "Unable to load GRN history.");
        }
      })
      .finally(() => {
        if (active) setLoadingGrns(false);
      });

    return () => {
      active = false;
    };
  }, [displayedTab, debouncedGrnSearch, grnPage, refreshTick, grnsRefreshTick]);

  const handleSavePo = async (payload) => {
    setSavingPo(true);

    try {
      if (editingPo) {
        const res = await updatePurchaseOrder(editingPo._id, payload);
        setNotice(`Purchase order ${res.data.purchaseOrder.poNumber} updated.`);
      } else {
        const res = await createPurchaseOrder(payload);
        setNotice(`Purchase order ${res.data.purchaseOrder.poNumber} created.`);
      }

      setPoFormOpen(false);
      setRefreshTick((t) => t + 1);
    } finally {
      setSavingPo(false);
    }
  };

  const handleConfirmPoAction = async () => {
    if (!confirmAction) return;

    setConfirmLoading(true);
    setError("");

    try {
      if (confirmAction.type === "approve") {
        await approvePurchaseOrder(confirmAction.po._id);
        setNotice(`Purchase order ${confirmAction.po.poNumber} approved.`);
      } else {
        await cancelPurchaseOrder(confirmAction.po._id);
        setNotice(`Purchase order ${confirmAction.po.poNumber} cancelled.`);
      }

      setConfirmAction(null);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(err.message || "Action failed.");
      setConfirmAction(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  const handleCreateGrn = async (payload) => {
    setSavingGrn(true);

    try {
      const res = await createGrn(payload);
      const { grn, purchaseOrder } = res.data;

      setNotice(
        `GRN ${grn.grnNumber} recorded (+${grn.totalAcceptedQuantity} accepted into stock). PO ${purchaseOrder.poNumber} is now ${purchaseOrder.status.replaceAll("_", " ")}.`,
      );

      setReceivePo(null);
      setRefreshTick((t) => t + 1);
    } finally {
      setSavingGrn(false);
    }
  };

  const supplierFilterOptions = [
    { value: "", label: "All Suppliers" },
    ...suppliers.map((s) => ({ value: s._id, label: s.name })),
  ];

  // UI-only: shared filter controls and chips
  const supplierSelect = (
    <Select
      aria-label="Filter by supplier"
      value={poSupplierFilter}
      onChange={(e) => {
        setPoSupplierFilter(e.target.value);
        setPoPage(1);
      }}
      options={supplierFilterOptions}
    />
  );

  const statusSelect = (
    <Select
      aria-label="Filter by PO status"
      value={poStatusFilter}
      onChange={(e) => {
        setPoStatusFilter(e.target.value);
        setPoPage(1);
      }}
      options={PO_STATUS_OPTIONS}
    />
  );

  const activeChips = [
    poSupplierFilter
      ? {
          key: "supplier",
          label:
            suppliers.find((s) => s._id === poSupplierFilter)?.name ||
            "Supplier",
          onRemove: () => {
            setPoSupplierFilter("");
            setPoPage(1);
          },
        }
      : null,
    poStatusFilter !== "all"
      ? {
          key: "status",
          label:
            PO_STATUS_OPTIONS.find((o) => o.value === poStatusFilter)?.label ||
            "Status",
          onRemove: () => {
            setPoStatusFilter("all");
            setPoPage(1);
          },
        }
      : null,
  ].filter(Boolean);

  return (
    <MotionConfig reducedMotion="user">
      <PageTransition>
        <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
          <PageBanner
            title="Purchases & Goods Receiving"
            subtitle="Create purchase orders, approve vendor restocks, and receive stock via GRN."
            actions={
              <Button
                onClick={() => {
                  setEditingPo(null);
                  setPoFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Create Purchase Order
              </Button>
            }
          />

          {/* Success Notice */}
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

          <AnimatedCard>
            {/* Tabs */}
            <div className="mb-5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="inline-flex gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
                {TABS.map(({ key, label, icon: Icon }) => (
                  <motion.button
                    key={key}
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      if (key === "grns") setLoadingGrns(true);
                      clearNotificationTarget();
                      setActiveTab(key);
                    }}
                    className={`relative inline-flex min-h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-inset sm:px-4 ${
                      displayedTab === key
                        ? "text-white"
                        : "text-slate-600 hover:bg-white hover:text-slate-900"
                    }`}
                  >
                    {displayedTab === key && (
                      <motion.span
                        layoutId="purchases-tab-indicator"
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
                    </span>
                  </motion.button>
                ))}
              </div>
            </div>

            <motion.div
              key={displayedTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              {displayedTab === "grns" ? (
                <>
                  {/* GRN Search */}
                  <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="group relative w-full sm:max-w-md">
                      <Search className={searchIconClass} />
                      <input
                        type="search"
                        value={grnSearch}
                        onChange={(e) => {
                          setGrnSearch(e.target.value);
                          setGrnPage(1);
                        }}
                        placeholder="Search GRN number or PO number..."
                        className={searchInputClass}
                      />
                    </div>
                  </div>

                  {loadingGrns ? (
                    <LoadingState label="Loading GRN history..." />
                  ) : error ? (
                    <ErrorState
                      message={error}
                      onRetry={() => setRefreshTick((t) => t + 1)}
                    />
                  ) : grns.length === 0 ? (
                    <EmptyState
                      title="No Goods Receipts recorded"
                      description="Approve a purchase order and click Receive Goods to generate a GRN."
                    />
                  ) : (
                    <>
                      {/* GRN Desktop Table */}
                      <div
                        className={`hidden lg:block ${tableWrapClass}`}
                        data-pagination-content="purchase-grns"
                      >
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className={tableHeadClass}>
                              <th className="py-3 pr-4 pl-5">GRN Number</th>
                              <th className="px-3 py-3">PO Number</th>
                              <th className="px-3 py-3">Supplier</th>
                              <th className="px-3 py-3">Date</th>
                              <th className="px-3 py-3 text-right">Accepted</th>
                              <th className="px-3 py-3 text-right">Damaged</th>
                              <th className="px-3 py-3 text-right">Value</th>
                              <th className="py-3 pr-5 pl-3 text-right">
                                Action
                              </th>
                            </tr>
                          </thead>

                          <tbody className="divide-y divide-slate-100">
                            {grns.map((grn, idx) => (
                              <motion.tr
                                key={grn._id}
                                {...rowMotion(idx)}
                                className="transition-colors duration-150 hover:bg-slate-50"
                              >
                                <td className="py-3.5 pr-4 pl-5 font-mono text-xs font-semibold whitespace-nowrap text-slate-900">
                                  {grn.grnNumber}
                                </td>
                                <td className="px-3 py-3.5">
                                  <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs whitespace-nowrap text-slate-700">
                                    {grn.purchaseOrderId?.poNumber || "—"}
                                  </span>
                                </td>
                                <td className="px-3 py-3.5 font-medium text-slate-700">
                                  {grn.supplierId?.name || "—"}
                                </td>
                                <td className="px-3 py-3.5 text-xs text-slate-500">
                                  {formatDate(grn.receiptDate)}
                                </td>
                                <td className="px-3 py-3.5 text-right">
                                  <span className="inline-flex rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 tabular-nums ring-1 ring-emerald-100 ring-inset">
                                    +{grn.totalAcceptedQuantity}
                                  </span>
                                </td>
                                <td className="px-3 py-3.5 text-right font-medium text-rose-600 tabular-nums">
                                  {grn.totalDamagedQuantity}
                                </td>
                                <td className="px-3 py-3.5 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                                  {formatCurrency(grn.totalAmount)}
                                </td>
                                <td className="py-3.5 pr-5 pl-3 text-right">
                                  <motion.div
                                    {...liftMotion}
                                    className="inline-flex"
                                  >
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        setViewingGrn(grn);
                                        setViewingGrnId(null);
                                      }}
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                      View
                                    </Button>
                                  </motion.div>
                                </td>
                              </motion.tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* GRN Mobile & Tablet Cards */}
                      <div
                        className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:hidden"
                        data-pagination-content="purchase-grns"
                      >
                        {grns.map((grn, idx) => (
                          <motion.div
                            key={grn._id}
                            {...rowMotion(idx)}
                            className={mobileCardClass}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-sm font-bold break-all text-slate-900">
                                {grn.grnNumber}
                              </span>
                              <Badge tone="success">
                                +{grn.totalAcceptedQuantity} Accepted
                              </Badge>
                            </div>

                            <p className="mt-1.5 text-slate-600">
                              {grn.supplierId?.name} • PO:{" "}
                              {grn.purchaseOrderId?.poNumber}
                            </p>

                            <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2.5">
                              <span className="text-slate-500">
                                {formatDate(grn.receiptDate)}
                              </span>
                              <span className="text-lg font-semibold text-slate-900 tabular-nums">
                                {formatCurrency(grn.totalAmount)}
                              </span>
                            </div>

                            <div className="mt-auto pt-4">
                              <Button
                                variant="outline"
                                size="sm"
                                className="w-full"
                                onClick={() => {
                                  setViewingGrn(grn);
                                  setViewingGrnId(null);
                                }}
                              >
                                View GRN Details
                              </Button>
                            </div>
                          </motion.div>
                        ))}
                      </div>

                      <div className="mt-6 border-t border-slate-100 pt-4">
                        <Pagination
                          page={grnsPagination.page}
                          totalPages={grnsPagination.totalPages}
                          total={grnsPagination.total}
                          onPageChange={setGrnPage}
                          scopeId="purchase-grns"
                          scrollKey={debouncedGrnSearch}
                        />
                      </div>
                    </>
                  )}
                </>
              ) : (
                <>
                  {/* Mobile: search + Filters button (opens bottom sheet) */}
                  <div className="mb-4 flex gap-2 sm:hidden">
                    <div className="group relative min-w-0 flex-1">
                      <Search className={searchIconClass} />
                      <input
                        type="search"
                        value={poSearch}
                        onChange={(e) => {
                          setPoSearch(e.target.value);
                          setPoPage(1);
                        }}
                        placeholder="Search PO number or supplier"
                        className={searchInputClass}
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
                      {activePoFilterCount > 0 && (
                        <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold text-white">
                          {activePoFilterCount}
                        </span>
                      )}
                    </motion.button>
                  </div>

                  {/* Tablet & desktop: always-visible filter bar */}
                  <div className="mb-4 hidden grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid lg:grid-cols-12">
                    <div className="group relative min-w-0 sm:col-span-2 lg:col-span-5">
                      <Search className={searchIconClass} />
                      <input
                        type="search"
                        value={poSearch}
                        onChange={(e) => {
                          setPoSearch(e.target.value);
                          setPoPage(1);
                        }}
                        placeholder="Search PO number or supplier name..."
                        className={searchInputClass}
                      />
                    </div>
                    <div className="min-w-0 lg:col-span-4">
                      {supplierSelect}
                    </div>
                    <div className="min-w-0 lg:col-span-3">{statusSelect}</div>
                  </div>

                  {/* Active filter chips */}
                  <AnimatePresence initial={false}>
                    {hasActivePoFilters && (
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
                            onClick={clearPoFilters}
                            className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Clear Filters
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {loadingOrders ? (
                    <LoadingState label="Loading purchase orders..." />
                  ) : error ? (
                    <ErrorState
                      message={error}
                      onRetry={() => setRefreshTick((t) => t + 1)}
                    />
                  ) : orders.length === 0 ? (
                    <EmptyState
                      title="No purchase orders found"
                      description="Create your first purchase order to restock inventory from a supplier."
                      action={
                        <Button
                          size="sm"
                          onClick={() => {
                            setEditingPo(null);
                            setPoFormOpen(true);
                          }}
                        >
                          <Plus className="h-4 w-4" />
                          Create Purchase Order
                        </Button>
                      }
                    />
                  ) : (
                    <>
                      {/* Desktop Table */}
                      <div
                        className={`hidden lg:block ${tableWrapClass}`}
                        data-pagination-content="purchase-orders"
                      >
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className={tableHeadClass}>
                              <th className="py-3 pr-4 pl-5">PO Number</th>
                              <th className="px-3 py-3">Supplier</th>
                              <th className="px-3 py-3">Date</th>
                              <th className="px-3 py-3 text-center">Items</th>
                              <th className="px-3 py-3 text-right">
                                Total Amount
                              </th>
                              <th className="px-3 py-3 text-center">Status</th>
                              <th className="py-3 pr-5 pl-3 text-right">
                                Actions
                              </th>
                            </tr>
                          </thead>

                          <tbody className="divide-y divide-slate-100">
                            {orders.map((po, idx) => {
                              const canEdit = po.status === "draft";
                              const canApprove = ["draft", "pending"].includes(
                                po.status,
                              );
                              const canReceive = [
                                "approved",
                                "partially_received",
                              ].includes(po.status);
                              const canCancel =
                                ["draft", "pending", "approved"].includes(
                                  po.status,
                                ) &&
                                po.items.every((i) => i.quantityReceived === 0);

                              return (
                                <motion.tr
                                  key={po._id}
                                  {...rowMotion(idx)}
                                  className="transition-colors duration-150 hover:bg-slate-50"
                                >
                                  <td className="py-3.5 pr-4 pl-5 font-mono text-xs font-semibold whitespace-nowrap text-slate-900">
                                    {po.poNumber}
                                  </td>

                                  <td className="px-3 py-3.5 font-medium text-slate-700">
                                    {po.supplierId?.name || "—"}
                                  </td>

                                  <td className="px-3 py-3.5 text-xs text-slate-500">
                                    {formatDate(po.orderDate)}
                                  </td>

                                  <td className="px-3 py-3.5 text-center">
                                    <span className="inline-flex min-w-[2.25rem] justify-center rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums">
                                      {po.items?.length || 0}
                                    </span>
                                  </td>

                                  <td className="px-3 py-3.5 text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                                    {formatCurrency(po.totalAmount)}
                                  </td>

                                  <td className="px-3 py-3.5 text-center">
                                    <PoStatusBadge status={po.status} />
                                  </td>

                                  <td className="py-3.5 pr-5 pl-3 text-right">
                                    <div className="inline-flex items-center gap-0.5">
                                      <motion.button
                                        type="button"
                                        {...iconButtonMotion}
                                        onClick={() => setDetailPoId(po._id)}
                                        className={`${iconBtn} hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-indigo-500`}
                                        title="View PO details"
                                        aria-label="View PO details"
                                      >
                                        <Eye className="h-4 w-4" />
                                      </motion.button>

                                      {canEdit && (
                                        <motion.button
                                          type="button"
                                          {...iconButtonMotion}
                                          onClick={() => {
                                            setEditingPo(po);
                                            setPoFormOpen(true);
                                          }}
                                          className={`${iconBtn} hover:bg-indigo-50 hover:text-indigo-600 focus-visible:ring-indigo-500`}
                                          title="Edit draft"
                                          aria-label="Edit draft"
                                        >
                                          <Edit2 className="h-4 w-4" />
                                        </motion.button>
                                      )}

                                      {canApprove && (
                                        <motion.button
                                          type="button"
                                          {...iconButtonMotion}
                                          onClick={() =>
                                            setConfirmAction({
                                              type: "approve",
                                              po,
                                            })
                                          }
                                          className={`${iconBtn} hover:bg-emerald-50 hover:text-emerald-600 focus-visible:ring-emerald-500`}
                                          title="Approve PO"
                                          aria-label="Approve PO"
                                        >
                                          <CheckCircle className="h-4 w-4" />
                                        </motion.button>
                                      )}

                                      {canReceive && (
                                        <motion.div
                                          {...liftMotion}
                                          className="mx-0.5 inline-flex"
                                        >
                                          <Button
                                            size="sm"
                                            onClick={() => setReceivePo(po)}
                                          >
                                            <PackageCheck className="h-3.5 w-3.5" />
                                            Receive
                                          </Button>
                                        </motion.div>
                                      )}

                                      {canCancel && (
                                        <motion.button
                                          type="button"
                                          {...iconButtonMotion}
                                          onClick={() =>
                                            setConfirmAction({
                                              type: "cancel",
                                              po,
                                            })
                                          }
                                          className={`${iconBtn} hover:bg-rose-50 hover:text-rose-600 focus-visible:ring-rose-500`}
                                          title="Cancel PO"
                                          aria-label="Cancel PO"
                                        >
                                          <XCircle className="h-4 w-4" />
                                        </motion.button>
                                      )}
                                    </div>
                                  </td>
                                </motion.tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile & Tablet Cards */}
                      <div
                        className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:hidden"
                        data-pagination-content="purchase-orders"
                      >
                        {orders.map((po, idx) => {
                          const canApprove = ["draft", "pending"].includes(
                            po.status,
                          );
                          const canReceive = [
                            "approved",
                            "partially_received",
                          ].includes(po.status);

                          return (
                            <motion.div
                              key={po._id}
                              {...rowMotion(idx)}
                              className={mobileCardClass}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-mono text-sm font-bold break-all text-slate-900">
                                    {po.poNumber}
                                  </p>
                                  <p className="mt-0.5 text-slate-600">
                                    {po.supplierId?.name || "—"}
                                  </p>
                                </div>
                                <PoStatusBadge status={po.status} />
                              </div>

                              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2.5">
                                <span className="text-slate-500">
                                  {formatDate(po.orderDate)} •{" "}
                                  {po.items?.length} item(s)
                                </span>
                                <span className="text-lg font-semibold text-slate-900 tabular-nums">
                                  {formatCurrency(po.totalAmount)}
                                </span>
                              </div>

                              <div className="mt-auto pt-4">
                                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="flex-1"
                                    onClick={() => setDetailPoId(po._id)}
                                  >
                                    Details
                                  </Button>

                                  {canApprove && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="flex-1"
                                      onClick={() =>
                                        setConfirmAction({
                                          type: "approve",
                                          po,
                                        })
                                      }
                                    >
                                      Approve
                                    </Button>
                                  )}

                                  {canReceive && (
                                    <Button
                                      size="sm"
                                      className="flex-1"
                                      onClick={() => setReceivePo(po)}
                                    >
                                      Receive Goods
                                    </Button>
                                  )}
                                </div>
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>

                      <div className="mt-6 border-t border-slate-100 pt-4">
                        <Pagination
                          page={ordersPagination.page}
                          totalPages={ordersPagination.totalPages}
                          total={ordersPagination.total}
                          onPageChange={setPoPage}
                          scopeId="purchase-orders"
                          scrollKey={JSON.stringify([
                            debouncedPoSearch,
                            poSupplierFilter,
                            poStatusFilter,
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
                                Supplier
                              </p>
                              {supplierSelect}
                            </div>
                            <div>
                              <p className="mb-1.5 text-sm font-medium text-slate-700">
                                Order Status
                              </p>
                              {statusSelect}
                            </div>
                          </div>

                          <div className="mt-6 grid grid-cols-2 gap-3">
                            <Button variant="outline" onClick={clearPoFilters}>
                              <RotateCcw className="h-4 w-4" />
                              Clear Filters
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

        {/* Modals */}
        <PurchaseOrderFormModal
          isOpen={poFormOpen}
          onClose={() => setPoFormOpen(false)}
          onSubmit={handleSavePo}
          suppliers={suppliers}
          products={products}
          initialPo={editingPo}
          submitting={savingPo}
        />

        <PurchaseOrderDetailModal
          purchaseOrderId={
            notificationTarget?.type === "purchase_order"
              ? notificationTarget.recordId
              : detailPoId
          }
          onClose={() => {
            setDetailPoId(null);
            clearNotificationTarget();
          }}
          onReceiveGoods={(po) => setReceivePo(po)}
        />

        <GrnReceiveModal
          purchaseOrder={receivePo}
          onClose={() => setReceivePo(null)}
          onSubmit={handleCreateGrn}
          submitting={savingGrn}
        />

        <GrnDetailModal
          grn={
            notificationTarget?.type === "goods_receipt"
              ? null
              : viewingGrn
          }
          grnId={
            notificationTarget?.type === "goods_receipt"
              ? notificationTarget.recordId
              : viewingGrnId
          }
          onClose={() => {
            setViewingGrn(null);
            setViewingGrnId(null);
            clearNotificationTarget();
          }}
        />

        <ConfirmDialog
          isOpen={Boolean(confirmAction)}
          onClose={() => setConfirmAction(null)}
          onConfirm={handleConfirmPoAction}
          loading={confirmLoading}
          title={
            confirmAction?.type === "approve"
              ? "Approve Purchase Order"
              : "Cancel Purchase Order"
          }
          message={
            confirmAction?.type === "approve"
              ? `Approve ${confirmAction?.po?.poNumber}? Once approved, goods can be received into inventory.`
              : `Cancel ${confirmAction?.po?.poNumber}? Cancelled orders cannot receive goods.`
          }
          confirmLabel={
            confirmAction?.type === "approve" ? "Approve" : "Cancel Order"
          }
          confirmVariant={
            confirmAction?.type === "approve" ? "primary" : "danger"
          }
        />
      </PageTransition>
    </MotionConfig>
  );
};
