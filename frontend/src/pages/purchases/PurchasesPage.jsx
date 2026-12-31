import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  CheckCircle,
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
  getPurchaseOrderByRequestKey,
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
import { LoadingState, TableSkeleton } from "../../components/common/LoadingState";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { ConfirmDialog } from "../../components/common/ConfirmDialog";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import { Pagination } from "../../components/common/Pagination";
import { useDialogFocus } from "../../components/common/useDialogFocus";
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

const searchInputClass = "sm-input pl-10";

const searchIconClass =
  "pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400 transition-colors group-focus-within:text-primary-600";

const tableWrapClass = "sm-table-wrap";

const mobileCardClass = "sm-mobile-card flex min-w-0 flex-col text-xs";

const EASE = [0.22, 1, 0.36, 1];

const generatePurchaseOrderRequestKey = () =>
  globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;

export const PurchasesPage = () => {
  const reducedMotion = useReducedMotion();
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
  const [noticeTone, setNoticeTone] = useState("success");
  const createRequestKey = useRef("");

  const [poFormOpen, setPoFormOpen] = useState(false);
  const [editingPo, setEditingPo] = useState(null);
  const [savingPo, setSavingPo] = useState(false);
  const [createOutcomeUnknown, setCreateOutcomeUnknown] = useState(false);
  const savingPoRef = useRef(false);
  const uncertainCreateRef = useRef(null);

  const [detailPoId, setDetailPoId] = useState(null);
  const [receivePo, setReceivePo] = useState(null);
  const [savingGrn, setSavingGrn] = useState(false);
  const [viewingGrn, setViewingGrn] = useState(null);
  const [viewingGrnId, setViewingGrnId] = useState(null);

  const [confirmAction, setConfirmAction] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  // UI-only state: mobile filter bottom sheet
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersSheetRef = useRef(null);
  useDialogFocus(filtersOpen, filtersSheetRef, () => setFiltersOpen(false));

  const debouncedPoSearch = useDebounce(poSearch, 300);
  const debouncedGrnSearch = useDebounce(grnSearch, 300);
  const displayedTab = visibleTab || activeTab;
  const openNewPurchaseOrder = () => {
    if (uncertainCreateRef.current) return;
    createRequestKey.current = generatePurchaseOrderRequestKey();
    setCreateOutcomeUnknown(false);
    setEditingPo(null);
    setPoFormOpen(true);
  };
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

  const finishCreatedPurchaseOrder = (po) => {
    const emailDelivery = po.emailDelivery;
    const emailStatus = emailDelivery?.status || "pending";
    const emailMessage =
      emailStatus === "sent"
        ? `Supplier email sent to ${emailDelivery.recipient}.`
        : emailStatus === "failed"
          ? `Supplier email failed: ${emailDelivery.lastError || "Retry from Purchase Order details."}`
          : emailStatus === "sending"
            ? "Supplier email is being sent."
            : "Supplier email is queued for delivery.";

    setNoticeTone(emailStatus === "sent" ? "success" : "warning");
    setNotice(`Purchase order ${po.poNumber} saved. ${emailMessage}`);
    setPoFormOpen(false);
    setDetailPoId(po._id);
    setRefreshTick((current) => current + 1);
    createRequestKey.current = generatePurchaseOrderRequestKey();
    uncertainCreateRef.current = null;
    setCreateOutcomeUnknown(false);
  };

  const handleSavePo = async (payload) => {
    if (savingPoRef.current) return;
    savingPoRef.current = true;
    setSavingPo(true);

    try {
      if (editingPo) {
        const res = await updatePurchaseOrder(editingPo._id, payload);
        setNoticeTone("success");
        setNotice(`Purchase order ${res.data.purchaseOrder.poNumber} updated.`);
      } else {
        const requestKey = uncertainCreateRef.current?.requestKey ||
          createRequestKey.current;
        const requestPayload = uncertainCreateRef.current?.payload || payload;

        if (uncertainCreateRef.current) {
          try {
            const status = await getPurchaseOrderByRequestKey(requestKey);
            finishCreatedPurchaseOrder(status.data.purchaseOrder);
            return;
          } catch (statusError) {
            if (statusError.status !== 404) {
              throw new Error(
                "Purchase Order status could not be verified. Keep this form open and retry to safely check the same request.",
                { cause: statusError }
              );
            }
          }
        }

        try {
          const res = await createPurchaseOrder(requestPayload, requestKey);
          finishCreatedPurchaseOrder(res.data.purchaseOrder);
        } catch (requestError) {
          const outcomeMayBeUnknown =
            ["ECONNABORTED", "ETIMEDOUT", "ERR_NETWORK"].includes(
              requestError.code
            ) ||
            !requestError.status ||
            requestError.status >= 500;
          if (!outcomeMayBeUnknown) throw requestError;

          console.warn("[PurchaseOrders] Create request outcome is uncertain", {
            method: requestError.method || "POST",
            url: requestError.requestUrl || "/purchase-orders",
            code: requestError.code || "HTTP_ERROR",
            timeoutMs: requestError.timeout
          });
          uncertainCreateRef.current = { requestKey, payload: requestPayload };
          setCreateOutcomeUnknown(true);

          try {
            const status = await getPurchaseOrderByRequestKey(requestKey);
            finishCreatedPurchaseOrder(status.data.purchaseOrder);
          } catch (statusError) {
            const message =
              statusError.status === 404
                ? "The Purchase Order request timed out and is not visible yet. Retry this same request; it reuses its idempotency key and cannot create a duplicate."
                : "The Purchase Order request timed out and its status could not be confirmed. Keep this form open and retry to safely check the same request.";
            throw new Error(message, { cause: statusError });
          }
        }
      }

      if (editingPo) {
        setPoFormOpen(false);
        setRefreshTick((current) => current + 1);
      }
    } finally {
      savingPoRef.current = false;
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
        setNoticeTone("success");
        setNotice(`Purchase order ${confirmAction.po.poNumber} approved.`);
      } else {
        await cancelPurchaseOrder(confirmAction.po._id);
        setNoticeTone("success");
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

      setNoticeTone("success");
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
                onClick={openNewPurchaseOrder}
              >
                <Plus className="h-4 w-4" />
                Create Purchase Order
              </Button>
            }
          />

          {/* Success Notice */}
          <NoticeBanner
            message={notice}
            tone={noticeTone}
            onDismiss={() => setNotice("")}
          />

          <AnimatedCard>
            {/* Tabs */}
            <div className="no-scrollbar mb-5 overflow-x-auto pb-1">
              <div className="inline-flex gap-1 rounded-control border border-outline bg-surface-muted p-1">
                {TABS.map(({ key, label, icon: Icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (key === "grns") setLoadingGrns(true);
                      clearNotificationTarget();
                      setActiveTab(key);
                    }}
                    className={`relative inline-flex min-h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-inset sm:px-4 ${
                      displayedTab === key
                        ? "text-white"
                        : "text-neutral-600 hover:bg-surface hover:text-content"
                    }`}
                  >
                    {displayedTab === key && (
                      <motion.span
                        layoutId={reducedMotion ? undefined : "purchases-tab-indicator"}
                        className="absolute inset-0 rounded-lg bg-primary-600 shadow-xs"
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
                  </button>
                ))}
              </div>
            </div>

            <motion.div
              key={displayedTab}
              initial={reducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
            >
              {displayedTab === "grns" ? (
                <>
                  {/* GRN Search */}
                  <div className="sm-filter-bar mb-4">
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
                    <>
                      <div className="hidden lg:block">
                        <TableSkeleton rows={6} columns={8} />
                      </div>
                      <div className="lg:hidden">
                        <LoadingState label="Loading GRN history..." />
                      </div>
                    </>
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
                        <table className="sm-table">
                          <thead>
                            <tr>
                              <th className="pl-5">GRN Number</th>
                              <th>PO Number</th>
                              <th>Supplier</th>
                              <th>Date</th>
                              <th className="text-right">Accepted</th>
                              <th className="text-right">Damaged</th>
                              <th className="text-right">Value</th>
                              <th className="pr-5 text-right">Action</th>
                            </tr>
                          </thead>

                          <tbody>
                            {grns.map((grn) => (
                              <tr key={grn._id}>
                                <td className="pl-5 font-mono text-xs font-semibold whitespace-nowrap text-content">
                                  {grn.grnNumber}
                                </td>
                                <td>
                                  <span className="rounded-md bg-neutral-100 px-2 py-1 font-mono text-xs whitespace-nowrap text-neutral-700">
                                    {grn.purchaseOrderId?.poNumber || "—"}
                                  </span>
                                </td>
                                <td className="font-medium text-neutral-700">
                                  {grn.supplierId?.name || "—"}
                                </td>
                                <td className="text-xs text-content-muted">
                                  {formatDate(grn.receiptDate)}
                                </td>
                                <td className="text-right">
                                  <span className="inline-flex rounded-md bg-success-50 px-2 py-1 text-xs font-semibold text-success-700 tabular-nums ring-1 ring-success-200/70 ring-inset">
                                    +{grn.totalAcceptedQuantity}
                                  </span>
                                </td>
                                <td className="text-right font-medium text-danger-700 tabular-nums">
                                  {grn.totalDamagedQuantity}
                                </td>
                                <td className="text-right font-semibold whitespace-nowrap text-content tabular-nums">
                                  {formatCurrency(grn.totalAmount)}
                                </td>
                                <td className="pr-5 text-right">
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
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* GRN Mobile & Tablet Cards */}
                      <div
                        className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:hidden"
                        data-pagination-content="purchase-grns"
                      >
                        {grns.map((grn) => (
                          <div
                            key={grn._id}
                            className={mobileCardClass}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-sm font-bold break-all text-content">
                                {grn.grnNumber}
                              </span>
                              <Badge tone="success">
                                +{grn.totalAcceptedQuantity} Accepted
                              </Badge>
                            </div>

                            <p className="mt-1.5 text-neutral-600">
                              {grn.supplierId?.name} · PO:{" "}
                              {grn.purchaseOrderId?.poNumber}
                            </p>

                            <div className="mt-3 flex items-center justify-between gap-2 rounded-control bg-surface-muted px-3 py-2.5">
                              <span className="text-content-muted">
                                {formatDate(grn.receiptDate)}
                              </span>
                              <span className="text-base font-semibold text-content tabular-nums">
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
                          </div>
                        ))}
                      </div>

                      <Pagination
                        page={grnsPagination.page}
                        totalPages={grnsPagination.totalPages}
                        total={grnsPagination.total}
                        onPageChange={setGrnPage}
                        scopeId="purchase-grns"
                        scrollKey={debouncedGrnSearch}
                      />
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
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(true)}
                      aria-haspopup="dialog"
                      className="relative inline-flex h-11 shrink-0 items-center gap-2 rounded-control border border-outline bg-surface px-3.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                      Filters
                      {activePoFilterCount > 0 && (
                        <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-semibold text-white">
                          {activePoFilterCount}
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Tablet & desktop: always-visible filter bar */}
                  <div className="sm-filter-bar mb-4 hidden grid-cols-2 gap-3 sm:grid lg:grid-cols-12">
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
                        initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                        transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
                        className="mb-4 overflow-hidden"
                      >
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {activeChips.map((chip) => (
                            <span
                              key={chip.key}
                              className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary-50 py-1 pr-1 pl-3 text-xs font-medium text-primary-700 ring-1 ring-primary-100 ring-inset"
                            >
                              <span className="truncate">{chip.label}</span>
                              <button
                                type="button"
                                onClick={chip.onRemove}
                                aria-label={`Remove filter ${chip.label}`}
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-primary-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                          <button
                            type="button"
                            onClick={clearPoFilters}
                            className="inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-neutral-600 transition-colors hover:bg-neutral-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Clear Filters
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {loadingOrders ? (
                    <>
                      <div className="hidden lg:block">
                        <TableSkeleton rows={6} columns={7} />
                      </div>
                      <div className="lg:hidden">
                        <LoadingState label="Loading purchase orders..." />
                      </div>
                    </>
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
                          onClick={openNewPurchaseOrder}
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
                        <table className="sm-table">
                          <thead>
                            <tr>
                              <th className="pl-5">PO Number</th>
                              <th>Supplier</th>
                              <th>Date</th>
                              <th className="text-center">Items</th>
                              <th className="text-right">Total Amount</th>
                              <th className="text-center">Status</th>
                              <th className="pr-5 text-right">Actions</th>
                            </tr>
                          </thead>

                          <tbody>
                            {orders.map((po) => {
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
                                <tr key={po._id}>
                                  <td className="pl-5">
                                    <div className="space-y-1">
                                      <p className="font-mono text-xs font-semibold whitespace-nowrap text-content">
                                        {po.poNumber}
                                      </p>
                                      <Badge
                                        tone={
                                          po.emailDelivery?.status === "sent"
                                            ? "success"
                                            : po.emailDelivery?.status === "failed"
                                              ? "danger"
                                              : "warning"
                                        }
                                      >
                                        Email {po.emailDelivery?.status || "pending"}
                                      </Badge>
                                    </div>
                                  </td>

                                  <td className="font-medium text-neutral-700">
                                    {po.supplierId?.name || "—"}
                                  </td>

                                  <td className="text-xs text-content-muted">
                                    {formatDate(po.orderDate)}
                                  </td>

                                  <td className="text-center">
                                    <span className="inline-flex min-w-[2.25rem] justify-center rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-semibold text-neutral-700 tabular-nums">
                                      {po.items?.length || 0}
                                    </span>
                                  </td>

                                  <td className="text-right font-semibold whitespace-nowrap text-content tabular-nums">
                                    {formatCurrency(po.totalAmount)}
                                  </td>

                                  <td className="text-center">
                                    <PoStatusBadge status={po.status} />
                                  </td>

                                  <td className="pr-5 text-right">
                                    <div className="inline-flex items-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() => setDetailPoId(po._id)}
                                        className="sm-icon-btn"
                                        title="View PO details"
                                        aria-label="View PO details"
                                      >
                                        <Eye className="h-4 w-4" />
                                      </button>

                                      {canEdit && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingPo(po);
                                            setPoFormOpen(true);
                                          }}
                                          className="sm-icon-btn hover:bg-primary-50 hover:text-primary-700"
                                          title="Edit draft"
                                          aria-label="Edit draft"
                                        >
                                          <Edit2 className="h-4 w-4" />
                                        </button>
                                      )}

                                      {canApprove && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setConfirmAction({
                                              type: "approve",
                                              po,
                                            })
                                          }
                                          className="sm-icon-btn hover:bg-success-50 hover:text-success-700"
                                          title="Approve PO"
                                          aria-label="Approve PO"
                                        >
                                          <CheckCircle className="h-4 w-4" />
                                        </button>
                                      )}

                                      {canReceive && (
                                        <div className="mx-0.5 inline-flex">
                                          <Button
                                            size="sm"
                                            onClick={() => setReceivePo(po)}
                                          >
                                            <PackageCheck className="h-3.5 w-3.5" />
                                            Receive
                                          </Button>
                                        </div>
                                      )}

                                      {canCancel && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setConfirmAction({
                                              type: "cancel",
                                              po,
                                            })
                                          }
                                          className="sm-icon-btn hover:bg-danger-50 hover:text-danger-700"
                                          title="Cancel PO"
                                          aria-label="Cancel PO"
                                        >
                                          <XCircle className="h-4 w-4" />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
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
                        {orders.map((po) => {
                          const canApprove = ["draft", "pending"].includes(
                            po.status,
                          );
                          const canReceive = [
                            "approved",
                            "partially_received",
                          ].includes(po.status);

                          return (
                            <div
                              key={po._id}
                              className={mobileCardClass}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-mono text-sm font-bold break-all text-content">
                                    {po.poNumber}
                                  </p>
                                  <p className="mt-0.5 text-neutral-600">
                                    {po.supplierId?.name || "—"}
                                  </p>
                                  <Badge
                                    className="mt-2"
                                    tone={
                                      po.emailDelivery?.status === "sent"
                                        ? "success"
                                        : po.emailDelivery?.status === "failed"
                                          ? "danger"
                                          : "warning"
                                    }
                                  >
                                    Supplier email {po.emailDelivery?.status || "pending"}
                                  </Badge>
                                </div>
                                <PoStatusBadge status={po.status} />
                              </div>

                              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-muted px-3 py-2.5">
                                <span className="text-content-muted">
                                  {formatDate(po.orderDate)} ·{" "}
                                  {po.items?.length} item(s)
                                </span>
                                <span className="text-base font-semibold text-content tabular-nums">
                                  {formatCurrency(po.totalAmount)}
                                </span>
                              </div>

                              <div className="mt-auto pt-4">
                                <div className="grid grid-cols-2 gap-2 border-t border-neutral-100 pt-3">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="w-full"
                                    onClick={() => setDetailPoId(po._id)}
                                  >
                                    Details
                                  </Button>

                                  {canApprove && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="w-full"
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
                                      className="w-full"
                                      onClick={() => setReceivePo(po)}
                                    >
                                      Receive Goods
                                    </Button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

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
                    </>
                  )}

                  {/* Mobile filter bottom sheet */}
                  <AnimatePresence>
                    {filtersOpen && (
                      <>
                        <motion.div
                          key="filters-backdrop"
                          className="fixed inset-0 z-40 bg-neutral-900/40 backdrop-blur-[2px] sm:hidden"
                          initial={reducedMotion ? false : { opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={reducedMotion ? undefined : { opacity: 0 }}
                          transition={{ duration: reducedMotion ? 0 : 0.18 }}
                          onClick={() => setFiltersOpen(false)}
                        />
                        <motion.div
                          ref={filtersSheetRef}
                          tabIndex={-1}
                          key="filters-sheet"
                          role="dialog"
                          aria-modal="true"
                          aria-label="Filters"
                          className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-2xl border-t border-outline bg-surface px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-overlay sm:hidden"
                          initial={reducedMotion ? false : { y: "100%" }}
                          animate={{ y: 0 }}
                          exit={reducedMotion ? undefined : { y: "100%" }}
                          transition={{ duration: reducedMotion ? 0 : 0.24, ease: EASE }}
                        >
                          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-neutral-200" />
                          <div className="mb-4 flex items-center justify-between">
                            <h2 className="text-base font-semibold text-content">
                              Filters
                            </h2>
                            <button
                              type="button"
                              onClick={() => setFiltersOpen(false)}
                              aria-label="Close filters"
                              className="sm-icon-btn"
                            >
                              <X className="h-4.5 w-4.5" />
                            </button>
                          </div>

                          <div className="space-y-4">
                            <div>
                              <p className="mb-1.5 text-xs font-medium text-neutral-700">
                                Supplier
                              </p>
                              {supplierSelect}
                            </div>
                            <div>
                              <p className="mb-1.5 text-xs font-medium text-neutral-700">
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
          submissionUncertain={createOutcomeUnknown}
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
          onEmailResent={() => setOrdersRefreshTick((current) => current + 1)}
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
