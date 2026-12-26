import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  FileText,
  LoaderCircle,
  Pencil,
  Percent,
  Phone,
  Tag,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  UserPlus,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { getAvailableCoupons, validateCoupon } from "../../api/coupons.api";
import { getLoyaltySettings } from "../../api/loyalty.api";
import { CustomerPicker } from "../../components/pos/CustomerPicker";
import { PosDiscountEditor } from "../../components/pos/PosCartPanel";
import { checkoutSale } from "../../api/sales.api";
import {
  createRazorpayOrder,
  recoverRazorpayCheckout,
  verifyRazorpayPayment,
} from "../../api/payments.api";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { Input } from "../../components/common/Input";
import { Modal } from "../../components/common/Modal";
import { NoticeBanner } from "../../components/common/NoticeBanner";
import { PageHeader } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { SaleConfirmation } from "../../components/pos/SaleConfirmation";
import { SafeProductImage } from "../../components/products/SafeProductImage";
import { ROLES } from "../../constants/roles";
import { useAuthStore } from "../../store/useAuthStore";
import {
  calculatePosTotals,
  getPosCartOwnerId,
  hasCartSnapshotChanged,
  reconcileCartWithInventory,
  usePosCartStore,
} from "../../store/usePosCartStore";
import { formatCurrency } from "../../utils/formatCurrency";
import {
  fetchCartInventory,
  getCartValidationIssues,
} from "../../utils/posCartValidation";
import { DASHBOARD_EVENTS } from "../../constants/dashboardEvents";
import { useDashboardSync } from "../../providers/RealtimeContext";
import {
  loadRazorpayCheckout,
  openRazorpayCheckout,
} from "../../utils/razorpayCheckout";

const PHONE_REGEX = /^[0-9]{10}$/;

/* Hidden scrollbar track + thumb in Chromium/Edge/Safari (::-webkit-scrollbar), Firefox (scrollbar-width)
   and legacy Edge (-ms-overflow-style). Scrolling itself (wheel, touch, keyboard) is untouched, and because
   no gutter is reserved there is no layout shift. Smooth scrolling is switched off for reduced-motion users. */
const NO_SCROLLBAR =
  "no-scrollbar scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden motion-reduce:scroll-auto";

/* Button feedback: transform / shadow / color only (GPU friendly), disabled + reduced-motion safe */
const PRESS =
  "transition-[transform,box-shadow,background-color,border-color,color] duration-150 ease-out hover:-translate-y-px hover:shadow-sm active:translate-y-0 active:scale-[0.98] disabled:hover:translate-y-0 disabled:hover:shadow-none disabled:active:scale-100 motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100";

/* Primary action: press feedback only (no hover movement), so the click target never shifts */
const PRESS_SOFT =
  "transition-[transform,box-shadow,background-color] duration-150 ease-out active:scale-[0.985] disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100";

/* Gentle focus transition for every input / select inside a section (including shared components) */
const FIELD_MOTION =
  "[&_input]:transition-[border-color,box-shadow] [&_input]:duration-200 [&_input]:ease-out [&_select]:transition-[border-color,box-shadow] [&_select]:duration-200 [&_select]:ease-out motion-reduce:[&_input]:transition-none motion-reduce:[&_select]:transition-none";

const formatCouponDate = (value) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(value))
    : "—";

const getRequestErrorMessage = (error, fallback) =>
  error.errors?.find((item) => typeof item?.message === "string")?.message ||
  error.message ||
  fallback;

const isRazorpayCheckoutAttempt = (attempt) => {
  try {
    return JSON.parse(attempt?.fingerprint || "{}").paymentMethod === "razorpay";
  } catch {
    return false;
  }
};

const revealMotion = (delay) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] },
});

// UI only: soft fade when a displayed amount changes (opacity + tiny transform, no layout shift)
const AnimatedValue = ({ value, className = "" }) => {
  const reducedMotion = useReducedMotion();
  return (
    <motion.span
      key={String(value)}
      initial={reducedMotion ? false : { opacity: 0.4, y: 2 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.2, ease: "easeOut" }}
      className={`inline-block ${className}`}
    >
      {value}
    </motion.span>
  );
};

export const CheckoutPage = ({ isModal = false, onClose }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const initialPosQuickAction = location.state?.posQuickAction;
  const [customerName, setCustomerName] = useState("");
  const [customerMobile, setCustomerMobile] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [notes, setNotes] = useState("");
  // UI only: null = popup closed; otherwise the values to restore on Cancel
  const [customerDraft, setCustomerDraft] = useState(() =>
    initialPosQuickAction === "customer" || initialPosQuickAction === "notes"
      ? {
          selectedCustomer: null,
          customerName: "",
          customerMobile: "",
          redeemPoints: "",
          notes: "",
          mobileError: "",
        }
      : null,
  );
  const [couponCode, setCouponCode] = useState(
    () => usePosCartStore.getState().couponCode,
  );
  const [couponResult, setCouponResult] = useState(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [availableCouponsOpen, setAvailableCouponsOpen] = useState(
    initialPosQuickAction === "coupon",
  );
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [availableCouponsLoading, setAvailableCouponsLoading] = useState(
    initialPosQuickAction === "coupon",
  );
  const [availableCouponsError, setAvailableCouponsError] = useState("");
  const [loyaltySettings, setLoyaltySettings] = useState(null);
  const [loyaltySettingsRefreshKey, setLoyaltySettingsRefreshKey] = useState(0);
  const [couponsRefreshKey, setCouponsRefreshKey] = useState(0);
  const [cartInventoryRefreshKey, setCartInventoryRefreshKey] = useState(0);
  const [loyaltySettingsError, setLoyaltySettingsError] = useState("");
  const [redeemPoints, setRedeemPoints] = useState("");
  const [mobileError, setMobileError] = useState("");
  const [notice, setNotice] = useState(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkoutSaleResult, setCheckoutSaleResult] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState(() =>
    isRazorpayCheckoutAttempt(usePosCartStore.getState().checkoutAttempt)
      ? "razorpay"
      : "cash",
  );
  const [pendingRazorpayVerification, setPendingRazorpayVerification] =
    useState(null);
  const checkoutInFlightRef = useRef(false);
  const couponValidationRequestRef = useRef(0);
  const lastCouponValidationRefreshKeyRef = useRef(0);
  const lastCartInventoryRefreshKeyRef = useRef(0);

  const storedCartItems = usePosCartStore((state) => state.items);
  const cartOwnerId = usePosCartStore((state) => state.cartOwnerId);
  const cartNeedsRevalidation = usePosCartStore(
    (state) => state.cartNeedsRevalidation,
  );
  const storedCartDiscount = usePosCartStore((state) => state.discount);
  const storedCouponCode = usePosCartStore((state) => state.couponCode);
  const checkoutAttempt = usePosCartStore((state) => state.checkoutAttempt);
  const paymentRecoveryPending = isRazorpayCheckoutAttempt(checkoutAttempt);
  const setCartOwner = usePosCartStore((state) => state.setCartOwner);
  const resetCartForLogout = usePosCartStore((state) => state.resetForLogout);
  const setRevalidatedItems = usePosCartStore(
    (state) => state.setRevalidatedItems,
  );
  const setCartDiscount = usePosCartStore((state) => state.setDiscount);
  const setCheckoutAttempt = usePosCartStore(
    (state) => state.setCheckoutAttempt,
  );
  const setPersistedCouponCode = usePosCartStore(
    (state) => state.setCouponCode,
  );
  const clearPersistedCoupon = usePosCartStore((state) => state.clearCoupon);
  const clearCart = usePosCartStore((state) => state.clearCart);

  const user = useAuthStore((state) => state.user);
  const isBootstrapping = useAuthStore((state) => state.isBootstrapping);
  const isVerifyingSession = useAuthStore((state) => state.isVerifyingSession);

  const userId = getPosCartOwnerId(user);
  const cartOwnerMatches = Boolean(userId && cartOwnerId === userId);
  const cartReady =
    cartOwnerMatches && !cartNeedsRevalidation && !isVerifyingSession;
  const couponCartReady = cartOwnerMatches && !isVerifyingSession;
  const cartItems = useMemo(
    () => (cartOwnerMatches ? storedCartItems : []),
    [cartOwnerMatches, storedCartItems],
  );
  const cartDiscount = cartOwnerMatches ? storedCartDiscount : null;
  const canApplyDiscount = [ROLES.ADMIN, ROLES.STORE_MANAGER].includes(
    user?.role,
  );
  const activeDiscount = canApplyDiscount ? cartDiscount : null;
  const couponContextKey = JSON.stringify({
    items: cartItems.map(({ productId, quantity, sellingPrice }) => ({
      productId,
      quantity,
      sellingPrice,
    })),
    discount: activeDiscount,
    customerId: selectedCustomer?._id || null,
  });
  const couponIsCurrent =
    Boolean(couponResult) && couponResult.contextKey === couponContextKey;
  const activeCoupon = couponIsCurrent ? couponResult : null;
  const couponRevalidating = Boolean(
    storedCouponCode &&
    couponCartReady &&
    cartItems.length > 0 &&
    (!couponResult ||
      couponResult.contextKey !== couponContextKey ||
      couponResult.coupon.code !== storedCouponCode),
  );
  const totals = calculatePosTotals(
    cartItems,
    activeDiscount,
    undefined,
    activeCoupon ? { discountAmount: activeCoupon.couponDiscountAmount } : null,
  );
  const cartValidationIssues = getCartValidationIssues(cartItems);
  const pricedById = new Map(
    totals.items.map((item) => [item.productId, item]),
  );
  const availableLoyaltyPoints = Math.max(
    0,
    Number(selectedCustomer?.loyaltyPointsBalance) || 0,
  );
  const parsedRedeemPoints =
    redeemPoints.trim() === "" ? 0 : Number(redeemPoints);
  const redemptionError =
    redeemPoints.trim() !== "" &&
    (!Number.isSafeInteger(parsedRedeemPoints) ||
      parsedRedeemPoints < 0 ||
      !loyaltySettings ||
      parsedRedeemPoints >
        Math.min(
          availableLoyaltyPoints,
          Math.floor(
            Math.round(totals.total * 100) /
              Math.round(loyaltySettings.redemptionValuePerPoint * 100),
          ),
        ))
      ? "Enter a whole number within the customer's balance and payable amount."
      : "";
  const loyaltyRedeemedAmount =
    loyaltySettings && !redemptionError
      ? Math.round(
          parsedRedeemPoints * loyaltySettings.redemptionValuePerPoint * 100,
        ) / 100
      : 0;
  const estimatedEarnedPoints = loyaltySettings
    ? Math.floor(
        Math.round(totals.taxableAmount * 100) /
          Math.round(loyaltySettings.earningSpendAmount * 100),
      ) * loyaltySettings.earningPoints
    : 0;
  const refreshLoyaltySettings = useCallback(
    () => setLoyaltySettingsRefreshKey((current) => current + 1),
    [],
  );
  const refreshCoupons = useCallback(
    () => setCouponsRefreshKey((current) => current + 1),
    [],
  );
  const refreshCartInventory = useCallback(
    () => setCartInventoryRefreshKey((current) => current + 1),
    [],
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.LOYALTY_SETTINGS_CHANGED],
    refreshLoyaltySettings,
  );
  useDashboardSync(
    [
      DASHBOARD_EVENTS.COUPONS_CHANGED,
      DASHBOARD_EVENTS.COUPON_REDEMPTIONS_CHANGED,
    ],
    refreshCoupons,
  );
  useDashboardSync(
    [DASHBOARD_EVENTS.INVENTORY_CHANGED, DASHBOARD_EVENTS.PRODUCTS_CHANGED],
    refreshCartInventory,
  );

  useEffect(() => {
    let active = true;
    getLoyaltySettings()
      .then((response) => {
        if (active) {
          setLoyaltySettings(response.data.settings);
          setLoyaltySettingsError("");
        }
      })
      .catch((error) => {
        if (active) {
          setLoyaltySettingsError(
            error.message || "Unable to load loyalty rules.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [loyaltySettingsRefreshKey]);

  useEffect(() => {
    if (!availableCouponsOpen || !cartReady || cartItems.length === 0) {
      return undefined;
    }

    let active = true;
    getAvailableCoupons({
      items: cartItems.map(({ productId, quantity }) => ({
        productId,
        quantity,
      })),
      ...(activeDiscount ? { discount: activeDiscount } : {}),
    })
      .then((response) => {
        if (active) setAvailableCoupons(response.data?.coupons || []);
      })
      .catch((error) => {
        if (active) {
          setAvailableCoupons([]);
          setAvailableCouponsError(
            getRequestErrorMessage(error, "Unable to load available coupons."),
          );
        }
      })
      .finally(() => {
        if (active) setAvailableCouponsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    activeDiscount,
    availableCouponsOpen,
    cartItems,
    cartReady,
    couponContextKey,
    couponsRefreshKey,
  ]);

  useEffect(() => {
    if (
      !storedCouponCode ||
      !couponCartReady ||
      cartItems.length === 0 ||
      (couponResult &&
        couponResult.contextKey === couponContextKey &&
        couponResult.coupon.code === storedCouponCode &&
        couponsRefreshKey <= lastCouponValidationRefreshKeyRef.current)
    ) {
      return undefined;
    }

    const requestId = couponValidationRequestRef.current + 1;
    couponValidationRequestRef.current = requestId;
    lastCouponValidationRefreshKeyRef.current = couponsRefreshKey;
    validateCoupon({
      code: storedCouponCode,
      items: cartItems.map(({ productId, quantity }) => ({
        productId,
        quantity,
      })),
      ...(activeDiscount ? { discount: activeDiscount } : {}),
    })
      .then((response) => {
        if (couponValidationRequestRef.current !== requestId) return;
        const result = response.data;
        if (
          result?.coupon?.code !== storedCouponCode ||
          !Number.isFinite(result.couponDiscountAmount) ||
          result.couponDiscountAmount < 0
        ) {
          throw new Error("Coupon validation returned an invalid response.");
        }
        setCouponResult({ ...result, contextKey: couponContextKey });
      })
      .catch((error) => {
        if (couponValidationRequestRef.current !== requestId) return;
        setCouponResult(null);
        setCouponCode("");
        clearPersistedCoupon();
        setNotice({
          tone: "error",
          message: getRequestErrorMessage(
            error,
            "The applied coupon is no longer valid for this checkout.",
          ),
        });
      });

    return () => {
      if (couponValidationRequestRef.current === requestId) {
        couponValidationRequestRef.current += 1;
      }
    };
  }, [
    activeDiscount,
    cartItems,
    couponCartReady,
    clearPersistedCoupon,
    couponContextKey,
    couponResult,
    couponsRefreshKey,
    storedCouponCode,
  ]);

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
              "Some quantities exceed current stock or inventory records need review. Return to POS to adjust or remove those items.",
            );
          }
          setNotice({ tone: "error", message: messages.join(" ") });
        }
      })
      .catch(() => {
        if (active) {
          setNotice({
            tone: "error",
            message:
              "Could not refresh saved cart products and stock. Return to POS or reload to retry before completing checkout.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [
    cartNeedsRevalidation,
    cartInventoryRefreshKey,
    cartOwnerId,
    checkoutAttempt,
    isBootstrapping,
    resetCartForLogout,
    setCartOwner,
    setRevalidatedItems,
    storedCartDiscount,
    storedCartItems,
    userId,
  ]);

  const handleMobileChange = (event) => {
    const value = event.target.value;
    setCustomerMobile(value);
    const trimmed = value.trim();
    if (!trimmed || PHONE_REGEX.test(trimmed)) {
      setMobileError("");
    } else {
      setMobileError("Enter a 10-digit mobile number or leave blank.");
    }
  };

  // UI only: popup open / keep / discard
  const openCustomerModal = useCallback(
    () =>
      setCustomerDraft({
        selectedCustomer,
        customerName,
        customerMobile,
        redeemPoints,
        notes,
        mobileError,
      }),
    [
      customerMobile,
      customerName,
      mobileError,
      notes,
      redeemPoints,
      selectedCustomer,
    ],
  );

  useEffect(() => {
    if (!location.state?.posQuickAction) return;
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  const saveCustomerModal = () => {
    if (mobileError || redemptionError) return;
    setCustomerDraft(null);
  };

  const cancelCustomerModal = () => {
    if (!customerDraft) return;
    setSelectedCustomer(customerDraft.selectedCustomer);
    setCustomerName(customerDraft.customerName);
    setCustomerMobile(customerDraft.customerMobile);
    setRedeemPoints(customerDraft.redeemPoints);
    setNotes(customerDraft.notes);
    setMobileError(customerDraft.mobileError);
    setCustomerDraft(null);
  };

  const handleApplyCoupon = async (codeToApply = couponCode) => {
    const code = codeToApply.trim().toUpperCase();
    if (!code || !cartReady || cartItems.length === 0 || couponLoading) return;
    setCouponLoading(true);
    setNotice(null);
    try {
      const response = await validateCoupon({
        code,
        items: cartItems.map(({ productId, quantity }) => ({
          productId,
          quantity,
        })),
        ...(activeDiscount ? { discount: activeDiscount } : {}),
      });
      const result = response.data;
      if (
        result?.coupon?.code !== code ||
        !Number.isFinite(result.couponDiscountAmount) ||
        result.couponDiscountAmount < 0
      ) {
        throw new Error("Coupon validation returned an invalid response.");
      }
      setCouponResult({ ...result, contextKey: couponContextKey });
      setCouponCode(result.coupon.code);
      setPersistedCouponCode(result.coupon.code);
      setAvailableCouponsOpen(false);
      setNotice({
        tone: "success",
        message: `Coupon ${result.coupon.code} applied.`,
      });
    } catch (error) {
      setCouponResult(null);
      clearPersistedCoupon();
      setNotice({
        tone: "error",
        message: getRequestErrorMessage(error, "Unable to apply this coupon."),
      });
    } finally {
      setCouponLoading(false);
    }
  };

  const handleRemoveCoupon = () => {
    setCouponResult(null);
    setCouponCode("");
    clearPersistedCoupon();
    setNotice({
      tone: "success",
      message: "Coupon removed from this checkout.",
    });
  };

  const startRazorpayCheckout = async (order, prefill) => {
    const Razorpay = await loadRazorpayCheckout();
    const checkoutResult = await openRazorpayCheckout(Razorpay, {
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency,
      name: "SmartMart",
      description: "POS purchase",
      order_id: order.orderId,
      prefill,
      theme: { color: "#4f46e5" },
    });
    if (checkoutResult.dismissed || checkoutResult.failed) {
      return {
        interrupted: true,
        message: checkoutResult.dismissed
          ? "Payment was not completed. You can retry this order."
          : checkoutResult.message,
      };
    }

    const payment = checkoutResult.payment;
    if (
      !payment?.razorpay_order_id ||
      !payment?.razorpay_payment_id ||
      !payment?.razorpay_signature
    ) {
      throw new Error("Razorpay did not return verifiable payment details.");
    }

    const verification = {
      internalOrderId: order.internalOrderId,
      razorpayOrderId: payment.razorpay_order_id,
      razorpayPaymentId: payment.razorpay_payment_id,
      razorpaySignature: payment.razorpay_signature,
    };
    setPendingRazorpayVerification(verification);
    return verifyRazorpayPayment(verification);
  };

  const completeSale = (sale) => {
    if (!sale?.saleNumber || !Number.isFinite(sale.totalAmount)) {
      throw new Error("Checkout returned an invalid sale confirmation.");
    }
    setPendingRazorpayVerification(null);
    setPaymentMethod("cash");
    clearCart();
    setCheckoutSaleResult(sale);
  };

  const handleCompleteCheckout = async () => {
    const canRecoverPayment =
      paymentMethod === "razorpay" &&
      (pendingRazorpayVerification || paymentRecoveryPending);
    if (
      checkoutInFlightRef.current ||
      (!canRecoverPayment && (!cartReady || cartItems.length === 0))
    ) {
      return;
    }

    const trimmedMobile = customerMobile.trim();
    if (!canRecoverPayment && trimmedMobile && !PHONE_REGEX.test(trimmedMobile)) {
      setMobileError("Customer mobile number must be exactly 10 digits.");
      return;
    }

    if (!canRecoverPayment && totals.discountError) {
      setNotice({ tone: "error", message: totals.discountError });
      return;
    }
    if (!canRecoverPayment && cartValidationIssues.length > 0) {
      setNotice({
        tone: "error",
        message:
          "Current stock or inventory records do not support this cart. Return to POS to adjust affected quantities.",
      });
      return;
    }

    checkoutInFlightRef.current = true;
    setCheckingOut(true);
    setNotice(null);

    try {
      if (
        paymentMethod === "razorpay" &&
        pendingRazorpayVerification
      ) {
        const verificationResponse = await verifyRazorpayPayment(
          pendingRazorpayVerification,
        );
        completeSale(verificationResponse.data?.sale);
        return;
      }

      if (
        paymentMethod === "razorpay" &&
        paymentRecoveryPending &&
        checkoutAttempt?.key
      ) {
        const recoveryResponse = await recoverRazorpayCheckout(
          checkoutAttempt.key,
        );
        const recovery = recoveryResponse.data;
        if (recovery?.sale) {
          completeSale(recovery.sale);
          return;
        }
        if (recovery?.payment?.status === "expired") {
          setCheckoutAttempt(null);
          setPaymentMethod("cash");
          setNotice({
            tone: "error",
            message:
              "This Razorpay order expired without a captured payment. Review the cart and start a new checkout.",
          });
          return;
        }
        if (recovery?.payment?.status === "refunded") {
          throw new Error(
            "The payment could not be completed and a full refund was confirmed.",
          );
        }
        if (!recovery?.orderId || !recovery?.internalOrderId || !recovery?.keyId) {
          throw new Error("Razorpay could not recover this checkout order.");
        }
        const recoveryResult = await startRazorpayCheckout(recovery, {
          name: selectedCustomer?.name || customerName.trim(),
          contact: trimmedMobile,
        });
        if (recoveryResult.interrupted) {
          setNotice({ tone: "error", message: recoveryResult.message });
          return;
        }
        completeSale(recoveryResult.data?.sale);
        return;
      }

      const inventoryDetails = await fetchCartInventory(cartItems);
      const refreshedCart = reconcileCartWithInventory(
        cartItems,
        inventoryDetails,
      );
      const cartChanged = hasCartSnapshotChanged(
        cartItems,
        refreshedCart.items,
      );
      setRevalidatedItems(refreshedCart.items);

      if (
        cartChanged ||
        refreshedCart.removedCount > 0 ||
        refreshedCart.invalidItems.length > 0
      ) {
        const message =
          refreshedCart.removedCount > 0
            ? "Unavailable products were removed from the cart. Review the updated order before completing sale."
            : refreshedCart.invalidItems.length > 0
              ? "Current stock or inventory records changed. Return to POS or review quantities before checkout."
              : "Product details or prices changed. Review the updated payable total before checkout.";
        setNotice({ tone: "error", message });
        return;
      }

      const trimmedName = customerName.trim();
      const trimmedNotes = notes.trim();
      const payload = {
        items: cartItems.map(({ productId, quantity }) => ({
          productId,
          quantity,
        })),
        ...(activeDiscount ? { discount: activeDiscount } : {}),
        ...(activeCoupon ? { couponCode: activeCoupon.coupon.code } : {}),
        ...(parsedRedeemPoints > 0 ? { redeemPoints: parsedRedeemPoints } : {}),
        ...(selectedCustomer
          ? {
              customerId: selectedCustomer._id,
              customerName: selectedCustomer.name,
              customerMobile: selectedCustomer.mobile,
            }
          : {
              ...(trimmedName ? { customerName: trimmedName } : {}),
              ...(trimmedMobile ? { customerMobile: trimmedMobile } : {}),
            }),
        ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      };

      const requestFingerprint = JSON.stringify({
        checkout: payload,
        paymentMethod,
      });
      let activeCheckoutAttempt = checkoutAttempt;
      if (activeCheckoutAttempt?.fingerprint !== requestFingerprint) {
        if (typeof globalThis.crypto?.randomUUID !== "function") {
          throw new Error(
            "Secure checkout identifiers are not available in this browser.",
          );
        }
        activeCheckoutAttempt = {
          fingerprint: requestFingerprint,
          key: globalThis.crypto.randomUUID(),
        };
        setCheckoutAttempt(activeCheckoutAttempt);
      }

      let response;
      if (paymentMethod === "cash") {
        response = await checkoutSale(
          { ...payload, paymentMethod: "cash" },
          activeCheckoutAttempt.key,
        );
      } else {
        const orderResponse = await createRazorpayOrder(
          payload,
          activeCheckoutAttempt.key,
        );
        const order = orderResponse.data;
        if (!order?.orderId || !order?.internalOrderId || !order?.keyId) {
          throw new Error("Razorpay returned an invalid payment order.");
        }
        const checkoutResult = await startRazorpayCheckout(order, {
          name: selectedCustomer?.name || trimmedName,
          contact: selectedCustomer?.mobile || trimmedMobile,
        });
        if (checkoutResult.interrupted) {
          setNotice({ tone: "error", message: checkoutResult.message });
          return;
        }
        response = checkoutResult;
      }
      const sale = response.data?.sale;
      completeSale(sale);
    } catch (error) {
      if (
        error.message?.includes("a full refund was confirmed") ||
        error.status === 404
      ) {
        setPendingRazorpayVerification(null);
        setCheckoutAttempt(null);
        setPaymentMethod("cash");
      }
      setNotice({
        tone: "error",
        message:
          error.message || "Checkout failed. Review the order and try again.",
      });
    } finally {
      checkoutInFlightRef.current = false;
      setCheckingOut(false);
    }
  };

  // UI only: manual discount shows only in the modal for users allowed to apply it
  const showManualDiscount = isModal && canApplyDiscount;

  const canResumeRazorpayCheckout =
    paymentMethod === "razorpay" &&
    (pendingRazorpayVerification || paymentRecoveryPending);
  const checkoutDisabled =
    checkingOut ||
    (!canResumeRazorpayCheckout &&
      (!cartReady ||
        cartItems.length === 0 ||
        cartValidationIssues.length > 0 ||
        Boolean(totals.discountError) ||
        Boolean(mobileError) ||
        Boolean(redemptionError)));

  // UI only: same expression already shown as "Final payable amount"
  const payableAmount = totals.total - loyaltyRedeemedAmount;

  // UI only: one button definition, rendered in the side panel (desktop) and bottom bar (tablet / mobile)
  const renderCompleteSaleButton = (className) => (
    <Button
      className={`${className} ${PRESS_SOFT}`}
      size="lg"
      disabled={checkoutDisabled}
      onClick={handleCompleteCheckout}
    >
      {checkingOut ? (
        <LoaderCircle className="h-4 w-4 animate-spin" />
      ) : (
        <CheckCircle2 className="h-4 w-4" />
      )}
      {checkingOut
        ? paymentMethod === "razorpay"
          ? "Processing payment…"
          : "Completing sale…"
        : paymentMethod === "razorpay"
          ? paymentRecoveryPending || pendingRazorpayVerification
            ? "Resume payment"
            : "Pay & complete sale"
          : "Complete Sale"}
    </Button>
  );

  // While the popup is open, the page behind keeps showing the last saved name
  const savedDetails = customerDraft ?? {
    selectedCustomer,
    customerName,
    customerMobile,
    redeemPoints,
    notes,
  };
  const savedName =
    savedDetails.selectedCustomer?.name || savedDetails.customerName.trim();
  const hasCustomerDetails = Boolean(
    savedName ||
    savedDetails.customerMobile.trim() ||
    savedDetails.notes.trim() ||
    savedDetails.redeemPoints.trim(),
  );
  const handleCloseModal = () => {
    if (checkingOut) return;
    if (onClose) {
      onClose();
      return;
    }
    navigate("/pos");
  };

  const checkoutContent = (
    <div
      className={`mx-auto flex w-full flex-col gap-2.5 sm:gap-3 ${isModal ? "min-h-full max-w-none lg:h-full lg:min-h-0" : `max-w-[1600px] lg:h-[calc(100dvh-var(--pos-offset,7rem))] lg:min-h-[520px]`} ${NO_SCROLLBAR}`}
    >
      {/* Header */}
      <motion.div
        {...revealMotion(0)}
        className={`no-print shrink-0 rounded-panel border border-outline bg-surface px-4 py-3 shadow-card sm:px-5 ${isModal ? "hidden" : ""}`}
      >
        <PageHeader
          className="mb-0"
          title={
            checkoutSaleResult
              ? `Sale ${checkoutSaleResult.saleNumber}`
              : "Checkout"
          }
          subtitle={
            checkoutSaleResult
              ? "Sale confirmed and saved. Print or view the receipt below."
              : "Review order items, optional walk-in customer details, GST breakdown, and confirm sale."
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                onClick={() => navigate("/pos")}
                disabled={checkingOut}
                className={`border-outline bg-surface ${PRESS}`}
              >
                <ArrowLeft className="h-4 w-4" />
                Back to POS
              </Button>
              {!checkoutSaleResult && (
                <Badge tone="info">
                  <ShoppingBag className="h-3.5 w-3.5" />
                  {totals.totalQuantity} item
                  {totals.totalQuantity === 1 ? "" : "s"}
                </Badge>
              )}
            </div>
          }
        />
      </motion.div>

      {isModal && (
        <div className="flex shrink-0 justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCloseModal}
            disabled={checkingOut}
            className={PRESS}
          >
            <ArrowLeft className="h-4 w-4" />
            Back to POS
          </Button>
        </div>
      )}

      <NoticeBanner
        message={notice?.message}
        tone={notice?.tone === "error" ? "error" : "success"}
        onDismiss={() => setNotice(null)}
        className="no-print shrink-0"
      />

      {checkoutSaleResult ? (
        <div className={`min-h-0 flex-1 lg:overflow-y-auto ${NO_SCROLLBAR}`}>
          <SaleConfirmation
            sale={checkoutSaleResult}
            cashier={user?.name}
            onStartNewSale={() => navigate("/pos")}
          />
        </div>
      ) : cartItems.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center rounded-panel border border-outline bg-surface p-6 shadow-card">
          <EmptyState
            title="Your checkout cart is empty"
            description="Add or scan products in the POS terminal before proceeding to checkout."
            action={
              <Button onClick={() => navigate("/pos")}>
                <ArrowLeft className="h-4 w-4" />
                Back to POS
              </Button>
            }
          />
        </div>
      ) : (
        <>
          {cartOwnerMatches &&
            cartNeedsRevalidation &&
            notice?.tone !== "error" && (
              <p
                className="shrink-0 rounded-control border border-primary-200 bg-primary-50 px-3.5 py-2.5 text-sm text-primary-800"
                role="status"
              >
                Verifying live product prices and sellable stock…
              </p>
            )}

          <div className="grid min-h-0 flex-1 items-stretch gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,400px)] xl:grid-cols-[minmax(0,1.6fr)_minmax(360px,420px)]">
            {/* Left Column: Order Summary, Coupon, Customer, Payment */}
            <div
              className={`flex min-h-0 min-w-0 flex-col gap-2.5 sm:gap-3 lg:overflow-y-auto lg:pb-1 lg:pr-1 ${NO_SCROLLBAR}`}
            >
              {/* Order Summary */}
              <motion.section
                {...revealMotion(0.05)}
                className="flex shrink-0 flex-col rounded-card border border-outline bg-surface p-3.5 shadow-card sm:p-4"
              >
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-2.5">
                  <div className="min-w-0">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-content sm:text-base">
                      <ShoppingBag className="h-4 w-4 text-primary-700" />
                      Order summary
                    </h2>
                    <p className="text-xs text-content-muted">
                      {cartItems.length} product line
                      {cartItems.length === 1 ? "" : "s"} ·{" "}
                      {totals.totalQuantity} total unit
                      {totals.totalQuantity === 1 ? "" : "s"}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("/pos")}
                    disabled={checkingOut}
                    className={PRESS}
                  >
                    Edit cart
                  </Button>
                </div>

                <ul
                  className={`max-h-[38dvh] divide-y divide-neutral-100 overflow-y-auto overscroll-contain sm:max-h-[34dvh] lg:max-h-[min(32dvh,20rem)] ${NO_SCROLLBAR}`}
                >
                  {cartItems.map((item) => {
                    const priced = pricedById.get(item.productId);
                    const stockLimit = Math.floor(item.availableStock);
                    const hasIssue =
                      !item.inventoryConsistent ||
                      !item.isActive ||
                      item.quantity > item.availableStock;

                    return (
                      <li
                        key={item.productId}
                        className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <SafeProductImage
                            src={item.imageUrl}
                            alt=""
                            className="h-11 w-11 shrink-0 rounded-control border border-outline object-cover sm:h-12 sm:w-12"
                            fallbackClassName="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700 sm:h-12 sm:w-12"
                            iconClassName="h-5 w-5"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-content">
                              {item.name}
                            </p>
                            <p className="truncate text-[11px] text-content-muted">
                              SKU: {item.sku || "—"}
                              {item.barcode
                                ? ` · Barcode: ${item.barcode}`
                                : ""}
                            </p>
                            <p className="text-xs text-neutral-600">
                              {item.quantity} {item.unit} ×{" "}
                              {formatCurrency(item.sellingPrice)} · GST{" "}
                              {item.gstRate}%
                            </p>
                            {hasIssue && (
                              <p
                                className="mt-0.5 text-xs font-medium text-danger-700"
                                role="alert"
                              >
                                {!item.inventoryConsistent
                                  ? "Inventory records need review before checkout."
                                  : `Only ${stockLimit} available in sellable stock.`}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold text-content tabular-nums sm:text-base">
                            {formatCurrency(
                              priced?.lineTotal ??
                                item.sellingPrice * item.quantity,
                            )}
                          </p>
                          {priced?.lineDiscount > 0 && (
                            <p className="text-[11px] text-success-700">
                              Discount -{formatCurrency(priced.lineDiscount)}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </motion.section>

              {/* Manual discount + Coupon: ONE card, two equal columns on tablet / desktop */}
              <motion.section
                {...revealMotion(0.1)}
                className={`shrink-0 overflow-hidden rounded-card border border-outline bg-surface shadow-card ${FIELD_MOTION} ${
                  showManualDiscount
                    ? "grid grid-cols-1 divide-y divide-neutral-100 md:grid-cols-2 md:divide-x md:divide-y-0"
                    : ""
                }`}
              >
                {/* LEFT: Manual discount */}
                {showManualDiscount && (
                  <div className="min-w-0 p-3.5 sm:p-4">
                    <div className="mb-2.5 flex items-start gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700">
                        <Percent className="h-4 w-4" />
                      </span>
                      <h2 className="pt-1 text-sm font-semibold text-content sm:text-base">
                        Manual discount
                      </h2>
                    </div>
                    <PosDiscountEditor
                      discount={activeDiscount}
                      onDiscountChange={setCartDiscount}
                      disabled={
                        checkingOut || !cartReady || cartItems.length === 0
                      }
                      error={totals.discountError}
                    />
                  </div>
                )}

                {/* RIGHT: Coupon / promo code */}
                <div className="min-w-0 p-3.5 sm:p-4">
                  <div
                    className={
                      showManualDiscount
                        ? "flex flex-col gap-2.5"
                        : "flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-5"
                    }
                  >
                    <div className="min-w-0 md:flex-1">
                      <div className="mb-2.5 flex items-start gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700">
                          <Tag className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <h2 className="text-sm font-semibold text-content sm:text-base">
                            Coupon / promo code
                          </h2>
                          <p className="text-xs text-content-muted">
                            Coupon eligibility and discount are verified by the
                            server.
                          </p>
                        </div>
                      </div>

                      {activeCoupon ? (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.2, ease: "easeOut" }}
                          className="rounded-control border border-success-200 bg-success-50 px-3.5 py-2.5"
                        >
                          <p className="font-semibold text-success-800">
                            {activeCoupon.coupon.code} applied
                          </p>
                          {activeCoupon.coupon.description && (
                            <p className="mt-0.5 text-xs text-success-800">
                              {activeCoupon.coupon.description}
                            </p>
                          )}
                        </motion.div>
                      ) : (
                        <Input
                          id="checkoutCouponCode"
                          label="Coupon code"
                          value={couponCode}
                          onChange={(event) =>
                            setCouponCode(event.target.value.toUpperCase())
                          }
                          placeholder="Enter promo code"
                          maxLength={32}
                          autoComplete="off"
                          disabled={
                            checkingOut ||
                            couponLoading ||
                            couponRevalidating ||
                            !cartReady
                          }
                        />
                      )}
                    </div>

                    {activeCoupon ? (
                      <div
                        className={`flex flex-wrap items-center justify-between gap-3 ${
                          showManualDiscount ? "" : "md:shrink-0 md:justify-end"
                        }`}
                      >
                        <p className="text-sm font-semibold text-success-800 tabular-nums">
                          You save{" "}
                          {formatCurrency(activeCoupon.couponDiscountAmount)}
                        </p>
                        <Button
                          variant="outline"
                          onClick={handleRemoveCoupon}
                          disabled={checkingOut || couponLoading}
                          className={`h-11 whitespace-nowrap hover:border-danger-200 hover:bg-danger-50 hover:text-danger-700 ${PRESS}`}
                        >
                          Remove coupon
                        </Button>
                      </div>
                    ) : (
                      <div
                        className={`grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 ${
                          showManualDiscount ? "" : "md:flex md:shrink-0"
                        }`}
                      >
                        <Button
                          onClick={() => handleApplyCoupon()}
                          disabled={
                            checkingOut ||
                            couponLoading ||
                            couponRevalidating ||
                            !cartReady ||
                            !couponCode.trim()
                          }
                          className={`h-11 whitespace-nowrap ${PRESS}`}
                        >
                          {couponLoading && (
                            <LoaderCircle className="h-4 w-4 animate-spin" />
                          )}
                          {couponRevalidating
                            ? "Revalidating…"
                            : "Apply Coupon"}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setAvailableCouponsLoading(true);
                            setAvailableCouponsError("");
                            setAvailableCouponsOpen(true);
                          }}
                          disabled={
                            checkingOut ||
                            couponLoading ||
                            couponRevalidating ||
                            !cartReady ||
                            cartItems.length === 0
                          }
                          className={`h-11 whitespace-nowrap ${PRESS}`}
                        >
                          <Tag className="h-4 w-4" />
                          Available Coupons
                        </Button>
                      </div>
                    )}
                  </div>

                  {couponResult && !couponIsCurrent && !couponRevalidating && (
                    <motion.p
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, ease: "easeOut" }}
                      className="mt-2.5 text-xs text-warning-700"
                      role="status"
                    >
                      Cart pricing changed; apply the coupon again to refresh
                      its discount.
                    </motion.p>
                  )}
                  {!couponResult && couponRevalidating && (
                    <motion.p
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, ease: "easeOut" }}
                      className="mt-2.5 text-xs text-primary-700"
                      role="status"
                    >
                      Restoring and validating your saved coupon…
                    </motion.p>
                  )}
                </div>
              </motion.section>

              <AnimatePresence>
                {availableCouponsOpen && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-900/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
                    onMouseDown={(event) => {
                      if (event.target === event.currentTarget) {
                        setAvailableCouponsOpen(false);
                      }
                    }}
                  >
                    <motion.div
                      initial={{ opacity: 0, y: 24, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 24, scale: 0.98 }}
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="availableCouponsTitle"
                      className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-panel border border-outline bg-surface shadow-overlay sm:max-w-2xl sm:rounded-panel"
                    >
                      <div className="flex shrink-0 items-start justify-between gap-4 border-b border-neutral-100 px-4 py-3 sm:px-5">
                        <div>
                          <h2
                            id="availableCouponsTitle"
                            className="text-base font-semibold text-content sm:text-lg"
                          >
                            Available Coupons
                          </h2>
                          <p className="mt-0.5 text-xs text-content-muted sm:text-sm">
                            Eligible coupons for this cart, verified by the
                            server.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAvailableCouponsOpen(false)}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-control text-neutral-500 hover:bg-neutral-100 hover:text-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                          aria-label="Close available coupons"
                        >
                          <X className="h-5 w-5" />
                        </button>
                      </div>

                      <div
                        className={`min-h-0 flex-1 overflow-y-auto p-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5 ${NO_SCROLLBAR}`}
                      >
                        {availableCouponsLoading ? (
                          <div
                            className="flex items-center justify-center gap-2 py-10 text-sm text-neutral-600"
                            role="status"
                          >
                            <LoaderCircle className="h-5 w-5 animate-spin text-primary-700 motion-reduce:animate-none" />
                            Loading eligible coupons…
                          </div>
                        ) : availableCouponsError ? (
                          <p
                            className="rounded-card border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700"
                            role="alert"
                          >
                            {availableCouponsError}
                          </p>
                        ) : availableCoupons.length === 0 ? (
                          <EmptyState
                            title="No coupons available"
                            description="No active coupon currently meets this cart's requirements."
                          />
                        ) : (
                          <div className="space-y-2.5">
                            {availableCoupons.map((coupon) => {
                              const isApplied =
                                activeCoupon?.coupon.code === coupon.code;
                              return (
                                <article
                                  key={coupon.code}
                                  className="rounded-card border border-outline p-3.5 transition-colors hover:border-primary-200 hover:bg-primary-50/30"
                                >
                                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <h3 className="font-semibold text-content">
                                          {coupon.code}
                                        </h3>
                                        <Badge tone="success">
                                          {coupon.discountType === "percentage"
                                            ? `${coupon.discountValue}% off`
                                            : `${formatCurrency(coupon.discountValue)} off`}
                                        </Badge>
                                      </div>
                                      {coupon.description && (
                                        <p className="mt-1 text-sm text-neutral-600">
                                          {coupon.description}
                                        </p>
                                      )}
                                      <dl className="mt-2 grid gap-x-5 gap-y-1 text-xs text-neutral-600 sm:grid-cols-2">
                                        {coupon.minPurchaseAmount != null && (
                                          <div>
                                            <dt className="inline font-medium text-neutral-700">
                                              Minimum purchase:
                                            </dt>{" "}
                                            <dd className="inline">
                                              {formatCurrency(
                                                coupon.minPurchaseAmount,
                                              )}
                                            </dd>
                                          </div>
                                        )}
                                        {coupon.maxDiscount != null && (
                                          <div>
                                            <dt className="inline font-medium text-neutral-700">
                                              Maximum discount:
                                            </dt>{" "}
                                            <dd className="inline">
                                              {formatCurrency(
                                                coupon.maxDiscount,
                                              )}
                                            </dd>
                                          </div>
                                        )}
                                        <div>
                                          <dt className="inline font-medium text-neutral-700">
                                            Expires:
                                          </dt>{" "}
                                          <dd className="inline">
                                            {formatCouponDate(
                                              coupon.expiryDate,
                                            )}
                                          </dd>
                                        </div>
                                        <div>
                                          <dt className="inline font-medium text-neutral-700">
                                            You save:
                                          </dt>{" "}
                                          <dd className="inline font-semibold text-success-700">
                                            {formatCurrency(
                                              coupon.couponDiscountAmount,
                                            )}
                                          </dd>
                                        </div>
                                      </dl>
                                    </div>
                                    <Button
                                      size="sm"
                                      onClick={() =>
                                        handleApplyCoupon(coupon.code)
                                      }
                                      disabled={
                                        couponLoading ||
                                        checkingOut ||
                                        isApplied
                                      }
                                      className={`w-full shrink-0 sm:w-auto ${PRESS}`}
                                    >
                                      {isApplied ? "Applied" : "Apply"}
                                    </Button>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Customer: compact card, details are edited in the popup */}
              <motion.section
                {...revealMotion(0.1)}
                className="shrink-0 rounded-card border border-outline bg-surface p-3 shadow-card"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700">
                      <UserRound className="h-4 w-4" />
                    </div>
                    <p className="truncate text-sm font-semibold text-content">
                      {hasCustomerDetails
                        ? savedName || "Walk-in Customer"
                        : "Customer"}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={openCustomerModal}
                    disabled={checkingOut}
                    className={PRESS}
                  >
                    {hasCustomerDetails ? (
                      <Pencil className="h-4 w-4" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    {hasCustomerDetails ? "Edit Customer" : "Add Customer"}
                  </Button>
                </div>
                {!customerDraft && redemptionError && (
                  <p className="mt-2 text-xs text-danger-700" role="alert">
                    Redeemed points need review. Select Edit Customer to fix
                    them.
                  </p>
                )}
              </motion.section>

              <AnimatePresence>
                {customerDraft && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-900/45 backdrop-blur-[2px] sm:items-center sm:p-4"
                    onKeyDown={(event) => {
                      if (event.key === "Escape") cancelCustomerModal();
                    }}
                  >
                    <motion.div
                      initial={{ opacity: 0, y: 24, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 24, scale: 0.98 }}
                      transition={{ duration: 0.2, ease: "easeOut" }}
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="customerModalTitle"
                      className="flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-panel border border-outline bg-surface shadow-overlay sm:max-w-lg sm:rounded-panel"
                    >
                      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-neutral-100 px-4 py-3 sm:px-5">
                        <h2
                          id="customerModalTitle"
                          className="flex items-center gap-2 text-base font-semibold text-content"
                        >
                          <UserRound className="h-4 w-4 text-primary-700" />
                          Customer details
                        </h2>
                        <button
                          type="button"
                          autoFocus
                          onClick={cancelCustomerModal}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-control text-neutral-500 hover:bg-neutral-100 hover:text-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                          aria-label="Close customer details"
                        >
                          <X className="h-5 w-5" />
                        </button>
                      </div>

                      <div
                        className={`min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:px-5 ${FIELD_MOTION} ${NO_SCROLLBAR}`}
                      >
                        <CustomerPicker
                          selectedCustomer={selectedCustomer}
                          onSelect={(customer) => {
                            setSelectedCustomer(customer);
                            setRedeemPoints("");
                            setCustomerName(customer.name);
                            setCustomerMobile(customer.mobile);
                            setMobileError("");
                          }}
                          onClear={() => {
                            setSelectedCustomer(null);
                            setRedeemPoints("");
                            setCustomerName("");
                            setCustomerMobile("");
                            setMobileError("");
                          }}
                          disabled={checkingOut}
                        />

                        {selectedCustomer && loyaltySettings && (
                          <motion.div
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2, ease: "easeOut" }}
                            className="mt-3 rounded-card border border-warning-200 bg-warning-50/70 p-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold text-warning-800">
                                  Loyalty points
                                </p>
                                <p className="mt-0.5 text-xs text-warning-800">
                                  Available balance: {availableLoyaltyPoints}{" "}
                                  points
                                </p>
                                <p className="mt-0.5 text-xs text-neutral-600">
                                  Earn approximately {estimatedEarnedPoints}{" "}
                                  points on this sale.
                                </p>
                              </div>
                              <div className="w-full sm:w-44">
                                <Input
                                  id="checkoutRedeemPoints"
                                  label="Redeem points"
                                  type="number"
                                  min="0"
                                  step="1"
                                  inputMode="numeric"
                                  value={redeemPoints}
                                  onChange={(event) =>
                                    setRedeemPoints(event.target.value)
                                  }
                                  disabled={checkingOut}
                                  error={redemptionError}
                                />
                                {loyaltyRedeemedAmount > 0 && (
                                  <p className="mt-1 text-xs font-medium text-success-700">
                                    Save {formatCurrency(loyaltyRedeemedAmount)}
                                  </p>
                                )}
                              </div>
                            </div>
                          </motion.div>
                        )}
                        {loyaltySettingsError && (
                          <p
                            className="mt-2.5 text-xs text-danger-700"
                            role="alert"
                          >
                            {loyaltySettingsError} Checkout can continue, but
                            points cannot be redeemed until the rules are
                            available.
                          </p>
                        )}

                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <Input
                            id="checkoutCustomerName"
                            label={
                              selectedCustomer
                                ? "Customer name"
                                : "Walk-in name (optional)"
                            }
                            icon={UserRound}
                            maxLength={120}
                            value={customerName}
                            onChange={(event) =>
                              setCustomerName(event.target.value)
                            }
                            placeholder="Walk-in Customer"
                            disabled={checkingOut || Boolean(selectedCustomer)}
                          />
                          <Input
                            id="checkoutCustomerMobile"
                            label={
                              selectedCustomer
                                ? "Mobile number"
                                : "Walk-in mobile (optional)"
                            }
                            icon={Phone}
                            inputMode="numeric"
                            maxLength={10}
                            value={customerMobile}
                            onChange={handleMobileChange}
                            placeholder="10-digit mobile number"
                            error={mobileError}
                            disabled={checkingOut || Boolean(selectedCustomer)}
                          />
                        </div>

                        <div className="mt-3 space-y-1">
                          <label
                            htmlFor="checkoutOrderNotes"
                            className="flex items-center gap-1.5 text-sm font-medium text-neutral-700"
                          >
                            <FileText className="h-3.5 w-3.5 text-neutral-400" />
                            Order notes (optional)
                          </label>
                          <textarea
                            id="checkoutOrderNotes"
                            rows={2}
                            maxLength={500}
                            value={notes}
                            onChange={(event) => setNotes(event.target.value)}
                            placeholder="Optional packing, delivery counter, or bill remarks…"
                            disabled={checkingOut}
                            className={`w-full resize-none rounded-control border border-outline bg-surface px-3 py-2 text-sm text-content placeholder:text-neutral-400 transition-[border-color,box-shadow] duration-200 ease-out focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-100 disabled:opacity-60 motion-reduce:transition-none ${NO_SCROLLBAR}`}
                          />
                        </div>
                      </div>

                      <div className="flex shrink-0 justify-end gap-2 border-t border-neutral-100 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
                        <Button
                          variant="outline"
                          onClick={cancelCustomerModal}
                          className={PRESS}
                        >
                          Cancel
                        </Button>
                        <Button
                          onClick={saveCustomerModal}
                          disabled={Boolean(mobileError || redemptionError)}
                          className={PRESS}
                        >
                          {customerDraft.selectedCustomer ||
                          customerDraft.customerName.trim()
                            ? "Update"
                            : "Add"}
                        </Button>
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Payment Method Placeholder */}
              <motion.section
                {...revealMotion(0.14)}
                className="shrink-0 rounded-card border border-outline bg-surface p-3.5 shadow-card sm:p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary-50 text-primary-700">
                      <Wallet className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-semibold text-content sm:text-base">
                          Payment Method
                        </h2>
                        <Badge tone="info">Coming Soon</Badge>
                      </div>
                      <p className="mt-0.5 text-sm text-neutral-600">
                        Payment Methods will be available soon.
                      </p>
                      <p className="mt-0.5 text-xs text-content-muted">
                        You can complete checkout now; the sale will be saved as
                        an unpaid walk-in transaction.
                      </p>
                    </div>
                  </div>
                  <CreditCard className="hidden h-6 w-6 shrink-0 text-primary-300 sm:block" />
                </div>
              </motion.section>
            </div>

            {/* Right Column: Bill summary (scrolls) + pinned total & action */}
            <div className="min-h-0 min-w-0 lg:h-full">
              <motion.aside
                {...revealMotion(0.12)}
                className="flex h-full min-h-0 flex-col rounded-card border border-outline bg-surface shadow-card"
              >
                <div className="flex min-h-0 flex-1 flex-col rounded-card">
                  <h2 className="flex shrink-0 items-center gap-2 border-b border-neutral-100 px-4 py-3 text-sm font-semibold text-content sm:text-base">
                    <Receipt className="h-4 w-4 text-primary-700" />
                    Bill &amp; Tax Summary
                  </h2>

                  <div
                    className={`min-h-0 flex-1 overflow-y-auto px-4 py-3 ${NO_SCROLLBAR}`}
                  >
                    {/* Cashier & Reference Metadata */}
                    <div className="mb-3 space-y-1.5 rounded-control border border-outline bg-neutral-50 p-2.5 text-xs text-neutral-600">
                      <div className="flex items-center justify-between gap-2">
                        <span>Cashier</span>
                        <span className="text-right font-semibold text-content">
                          {user?.name || "Staff"}{" "}
                          {user?.role ? (
                            <span className="font-normal text-content-muted">
                              ({user.role})
                            </span>
                          ) : null}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>Invoice / Order ref</span>
                        <span className="font-medium text-neutral-700">
                          Generated on confirmation
                        </span>
                      </div>
                    </div>

                    <dl className="space-y-2 text-sm">
                      <div className="flex justify-between text-neutral-600">
                        <dt>Total item quantity</dt>
                        <dd>{totals.totalQuantity}</dd>
                      </div>
                      <div className="flex justify-between text-neutral-600">
                        <dt>Subtotal</dt>
                        <dd>
                          <AnimatedValue
                            value={formatCurrency(totals.subtotal)}
                          />
                        </dd>
                      </div>
                      {totals.manualDiscountAmount > 0 && (
                        <div className="flex justify-between text-success-700">
                          <dt>
                            Manual discount
                            {activeDiscount?.type === "percentage"
                              ? ` (${activeDiscount.value}%)`
                              : activeDiscount?.type === "fixed"
                                ? " (fixed)"
                                : ""}
                          </dt>
                          <dd>
                            <AnimatedValue
                              value={`-${formatCurrency(totals.manualDiscountAmount)}`}
                            />
                          </dd>
                        </div>
                      )}
                      {activeCoupon && totals.couponDiscountAmount > 0 && (
                        <div className="flex justify-between text-success-700">
                          <dt>Coupon {activeCoupon.coupon.code}</dt>
                          <dd>
                            <AnimatedValue
                              value={`-${formatCurrency(totals.couponDiscountAmount)}`}
                            />
                          </dd>
                        </div>
                      )}
                      {loyaltyRedeemedAmount > 0 && (
                        <div className="flex justify-between text-warning-700">
                          <dt>Loyalty points ({parsedRedeemPoints})</dt>
                          <dd>
                            <AnimatedValue
                              value={`-${formatCurrency(loyaltyRedeemedAmount)}`}
                            />
                          </dd>
                        </div>
                      )}
                      <div className="flex justify-between text-neutral-600">
                        <dt>Taxable amount</dt>
                        <dd>
                          <AnimatedValue
                            value={formatCurrency(totals.taxableAmount)}
                          />
                        </dd>
                      </div>
                    </dl>

                    <div className="my-3 space-y-2 border-t border-neutral-100 pt-3">
                      {totals.taxBreakdown.map((tax) => (
                        <div
                          key={tax.taxRate}
                          className="rounded-control bg-neutral-50 p-2.5 text-xs text-neutral-600"
                        >
                          <div className="flex justify-between gap-2 font-medium text-neutral-700">
                            <span>
                              GST {tax.taxRate}% on{" "}
                              {formatCurrency(tax.taxableAmount)}
                            </span>
                            <span>{formatCurrency(tax.totalTax)}</span>
                          </div>
                          {tax.cgstAmount !== null &&
                            tax.cgstAmount !== undefined && (
                              <div className="mt-1 flex justify-between">
                                <span>CGST</span>
                                <span>{formatCurrency(tax.cgstAmount)}</span>
                              </div>
                            )}
                          {tax.sgstAmount !== null &&
                            tax.sgstAmount !== undefined && (
                              <div className="flex justify-between">
                                <span>SGST</span>
                                <span>{formatCurrency(tax.sgstAmount)}</span>
                              </div>
                            )}
                          {tax.igstAmount !== null &&
                            tax.igstAmount !== undefined && (
                              <div className="mt-1 flex justify-between">
                                <span>IGST</span>
                                <span>{formatCurrency(tax.igstAmount)}</span>
                              </div>
                            )}
                          {tax.taxType === "unconfigured" && (
                            <p className="mt-1 text-warning-700">
                              Tax split is unavailable until store jurisdiction
                              is configured.
                            </p>
                          )}
                        </div>
                      ))}
                    </div>

                    <dl className="border-t border-neutral-100 pt-3 text-sm">
                      <div className="flex justify-between text-neutral-600">
                        <dt>Total tax</dt>
                        <dd>
                          <AnimatedValue
                            value={formatCurrency(totals.taxTotal)}
                          />
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Pinned footer: payable total + primary action */}
                  <div className="shrink-0 space-y-2.5 rounded-b-card border-t border-outline bg-surface px-4 pb-3.5 pt-3 lg:pb-4">
                    <fieldset
                      disabled={
                        checkingOut ||
                        Boolean(pendingRazorpayVerification) ||
                        paymentRecoveryPending
                      }
                      className="space-y-2 border-b border-neutral-100 pb-3 disabled:opacity-70"
                    >
                      <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-content-muted">
                        Payment method
                      </legend>
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-control border border-outline px-3 py-2 text-sm text-content transition-colors hover:border-primary-200 has-[:checked]:border-primary-300 has-[:checked]:bg-primary-50">
                        <input
                          type="radio"
                          name="checkoutPaymentMethod"
                          value="cash"
                          checked={paymentMethod === "cash"}
                          onChange={() => setPaymentMethod("cash")}
                          className="accent-primary-600"
                        />
                        <Wallet className="h-4 w-4 text-primary-700" />
                        <span className="font-medium">Cash</span>
                      </label>
                      <label className="flex cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-1 rounded-control border border-outline px-3 py-2 text-sm text-content transition-colors hover:border-primary-200 has-[:checked]:border-primary-300 has-[:checked]:bg-primary-50">
                        <input
                          type="radio"
                          name="checkoutPaymentMethod"
                          value="razorpay"
                          checked={paymentMethod === "razorpay"}
                          onChange={() => setPaymentMethod("razorpay")}
                          className="accent-primary-600"
                        />
                        <CreditCard className="h-4 w-4 shrink-0 text-primary-700" />
                        <span className="font-medium">Razorpay</span>
                        <span className="ml-auto text-[11px] text-content-muted">
                          UPI · cards · net banking
                        </span>
                      </label>
                    </fieldset>
                    <dl>
                      <div className="flex items-baseline justify-between text-base font-semibold text-content">
                        <dt>Final payable amount</dt>
                        <dd className="text-xl text-primary-700 tabular-nums">
                          <AnimatedValue
                            value={formatCurrency(payableAmount)}
                          />
                        </dd>
                      </div>
                    </dl>

                    <div className="flex items-center gap-2 rounded-control bg-success-50 px-3 py-1.5 text-[11px] leading-snug text-success-800">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-success-700" />
                      <span>
                        Backend revalidates prices, stock, batch availability,
                        and GST on confirmation.
                      </span>
                    </div>

                    <div className="hidden lg:block">
                      {renderCompleteSaleButton("w-full")}
                    </div>
                  </div>
                </div>
              </motion.aside>
            </div>
          </div>

          {/* Tablet / mobile: payable amount + Complete Sale always reachable.
                Sticky inside the scrolling area, so it never covers cart items or inputs. */}
          <div className="no-print sticky bottom-0 z-20 shrink-0 rounded-panel border border-outline bg-surface/95 p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-overlay backdrop-blur lg:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap sm:gap-3">
              <div className="min-w-0 leading-tight">
                <p className="text-[11px] font-medium text-content-muted">
                  Final payable amount
                </p>
                <p className="truncate text-lg font-bold text-primary-700 tabular-nums">
                  <AnimatedValue value={formatCurrency(payableAmount)} />
                </p>
              </div>
              {renderCompleteSaleButton("shrink-0 px-3.5 text-sm sm:px-8 sm:text-base")}
            </div>
          </div>
        </>
      )}
    </div>
  );

  if (isModal) {
    return (
      <Modal
        isOpen
        onClose={handleCloseModal}
        title={
          checkoutSaleResult
            ? `Sale ${checkoutSaleResult.saleNumber}`
            : "Checkout"
        }
        maxWidth="max-w-full sm:max-w-[95vw] 2xl:max-w-[1440px]"
        dialogClassName="max-sm:h-dvh max-sm:max-h-dvh max-sm:rounded-none max-sm:border-0"
      >
        <PageTransition
          className={`h-[calc(100dvh-5.5rem-env(safe-area-inset-bottom))] min-h-[20rem] overflow-y-auto sm:h-[calc(90dvh-7rem)] lg:overflow-hidden ${NO_SCROLLBAR}`}
        >
          <MotionConfig reducedMotion="user">{checkoutContent}</MotionConfig>
        </PageTransition>
      </Modal>
    );
  }

  return (
    <PageTransition>
      <MotionConfig reducedMotion="user">{checkoutContent}</MotionConfig>
    </PageTransition>
  );
};
