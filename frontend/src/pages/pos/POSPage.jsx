import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  Menu,
  PauseCircle,
  Search,
  ShoppingCart,
} from "lucide-react";
import {
  createHeldBill,
  deleteHeldBill,
  getHeldBills,
  resumeHeldBill,
} from "../../api/heldBills.api";
import { getCategories } from "../../api/category.api";
import { getProducts } from "../../api/product.api";
import { lookupProductByBarcode } from "../../api/barcode.api";
import { BarcodeScannerInput } from "../../components/pos/BarcodeScannerInput";
import { CameraBarcodeScanner } from "../../components/pos/CameraBarcodeScanner";
import { HeldBillsModal } from "../../components/pos/HeldBillsModal";
import { HoldBillModal } from "../../components/pos/HoldBillModal";
import {
  PosCartPanel,
  PosDiscountEditor,
} from "../../components/pos/PosCartPanel";
import { ProductSearchPanel } from "../../components/pos/ProductSearchPanel";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import { ROLES } from "../../constants/roles";
import { PageTransition } from "../../components/motion/PageTransition";
import { useDebounce } from "../../hooks/useDebounce";
import { useAuthStore } from "../../store/useAuthStore";
import { useHeldBillsStore } from "../../store/useHeldBillsStore";
import { useUiStore } from "../../store/useUiStore";
import {
  calculatePosTotals,
  getPosCartOwnerId,
  reconcileCartWithInventory,
  usePosCartStore,
} from "../../store/usePosCartStore";
import {
  createBarcodeLookupCoordinator,
  lookupAndAddScannedProduct
} from "../../utils/barcodeScanner";
import {
  fetchCartInventory,
  getCartValidationIssues,
} from "../../utils/posCartValidation";
import { formatCurrency } from "../../utils/formatCurrency";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";

// ---------------------------------------------------------------------------
// UI-only helpers (no logic): animation presets, style tokens, small layout bits
// ---------------------------------------------------------------------------

// One calm entrance for the three main blocks
const revealMotion = (delay) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] },
});

// Press/hover feedback; switched off while a control is disabled
const pressMotion = (disabled) => ({
  whileHover: disabled ? undefined : { y: -1 },
  whileTap: disabled ? undefined : { scale: 0.97 },
  transition: { type: "spring", stiffness: 500, damping: 30 },
});

// Hides scrollbars here and in all descendants; scrolling still works
const HIDE_SCROLLBARS =
  "[scrollbar-width:none] [&_*]:[scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&_*::-webkit-scrollbar]:hidden";

// Shared surface style for the three main cards
const CARD_SURFACE =
  "rounded-card border border-outline bg-surface shadow-card";
const EMPTY_CART_ITEMS = [];

// Responsive spacing helpers
const POS_HEADER_PADDING = "p-2.5 sm:p-3 lg:p-4";

export const POSPage = () => {
  const reducedMotion = useReducedMotion();
  const location = useLocation();
  const navigate = useNavigate();
  const setMobileNavOpen = useUiStore((state) => state.setMobileNavOpen);
  const [findProductsOpen, setFindProductsOpen] = useState(false);
  const [discountModalOpen, setDiscountModalOpen] = useState(false);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [lookupScannedBarcode] = useState(() =>
    createBarcodeLookupCoordinator(lookupProductByBarcode)
  );
  const [categoryFilter, setCategoryFilter] = useState("");
  const [productPage, setProductPage] = useState(1);
  const [categories, setCategories] = useState([]);
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [categoriesError, setCategoriesError] = useState("");
  const [productRequest, setProductRequest] = useState({
    key: null,
    products: [],
    pagination: null,
    error: "",
  });
  const [refreshKey, setRefreshKey] = useState(0);
  const [cartInventoryRefreshKey, setCartInventoryRefreshKey] = useState(0);
  const lastCartInventoryRefreshKeyRef = useRef(0);
  const [notice, setNotice] = useState(null);
  const [heldBillsError, setHeldBillsError] = useState("");
  const [loadingHeldBills, setLoadingHeldBills] = useState(false);
  const [heldBillsModalOpen, setHeldBillsModalOpen] = useState(false);
  const [holdModalOpen, setHoldModalOpen] = useState(false);
  const [holdingBill, setHoldingBill] = useState(false);
  const [holdBillError, setHoldBillError] = useState("");
  const holdInFlightRef = useRef(false);
  const resumeInFlightRef = useRef(false);
  const posActiveRef = useRef(true);
  const requestKey = `${findProductsOpen}:${debouncedSearch}:${categoryFilter}:${productPage}:${refreshKey}`;
  const requestIsCurrent = productRequest.key === requestKey;
  const products = requestIsCurrent ? productRequest.products : [];
  const productPagination = requestIsCurrent ? productRequest.pagination : null;
  const productError = requestIsCurrent ? productRequest.error : "";
  const loadingProducts = findProductsOpen && !requestIsCurrent;

  const storedCartItems = usePosCartStore((state) => state.items);
  const cartOwnerId = usePosCartStore((state) => state.cartOwnerId);
  const cartNeedsRevalidation = usePosCartStore(
    (state) => state.cartNeedsRevalidation,
  );
  const storedCartDiscount = usePosCartStore((state) => state.discount);
  const checkoutAttempt = usePosCartStore((state) => state.checkoutAttempt);
  const addProduct = usePosCartStore((state) => state.addProduct);
  const setCartOwner = usePosCartStore((state) => state.setCartOwner);
  const resetCartForLogout = usePosCartStore((state) => state.resetForLogout);
  const setRevalidatedItems = usePosCartStore(
    (state) => state.setRevalidatedItems,
  );
  const setCartDiscount = usePosCartStore((state) => state.setDiscount);
  const setQuantity = usePosCartStore((state) => state.setQuantity);
  const removeProduct = usePosCartStore((state) => state.removeProduct);
  const clearCart = usePosCartStore((state) => state.clearCart);
  const restoreHeldCart = usePosCartStore((state) => state.restoreHeldCart);
  const cachedHeldBills = useHeldBillsStore((state) => state.heldBills);
  const heldBillsOwnerId = useHeldBillsStore((state) => state.ownerId);
  const heldBillsHasSyncedOnce = useHeldBillsStore(
    (state) => state.hasSyncedOnce,
  );
  const setHeldBillsOwner = useHeldBillsStore((state) => state.setOwner);
  const resetHeldBillsForLogout = useHeldBillsStore(
    (state) => state.resetForLogout,
  );
  const setHeldBillsForOwner = useHeldBillsStore((state) => state.setHeldBills);
  const prependHeldBillToCache = useHeldBillsStore(
    (state) => state.prependHeldBill,
  );
  const removeHeldBillFromCache = useHeldBillsStore(
    (state) => state.removeHeldBill,
  );
  const user = useAuthStore((state) => state.user);
  const isBootstrapping = useAuthStore((state) => state.isBootstrapping);
  const isVerifyingSession = useAuthStore((state) => state.isVerifyingSession);
  const userId = getPosCartOwnerId(user);
  const cartOwnerMatches = Boolean(userId && cartOwnerId === userId);
  const cartReady =
    cartOwnerMatches && !cartNeedsRevalidation && !isVerifyingSession;
  const cartItems = cartOwnerMatches ? storedCartItems : EMPTY_CART_ITEMS;
  const cartDiscount = cartOwnerMatches ? storedCartDiscount : null;
  const canApplyDiscount = [ROLES.ADMIN, ROLES.STORE_MANAGER].includes(
    user?.role,
  );
  const activeDiscount = canApplyDiscount ? cartDiscount : null;
  const totals = useMemo(
    () => calculatePosTotals(cartItems, activeDiscount),
    [activeDiscount, cartItems],
  );
  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems],
  );
  const cartValidationIssues = useMemo(
    () => getCartValidationIssues(cartItems),
    [cartItems],
  );
  const heldBillsForOwner =
    userId && heldBillsOwnerId === userId ? cachedHeldBills : [];
  const cartActionsDisabled = holdingBill || !cartOwnerMatches;
  const scannerDisabled = cartActionsDisabled || !cartReady;

  useEffect(() => {
    posActiveRef.current = true;
    return () => {
      posActiveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (isBootstrapping) return;

    if (!userId) {
      const hasCartState =
        cartOwnerId !== null ||
        storedCartItems.length > 0 ||
        storedCartDiscount !== null ||
        checkoutAttempt !== null ||
        cartNeedsRevalidation;
      if (hasCartState) resetCartForLogout();
      return;
    }

    if (cartOwnerId !== userId) {
      setCartOwner(userId);
      return;
    }

    if (
      !cartNeedsRevalidation &&
      cartInventoryRefreshKey <= lastCartInventoryRefreshKeyRef.current
    ) {
      return;
    }
    lastCartInventoryRefreshKeyRef.current = cartInventoryRefreshKey;
    if (storedCartItems.length === 0) {
      setRevalidatedItems([]);
      return;
    }

    let active = true;

    fetchCartInventory(storedCartItems)
      .then((inventoryDetails) => {
        if (!active) return;
        const result = reconcileCartWithInventory(
          storedCartItems,
          inventoryDetails,
        );
        setRevalidatedItems(result.items);
        if (result.removedCount > 0 || result.invalidItems.length > 0) {
          const messages = [];
          if (result.removedCount > 0) {
            messages.push(
              `${result.removedCount} unavailable saved product(s) were removed.`,
            );
          }
          if (result.invalidItems.length > 0) {
            messages.push(
              "Some saved quantities exceed current stock or inventory records need review. Adjust or remove those items before checkout.",
            );
          }
          setNotice({ tone: "error", message: messages.join(" ") });
        } else {
          setNotice(null);
        }
      })
      .catch(() => {
        if (active) {
          setNotice({
            tone: "error",
            message:
              "Could not refresh saved cart products and stock. The saved cart was kept; reload the POS page to retry.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [
    cartNeedsRevalidation,
    cartOwnerId,
    checkoutAttempt,
    isBootstrapping,
    cartInventoryRefreshKey,
    refreshKey,
    resetCartForLogout,
    setCartOwner,
    setRevalidatedItems,
    storedCartDiscount,
    storedCartItems,
    userId,
  ]);

  useEffect(() => {
    if (!findProductsOpen) return undefined;

    let active = true;
    const controller = new AbortController();

    getProducts({
      search: debouncedSearch,
      view: "pos",
      categoryId: categoryFilter,
      isActive: "true",
      includeAvailableStock: "true",
      page: productPage,
      limit: 24,
      sortBy: "name",
      sortOrder: "asc",
    }, { signal: controller.signal })
      .then((response) => {
        if (active) {
          setProductRequest({
            key: requestKey,
            products: response.data.products || [],
            pagination: response.data.pagination || null,
            error: "",
          });
        }
      })
      .catch((error) => {
        if (active) {
          setProductRequest({
            key: requestKey,
            products: [],
            pagination: null,
            error: error.message || "Unable to load products.",
          });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    categoryFilter,
    debouncedSearch,
    findProductsOpen,
    productPage,
    refreshKey,
    requestKey,
  ]);

  const refreshHeldBills = useCallback(async () => {
    if (!userId) return;

    setLoadingHeldBills(true);
    setHeldBillsError("");
    try {
      const response = await getHeldBills();
      setHeldBillsForOwner(userId, response.data?.heldBills || []);
    } catch (error) {
      setHeldBillsError(error.message || "Unable to load held bills.");
    } finally {
      setLoadingHeldBills(false);
    }
  }, [setHeldBillsForOwner, userId]);

  useEffect(() => {
    if (isBootstrapping) return;

    if (!userId) {
      if (heldBillsOwnerId !== null || cachedHeldBills.length > 0) {
        resetHeldBillsForLogout();
      }
      return;
    }

    if (heldBillsOwnerId !== userId) {
      setHeldBillsOwner(userId);
      return;
    }

    if (heldBillsHasSyncedOnce) return;

    let active = true;

    getHeldBills()
      .then((response) => {
        if (active) {
          setHeldBillsError("");
          setHeldBillsForOwner(userId, response.data?.heldBills || []);
        }
      })
      .catch((error) => {
        if (active) {
          setHeldBillsError(error.message || "Unable to load held bills.");
        }
      });

    return () => {
      active = false;
    };
  }, [
    cachedHeldBills.length,
    heldBillsHasSyncedOnce,
    heldBillsOwnerId,
    isBootstrapping,
    resetHeldBillsForLogout,
    setHeldBillsForOwner,
    setHeldBillsOwner,
    userId,
  ]);

  const handleAddFromSearch = useCallback(
    (product) => {
      if (holdingBill) return;
      if (!cartOwnerMatches) {
        setNotice({
          tone: "error",
          message: "Wait for your POS cart to initialize before adding products.",
        });
        return;
      }
      const result = addProduct(product);
      setNotice({
        tone: result.ok ? "success" : "error",
        message: result.ok ? `${product.name} added to cart.` : result.message,
      });
    },
    [addProduct, cartOwnerMatches, holdingBill],
  );

  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError("");
    try {
      const response = await getCategories({ isActive: "all", limit: 100 });
      setCategories(response.data?.categories || []);
      setCategoriesLoaded(true);
    } catch (error) {
      setCategoriesError(error.message || "Unable to load categories.");
    } finally {
      setCategoriesLoading(false);
    }
  }, []);
  const refreshProductData = useCallback(
    () => {
      setRefreshKey((current) => current + 1);
      setCartInventoryRefreshKey((current) => current + 1);
    },
    [],
  );
  const refreshCategories = useCallback(() => {
    if (categoriesLoaded || findProductsOpen) void loadCategories();
    setRefreshKey((current) => current + 1);
    setCartInventoryRefreshKey((current) => current + 1);
  }, [categoriesLoaded, findProductsOpen, loadCategories]);
  useDashboardSync(
    [DASHBOARD_EVENTS.PRODUCTS_CHANGED, DASHBOARD_EVENTS.INVENTORY_CHANGED],
    refreshProductData,
  );
  useDashboardSync([DASHBOARD_EVENTS.CATEGORIES_CHANGED], refreshCategories);
  useDashboardSync([DASHBOARD_EVENTS.HELD_BILLS_CHANGED], refreshHeldBills);

  const handleOpenFindProducts = () => {
    setFindProductsOpen(true);
    setRefreshKey((current) => current + 1);
    if (!categoriesLoaded && !categoriesLoading) {
      loadCategories();
    }
  };

  const handleScan = useCallback(
    (barcode) => {
      if (!cartReady) {
        return Promise.reject(
          new Error("Wait for your POS cart to finish loading before scanning."),
        );
      }
      return lookupAndAddScannedProduct({
        barcode,
        lookupProduct: lookupScannedBarcode,
        addProduct,
        canAdd: () =>
          posActiveRef.current &&
          !holdInFlightRef.current &&
          cartReady,
      });
    },
    [addProduct, cartReady, lookupScannedBarcode],
  );

  const handleProceedToCheckout = () => {
    if (holdInFlightRef.current || !cartReady || cartItems.length === 0) {
      return;
    }
    if (totals.discountError) {
      setNotice({ tone: "error", message: totals.discountError });
      return;
    }
    if (cartValidationIssues.length > 0) {
      setNotice({
        tone: "error",
        message:
          "Current stock or inventory records do not support this cart. Reduce or remove the affected quantities before checkout.",
      });
      return;
    }
    navigate("/pos/checkout", {
      state: { backgroundLocation: location },
    });
  };

  const handleSearchChange = (value) => {
    setSearch(value);
    setProductPage(1);
    setNotice(null);
  };

  const handleQuantityChange = useCallback(
    (productId, quantity) =>
      holdInFlightRef.current || !cartOwnerMatches
        ? { ok: false, message: "Hold operation is in progress." }
        : setQuantity(productId, quantity),
    [cartOwnerMatches, setQuantity],
  );
  const handleRemoveProduct = useCallback(
    (productId) => {
      if (!holdInFlightRef.current && cartOwnerMatches) removeProduct(productId);
    },
    [cartOwnerMatches, removeProduct],
  );
  const handleClearCart = () => {
    if (!holdInFlightRef.current && cartOwnerMatches) clearCart();
  };

  const handleOpenHoldModal = () => {
    if (holdInFlightRef.current || !cartReady || cartItems.length === 0) {
      return;
    }
    if (totals.discountError) {
      setNotice({ tone: "error", message: totals.discountError });
      return;
    }
    setHoldBillError("");
    setHoldModalOpen(true);
  };

  const handleHoldBill = async (note) => {
    if (holdInFlightRef.current || !cartReady || cartItems.length === 0) {
      return false;
    }
    if (totals.discountError) {
      setHoldBillError(totals.discountError);
      return false;
    }

    holdInFlightRef.current = true;
    setHoldingBill(true);
    setHoldBillError("");
    try {
      const payload = {
        items: cartItems.map(({ productId, quantity }) => ({
          productId,
          quantity,
        })),
        ...(activeDiscount ? { discount: activeDiscount } : {}),
        ...(note ? { note } : {}),
      };
      const response = await createHeldBill(payload);
      const heldBill = response.data?.heldBill;
      if (!heldBill?._id) {
        throw new Error("Unable to save held bill.");
      }

      prependHeldBillToCache(userId, heldBill);
      clearCart();
      setHoldModalOpen(false);
      setNotice({
        tone: "success",
        message: `Bill ${heldBill.holdNumber} placed on hold.`,
      });
      return true;
    } catch (error) {
      setHoldBillError(error.message || "Unable to place bill on hold.");
      return false;
    } finally {
      holdInFlightRef.current = false;
      setHoldingBill(false);
    }
  };

  const handleOpenHeldBills = () => {
    setHeldBillsModalOpen(true);
    if (!heldBillsHasSyncedOnce || heldBillsError) {
      refreshHeldBills();
    }
  };

  const handleResumeHeldBill = async (heldBillId) => {
    if (resumeInFlightRef.current || holdInFlightRef.current) return;
    resumeInFlightRef.current = true;
    try {
      const response = await resumeHeldBill(heldBillId);
      const {
        heldBill,
        items: restoredItems = [],
        discount = null,
        removedItems = [],
        warnings = [],
      } = response.data || {};

      restoreHeldCart({ items: restoredItems, discount });
      removeHeldBillFromCache(heldBillId);
      setHeldBillsModalOpen(false);

      if (removedItems.length > 0 || warnings.length > 0) {
        const parts = [];
        if (removedItems.length > 0) {
          parts.push(
            `${removedItems.length} unavailable/inactive product(s) were excluded (${removedItems.map((item) => item.productName).join(", ")}).`,
          );
        }
        if (warnings.length > 0) {
          parts.push(warnings.join(" "));
        }
        setNotice({
          tone: "error",
          message: `Resumed ${heldBill?.holdNumber || "held bill"} with updates: ${parts.join(" ")}`,
        });
      } else {
        setNotice({
          tone: "success",
          message: `Held bill ${heldBill?.holdNumber || ""} resumed.`,
        });
      }
    } catch (error) {
      refreshHeldBills();
      throw error;
    } finally {
      resumeInFlightRef.current = false;
    }
  };

  const handleDeleteHeldBill = async (heldBillId) => {
    try {
      const response = await deleteHeldBill(heldBillId);
      const cancelledBill = response.data?.heldBill;
      removeHeldBillFromCache(heldBillId);
      setNotice({
        tone: "info",
        message: `Held bill ${cancelledBill?.holdNumber || ""} cancelled.`,
      });
    } catch (error) {
      refreshHeldBills();
      throw error;
    }
  };

  // UI-only derived values
  const checkoutBlocked =
    cartActionsDisabled || !cartReady || cartValidationIssues.length > 0;

  return (
    <PageTransition>
      <MotionConfig reducedMotion="user">
        <div
          className="mx-auto flex min-h-dvh w-full max-w-none flex-col gap-2.5 p-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] pr-[max(0.625rem,env(safe-area-inset-right))] pl-[max(0.625rem,env(safe-area-inset-left))] sm:gap-3 sm:p-3.5 lg:h-dvh lg:overflow-hidden lg:p-4"
        >
          {/* Billing toolbar: terminal identity, scan first, then quick actions */}
          <motion.header
            {...(reducedMotion ? {} : revealMotion(0))}
            className={`shrink-0 ${POS_HEADER_PADDING} ${CARD_SURFACE}`}
          >
            <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-2.5 lg:gap-3 lg:gap-4">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control text-neutral-600 transition-colors hover:bg-neutral-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 active:scale-95 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="hidden items-center gap-2.5 pr-1 2xl:flex">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 text-white shadow-[0_2px_8px_-2px_rgb(79_70_229_/_0.45)] ring-1 ring-inset ring-white/20">
                  <ShoppingCart className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="leading-tight">
                  <p className="text-xs font-bold tracking-[-0.01em] text-content">
                    POS Counter
                  </p>
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold text-success-700">
                    <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success-600 opacity-50 motion-reduce:hidden" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success-600" />
                    </span>
                    Ready
                  </p>
                </div>
              </div>

              <span
                aria-hidden="true"
                className="hidden h-7 w-px shrink-0 bg-outline 2xl:block"
              />

              {/* Scanner: takes all spare width so it is always the main target */}
              <div className="min-w-[12rem] flex-1 sm:min-w-[14rem] xl:min-w-[12rem] 2xl:min-w-[14rem]">
                <BarcodeScannerInput
                  onScan={handleScan}
                  disabled={scannerDisabled}
                  compact
                />
              </div>

              {/* Quick actions */}
              <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto sm:gap-2 lg:ml-auto lg:w-auto">
                {!scannerDisabled && (
                  <CameraBarcodeScanner onScan={handleScan} compact />
                )}

                <motion.div
                  {...(reducedMotion ? {} : pressMotion(cartActionsDisabled))}
                  className="hidden min-w-0 sm:flex-none md:inline-flex"
                >
                  <Button
                    size="sm"
                    onClick={handleOpenFindProducts}
                    disabled={cartActionsDisabled}
                    aria-label="Find products"
                    className="h-10 shrink-0 gap-1.5 px-3 text-xs sm:gap-2 sm:px-4"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden min-[900px]:inline truncate">Find Products</span>
                  </Button>
                </motion.div>

                <motion.div
                  {...(reducedMotion ? {} : pressMotion(!cartOwnerMatches || holdingBill))}
                  className="inline-flex"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleOpenHeldBills}
                    disabled={!cartOwnerMatches || holdingBill}
                    aria-label={`Held Bills ${heldBillsForOwner.length}`}
                    className={`h-10 shrink-0 gap-2 px-3 sm:px-3.5 ${
                      heldBillsForOwner.length > 0
                        ? "border-primary-200 bg-primary-50/50 hover:bg-primary-50"
                        : "border-outline bg-surface hover:bg-neutral-50"
                    }`}
                  >
                    <PauseCircle
                      className="h-4 w-4 text-primary-700"
                      aria-hidden="true"
                    />
                    <span className="hidden min-[900px]:inline">Held Bills</span>
                    <span
                      className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-xs leading-none font-semibold tabular-nums ${
                        heldBillsForOwner.length > 0
                          ? "bg-primary-600 text-white"
                          : "bg-neutral-200 text-neutral-700"
                      }`}
                    >
                      {heldBillsForOwner.length}
                    </span>
                  </Button>
                </motion.div>

                <span
                  aria-hidden="true"
                  className="mx-0.5 hidden h-6 w-px shrink-0 bg-outline lg:block"
                />

                <motion.div
                  key={cartCount}
                  initial={reducedMotion ? false : { scale: 1.08 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
                  className="inline-flex h-10 shrink-0 items-center rounded-control border border-outline bg-surface-muted px-2"
                >
                  <Badge tone="info">
                    <ShoppingCart className="h-3.5 w-3.5" />
                    {cartCount}
                    <span className="hidden sm:inline"> in cart</span>
                  </Badge>
                </motion.div>
              </div>
            </div>
          </motion.header>

          {/* Notification */}
          <NoticeBanner
            message={notice?.message}
            tone={notice?.tone || "success"}
            onDismiss={() => setNotice(null)}
            className="shrink-0 max-lg:sticky max-lg:top-[var(--pos-sticky-top,0.5rem)] max-lg:z-30"
          />

          {cartOwnerMatches &&
            cartNeedsRevalidation &&
            notice?.tone !== "error" && (
              <motion.p
                initial={reducedMotion ? false : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex shrink-0 items-center gap-2.5 rounded-card border border-primary-200 bg-primary-50 px-3 py-2.5 text-sm font-medium text-primary-800"
                role="status"
              >
                <span
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-primary-200 border-t-primary-600 motion-reduce:animate-none"
                />
                Refreshing saved cart products and stock…
              </motion.p>
            )}

          <motion.section
            {...(reducedMotion ? {} : revealMotion(0.08))}
            aria-label="Current cart and checkout"
            className="min-h-0 min-w-0 flex-1"
          >
            <PosCartPanel
              items={cartItems}
              totals={totals}
              onQuantityChange={handleQuantityChange}
              onRemove={handleRemoveProduct}
              onClear={handleClearCart}
              onHold={handleOpenHoldModal}
              onCheckout={handleProceedToCheckout}
              checkingOut={false}
              holdingBill={holdingBill}
              holdDisabled={!cartReady}
              discount={activeDiscount}
              canApplyDiscount={canApplyDiscount}
              onOpenDiscount={() => setDiscountModalOpen(true)}
              checkoutDisabled={checkoutBlocked}
              onFindProducts={cartActionsDisabled ? undefined : handleOpenFindProducts}
            />
          </motion.section>

          {/* Checkout bar for mobile and tablet: items, total and one clear action */}
          <AnimatePresence>
            {cartItems.length > 0 && (
                <motion.div
                  key="checkout-bar"
                  initial={reducedMotion ? false : { opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? undefined : { opacity: 0, y: 24 }}
                  transition={{ duration: reducedMotion ? 0 : 0.22, ease: "easeOut" }}
                  className="sticky bottom-0 z-20 flex items-center justify-between gap-2.5 rounded-panel border border-outline bg-surface/95 p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-overlay backdrop-blur sm:gap-3 sm:p-3 lg:hidden"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700">
                      <ShoppingCart className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 leading-tight">
                      <p className="text-xs font-medium text-content-muted tabular-nums">
                        {cartCount} in cart
                      </p>
                      <p className="truncate text-base font-semibold text-content tabular-nums">
                        {formatCurrency(totals.total)}
                      </p>
                    </div>
                  </div>
                  <motion.div
                    {...(reducedMotion ? {} : pressMotion(checkoutBlocked))}
                    className="inline-flex shrink-0"
                  >
                    <Button
                      size="sm"
                      onClick={handleProceedToCheckout}
                      disabled={checkoutBlocked}
                      className="h-11 px-4 sm:px-6"
                    >
                      Checkout
                    </Button>
                  </motion.div>
                </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* display: contents adds no box; styles the modals' scroll areas */}
        <div className={`contents ${HIDE_SCROLLBARS}`}>
          <Modal
            isOpen={discountModalOpen}
            onClose={() => setDiscountModalOpen(false)}
            title="Apply sale discount"
            maxWidth="max-w-md"
          >
            <div className="space-y-4">
              <PosDiscountEditor
                discount={activeDiscount}
                onDiscountChange={setCartDiscount}
                disabled={cartActionsDisabled || cartItems.length === 0}
                error={totals.discountError}
              />
              <div className="flex justify-end">
                <Button onClick={() => setDiscountModalOpen(false)}>
                  Done
                </Button>
              </div>
            </div>
          </Modal>

          <Modal
            isOpen={findProductsOpen}
            onClose={() => setFindProductsOpen(false)}
            title={
              <span className="inline-flex flex-wrap items-center gap-2">
                <span>Browse Products</span>
                {!loadingProducts &&
                  !productError &&
                  productPagination?.total !== undefined && (
                    <span className="inline-flex h-5.5 items-center rounded-full border border-primary-200/80 bg-primary-50 px-2 text-[11px] font-semibold leading-none text-primary-700 tabular-nums">
                      {productPagination.total}{" "}
                      {productPagination.total === 1 ? "item" : "items"}
                    </span>
                  )}
              </span>
            }
            subtitle="Live prices, SKUs, and available stock"
            maxWidth="max-w-6xl"
            centered
            overlayClassName="max-sm:p-0"
            dialogClassName="flex h-[90dvh] max-h-[54rem] flex-col max-sm:h-dvh max-sm:max-h-dvh max-sm:rounded-none max-sm:border-0 max-sm:p-3 max-sm:pt-[max(0.75rem,env(safe-area-inset-top))] max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5 lg:h-[88dvh] lg:p-6 [&>div:first-child]:mb-2.5 [&>div:first-child]:pb-2.5 sm:[&>div:first-child]:mb-3.5 sm:[&>div:first-child]:pb-3.5 [@media(max-height:540px)]:[&>div:first-child]:mb-2 [@media(max-height:540px)]:[&>div:first-child]:pb-2 [@media(max-height:540px)]:[&>div:first-child_p]:hidden"
          >
            <ProductSearchPanel
              className="min-h-0 flex-1"
              search={search}
              onSearchChange={handleSearchChange}
              page={productPage}
              pagination={productPagination}
              onPageChange={setProductPage}
              products={products}
              cartItems={cartItems}
              loading={loadingProducts}
              error={productError}
              onRetry={() => setRefreshKey((current) => current + 1)}
              onAdd={handleAddFromSearch}
              disabled={cartActionsDisabled}
              categories={categories}
              categoryFilter={categoryFilter}
              onCategoryChange={(value) => {
                setCategoryFilter(value);
                setProductPage(1);
              }}
              categoriesLoading={categoriesLoading}
              categoriesError={categoriesError}
              onRetryCategories={loadCategories}
              onClearFilters={() => {
                setSearch("");
                setCategoryFilter("");
                setProductPage(1);
              }}
              totals={totals}
              onQuantityChange={handleQuantityChange}
              onRemove={handleRemoveProduct}
              onCheckout={() => {
                setFindProductsOpen(false);
                handleProceedToCheckout();
              }}
              checkoutDisabled={checkoutBlocked}
            />
          </Modal>

          <HoldBillModal
            isOpen={holdModalOpen}
            onClose={() => {
              setHoldBillError("");
              setHoldModalOpen(false);
            }}
            onConfirm={handleHoldBill}
            itemCount={cartCount}
            estimatedTotal={totals.total}
            loading={holdingBill}
            error={holdBillError}
          />

          <HeldBillsModal
            isOpen={heldBillsModalOpen}
            onClose={() => setHeldBillsModalOpen(false)}
            heldBills={heldBillsForOwner}
            loading={loadingHeldBills}
            error={heldBillsError}
            onRefresh={refreshHeldBills}
            onResume={handleResumeHeldBill}
            onDelete={handleDeleteHeldBill}
            currentCartCount={cartCount}
          />
        </div>
      </MotionConfig>
    </PageTransition>
  );
};
