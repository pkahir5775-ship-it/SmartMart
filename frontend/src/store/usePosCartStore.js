import { create } from "zustand";
import { persist } from "zustand/middleware";

const MAX_CART_ITEMS = 100;
const MAX_CART_QUANTITY = 1000000;
const PRODUCT_ID_PATTERN = /^[0-9a-f]{24}$/i;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

const normalizeProductId = (value) =>
  typeof value === "string" && PRODUCT_ID_PATTERN.test(value)
    ? value.toLowerCase()
    : null;

const normalizeOwnerId = (value) => {
  const ownerId =
    typeof value === "string"
      ? value.trim()
      : value && typeof value.toString === "function"
        ? value.toString().trim()
        : "";
  return ownerId && ownerId.length <= 128 ? ownerId : null;
};

export const getPosCartOwnerId = (user) =>
  normalizeOwnerId(user?.id ?? user?._id);

const normalizeDiscount = (discount) => {
  if (
    !discount ||
    !Number.isFinite(discount.value) ||
    discount.value <= 0
  ) {
    return null;
  }
  if (
    discount.type === "percentage" &&
    discount.value <= 100
  ) {
    return { type: "percentage", value: discount.value };
  }
  if (discount.type === "fixed") {
    return { type: "fixed", value: discount.value };
  }
  return null;
};

const normalizeCouponCode = (value) =>
  typeof value === "string" && /^[A-Za-z0-9_-]{3,32}$/.test(value.trim())
    ? value.trim().toUpperCase()
    : "";

const sanitizePersistedText = (value, fallback = "", maxLength = 200) => {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : fallback;
};

const sanitizePersistedNumber = (value, fallback = 0) => {
  if (value === null || value === undefined || value === "") return fallback;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
};

const buildPersistedCartItem = (item, productId, quantity) => ({
  productId,
  quantity,
  name: sanitizePersistedText(item?.name, "Restoring product…"),
  sku: sanitizePersistedText(item?.sku, "", 100),
  barcode: sanitizePersistedText(item?.barcode, "", 100),
  imageUrl: sanitizePersistedText(item?.imageUrl, "", 1000),
  unit: sanitizePersistedText(item?.unit, "pcs", 40),
  sellingPrice: sanitizePersistedNumber(item?.sellingPrice, 0),
  gstRate: sanitizePersistedNumber(item?.gstRate, 0),
  availableStock: sanitizePersistedNumber(item?.availableStock, quantity),
  isActive: item?.isActive !== false,
  inventoryConsistent: item?.inventoryConsistent !== false
});

const sanitizeCartItems = (items) => {
  if (!Array.isArray(items)) return [];

  const sanitizedItems = [];
  const itemIndexByProductId = new Map();
  for (const item of items) {
    if (sanitizedItems.length >= MAX_CART_ITEMS) break;
    const productId = normalizeProductId(item?.productId);
    const quantity = item?.quantity;
    if (
      !productId ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_CART_QUANTITY
    ) {
      continue;
    }

    const existingIndex = itemIndexByProductId.get(productId);
    if (existingIndex === undefined) {
      itemIndexByProductId.set(productId, sanitizedItems.length);
      sanitizedItems.push(buildPersistedCartItem(item, productId, quantity));
      continue;
    }

    const combinedQuantity = sanitizedItems[existingIndex].quantity + quantity;
    if (combinedQuantity > MAX_CART_QUANTITY) {
      sanitizedItems.splice(existingIndex, 1);
      itemIndexByProductId.delete(productId);
      continue;
    }
    sanitizedItems[existingIndex].quantity = combinedQuantity;
  }

  return sanitizedItems;
};

export const sanitizePersistedCartState = (persistedState) => {
  const cartOwnerId = normalizeOwnerId(persistedState?.cartOwnerId);
  const items = cartOwnerId ? sanitizeCartItems(persistedState?.items) : [];
  const discount = items.length
    ? normalizeDiscount(persistedState?.discount)
    : null;
  const candidateAttempt = persistedState?.checkoutAttempt;
  const checkoutAttempt =
    items.length > 0 &&
    typeof candidateAttempt?.fingerprint === "string" &&
    candidateAttempt.fingerprint.length <= 12000 &&
    IDEMPOTENCY_KEY_PATTERN.test(candidateAttempt.key)
      ? {
          fingerprint: candidateAttempt.fingerprint,
          key: candidateAttempt.key
        }
      : null;
  const couponCode = items.length
    ? normalizeCouponCode(persistedState?.couponCode)
    : "";

  return { cartOwnerId, items, discount, couponCode, checkoutAttempt };
};

const getAvailableStock = (product) => {
  const stock = Number(product.availableStock ?? product.totalStock);
  return Number.isFinite(stock) ? Math.max(0, stock) : 0;
};

const getProductSnapshot = (product) => ({
  productId: String(product._id),
  name: product.name,
  sku: product.sku,
  barcode: product.barcode || "",
  imageUrl: product.imageUrl || "",
  unit: product.unit || "pcs",
  sellingPrice: Number(product.sellingPrice),
  gstRate: Number(product.gstRate) || 0,
  availableStock: getAvailableStock(product),
  isActive: product.isActive !== false,
  inventoryConsistent: product.inventoryConsistent !== false
});

export const getSellableBatchStock = (batches, now = Date.now()) =>
  (Array.isArray(batches) ? batches : []).reduce((total, batch) => {
    const quantity = Number(batch.quantity);
    const expiryTime = batch.expiryDate
      ? new Date(batch.expiryDate).getTime()
      : null;
    if (
      batch.status === "active" &&
      Number.isFinite(quantity) &&
      quantity > 0 &&
      (expiryTime === null || expiryTime > now)
    ) {
      return total + quantity;
    }
    return total;
  }, 0);

export const reconcileCartWithInventory = (
  cartItems,
  inventoryDetails,
  now = Date.now()
) => {
  const items = [];
  let removedCount = 0;

  cartItems.forEach((cartItem, index) => {
    const detail = inventoryDetails[index];
    const product = detail?.product;
    if (
      !product ||
      product.isActive === false ||
      String(product._id).toLowerCase() !== cartItem.productId
    ) {
      removedCount += 1;
      return;
    }

    const batches = Array.isArray(detail.batches) ? detail.batches : [];
    const recordedBatchStock = batches.reduce((total, batch) => {
      const quantity = Number(batch.quantity);
      return Number.isFinite(quantity) && quantity > 0
        ? total + quantity
        : total;
    }, 0);
    const totalStock = Number(product.totalStock);
    const inventoryConsistent =
      Number.isSafeInteger(totalStock) && recordedBatchStock === totalStock;
    const availableStock = getSellableBatchStock(batches, now);
    const snapshot = getProductSnapshot({
      ...product,
      availableStock,
      inventoryConsistent
    });

    if (
      !snapshot.name ||
      !snapshot.sku ||
      !Number.isFinite(snapshot.sellingPrice) ||
      snapshot.sellingPrice < 0 ||
      !Number.isFinite(snapshot.gstRate) ||
      snapshot.gstRate < 0
    ) {
      removedCount += 1;
      return;
    }

    items.push({ ...snapshot, quantity: cartItem.quantity });
  });

  return {
    items,
    removedCount,
    invalidItems: items.filter(
      (item) =>
        !item.inventoryConsistent ||
        !item.isActive ||
        item.quantity > item.availableStock
    )
  };
};

export const hasCartSnapshotChanged = (previousItems, refreshedItems) => {
  if (previousItems.length !== refreshedItems.length) return true;
  const refreshedById = new Map(
    refreshedItems.map((item) => [item.productId, item])
  );
  return previousItems.some((previous) => {
    const refreshed = refreshedById.get(previous.productId);
    return (
      !refreshed ||
      previous.name !== refreshed.name ||
      previous.sku !== refreshed.sku ||
      previous.sellingPrice !== refreshed.sellingPrice ||
      previous.gstRate !== refreshed.gstRate ||
      previous.availableStock !== refreshed.availableStock ||
      previous.isActive !== refreshed.isActive ||
      previous.inventoryConsistent !== refreshed.inventoryConsistent
    );
  });
};

export const usePosCartStore = create(
  persist(
    (set, get) => ({
      cartOwnerId: null,
      items: [],
      discount: null,
      couponCode: "",
      checkoutAttempt: null,
      cartNeedsRevalidation: false,

      setCartOwner: (ownerId) => {
        const cartOwnerId = normalizeOwnerId(ownerId);
        set((state) => {
          if (state.cartOwnerId === cartOwnerId) return state;
          return {
            cartOwnerId,
            items: [],
            discount: null,
            couponCode: "",
            checkoutAttempt: null,
            cartNeedsRevalidation: false
          };
        });
      },

      resetForLogout: () => {
        const state = get();
        if (
          state.cartOwnerId === null &&
          state.items.length === 0 &&
          state.discount === null &&
          state.couponCode === "" &&
          state.checkoutAttempt === null &&
          state.cartNeedsRevalidation === false
        ) {
          return;
        }
        set({
          cartOwnerId: null,
          items: [],
          discount: null,
          couponCode: "",
          checkoutAttempt: null,
          cartNeedsRevalidation: false
        });
      },

      setRevalidatedItems: (items) =>
        set((state) => {
          const sameCart =
            state.items.length === items.length &&
            state.items.every(
              (item, index) =>
                item.productId === items[index]?.productId &&
                item.quantity === items[index]?.quantity
            );
          return {
            items,
            discount: items.length ? state.discount : null,
            couponCode: items.length ? state.couponCode : "",
            checkoutAttempt: sameCart ? state.checkoutAttempt : null,
            cartNeedsRevalidation: false
          };
        }),

      setCheckoutAttempt: (checkoutAttempt) => set({ checkoutAttempt }),

      setCouponCode: (couponCode) =>
        set({ couponCode: normalizeCouponCode(couponCode) }),

      restoreHeldCart: ({ items = [], discount = null } = {}) => {
        const restoredItems = (Array.isArray(items) ? items : [])
          .filter((item) => item?._id && item?.name && Number.isSafeInteger(item.quantity) && item.quantity >= 1)
          .map((item) => ({
            ...getProductSnapshot(item),
            quantity: item.quantity
          }));

        set({
          items: restoredItems,
          discount: restoredItems.length > 0 ? normalizeDiscount(discount) : null,
          couponCode: "",
          checkoutAttempt: null,
          cartNeedsRevalidation: false
        });
      },

  addProduct: (product) => {
    if (!product?._id || !product.name) {
      return { ok: false, message: "This product cannot be added to the cart." };
    }
    if (product.isActive === false) {
      return { ok: false, message: "This product is inactive." };
    }

    const snapshot = getProductSnapshot(product);
    const quantityLimit = Math.floor(snapshot.availableStock);
    if (quantityLimit < 1) {
      return { ok: false, message: `${product.name} is out of stock.` };
    }
    if (
      !Number.isFinite(snapshot.sellingPrice) ||
      snapshot.sellingPrice < 0 ||
      !Number.isFinite(snapshot.gstRate) ||
      snapshot.gstRate < 0
    ) {
      return { ok: false, message: `${product.name} has invalid price or tax information.` };
    }

    let result = { ok: true };
    set((state) => {
      const existing = state.items.find(
        (item) => item.productId === snapshot.productId
      );

      if (!existing) {
        return {
          items: [...state.items, { ...snapshot, quantity: 1 }],
          checkoutAttempt: null
        };
      }

      if (existing.quantity >= quantityLimit) {
        result = {
          ok: false,
          message: `Only ${quantityLimit} ${product.unit || "unit"} available for ${product.name}.`
        };
        return {
          items: state.items.map((item) =>
            item.productId === snapshot.productId
              ? { ...item, ...snapshot }
              : item
          )
        };
      }

      return {
        items: state.items.map((item) =>
          item.productId === snapshot.productId
            ? { ...item, ...snapshot, quantity: item.quantity + 1 }
            : item
        ),
        checkoutAttempt: null
      };
    });

    return result;
  },

  setQuantity: (productId, quantity) => {
    let result = { ok: false, message: "Product is no longer in the cart." };
    set((state) => {
      const item = state.items.find((cartItem) => cartItem.productId === productId);
      if (!item) return state;

      if (!Number.isSafeInteger(quantity) || quantity < 1) {
        result = { ok: false, message: "Quantity must be a positive whole number." };
        return state;
      }

      const quantityLimit = Math.floor(item.availableStock);
      if (quantity > quantityLimit && quantity > item.quantity) {
        result = {
          ok: false,
          message: `Quantity cannot exceed the ${quantityLimit} available units.`
        };
        return state;
      }

      result = { ok: true };
      return {
        items: state.items.map((cartItem) =>
          cartItem.productId === productId
            ? { ...cartItem, quantity }
            : cartItem
        ),
        checkoutAttempt: null
      };
    });
    return result;
  },

  removeProduct: (productId) =>
    set((state) => {
      const items = state.items.filter((item) => item.productId !== productId);
      return {
        items,
        ...(items.length === 0
          ? { discount: null, couponCode: "" }
          : {}),
        checkoutAttempt: null
      };
    }),

  setDiscount: (discount) => set({ discount, checkoutAttempt: null }),

  clearCoupon: () => set({ couponCode: "" }),

  clearCart: () =>
    set({
      items: [],
      discount: null,
      couponCode: "",
      checkoutAttempt: null,
      cartNeedsRevalidation: false
    })
    }),
    {
      name: "smartmart-pos-cart",
      version: 1,
      partialize: (state) => ({
        cartOwnerId: state.cartOwnerId,
        items: state.items.map(
          ({
            productId,
            quantity,
            name,
            sku,
            barcode,
            imageUrl,
            unit,
            sellingPrice,
            gstRate,
            availableStock,
            isActive,
            inventoryConsistent
          }) => ({
            productId,
            quantity,
            name,
            sku,
            barcode,
            imageUrl,
            unit,
            sellingPrice,
            gstRate,
            availableStock,
            isActive,
            inventoryConsistent
          })
        ),
        discount: state.discount,
        couponCode: state.couponCode,
        checkoutAttempt: state.checkoutAttempt
      }),
      migrate: (persistedState) => sanitizePersistedCartState(persistedState),
      merge: (persistedState, currentState) => {
        const sanitized = sanitizePersistedCartState(persistedState);
        return {
          ...currentState,
          ...sanitized,
          cartNeedsRevalidation: sanitized.items.length > 0
        };
      }
    }
  )
);

const roundCurrency = (value) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const calculateTaxBreakdown = (taxableAmount, gstRate, taxType) => {
  const totalTax = roundCurrency((taxableAmount * gstRate) / 100);
  if (taxType === "intrastate") {
    const cgstAmount = roundCurrency(totalTax / 2);
    return {
      taxType,
      cgstAmount,
      sgstAmount: roundCurrency(totalTax - cgstAmount),
      igstAmount: null,
      totalTax
    };
  }
  if (taxType === "interstate") {
    return {
      taxType,
      cgstAmount: null,
      sgstAmount: null,
      igstAmount: totalTax,
      totalTax
    };
  }
  return {
    taxType: "unconfigured",
    cgstAmount: null,
    sgstAmount: null,
    igstAmount: null,
    totalTax
  };
};

export const calculatePosTotals = (
  items,
  discount = null,
  taxType = "unconfigured",
  coupon = null
) => {
  const lines = items.map((item) => ({
    ...item,
    lineSubtotal: roundCurrency(item.sellingPrice * item.quantity)
  }));
  const subtotal = roundCurrency(
    lines.reduce((total, item) => total + item.lineSubtotal, 0)
  );
  let discountAmount = 0;
  let discountError = "";
  if (discount) {
    if (!Number.isFinite(discount.value) || discount.value <= 0) {
      discountError = "Enter a discount greater than zero.";
    } else if (discount.type === "percentage" && discount.value <= 100) {
      discountAmount = roundCurrency((subtotal * discount.value) / 100);
    } else if (discount.type === "fixed" && discount.value <= subtotal) {
      discountAmount = roundCurrency(discount.value);
    } else {
      discountError =
        discount.type === "percentage"
          ? "Percentage discount cannot exceed 100%."
          : "Fixed discount cannot exceed the cart subtotal.";
    }
  }

  const eligibleSubtotal = roundCurrency(subtotal - discountAmount);
  let couponDiscountAmount = 0;
  if (!discountError && coupon) {
    if (
      !Number.isFinite(coupon.discountAmount) ||
      coupon.discountAmount < 0 ||
      coupon.discountAmount > eligibleSubtotal
    ) {
      discountError = "Coupon discount exceeds the eligible cart amount.";
    } else {
      couponDiscountAmount = roundCurrency(coupon.discountAmount);
    }
  }

  let allocatedDiscount = 0;
  let allocatedCouponDiscount = 0;
  let taxableAmount = 0;
  let taxTotal = 0;
  const taxByRate = new Map();
  const pricedItems = lines.map((item, index) => {
    let manualLineDiscount = 0;
    if (!discountError && subtotal > 0 && discountAmount > 0) {
      const remainingDiscount = roundCurrency(discountAmount - allocatedDiscount);
      manualLineDiscount =
        index === lines.length - 1
          ? remainingDiscount
          : Math.min(
              remainingDiscount,
              roundCurrency((discountAmount * item.lineSubtotal) / subtotal)
            );
      manualLineDiscount = Math.max(
        0,
        Math.min(item.lineSubtotal, manualLineDiscount)
      );
      allocatedDiscount = roundCurrency(
        allocatedDiscount + manualLineDiscount
      );
    }

    const lineEligibleAmount = roundCurrency(
      item.lineSubtotal - manualLineDiscount
    );
    let lineCouponDiscount = 0;
    if (!discountError && eligibleSubtotal > 0 && couponDiscountAmount > 0) {
      const remainingCouponDiscount = roundCurrency(
        couponDiscountAmount - allocatedCouponDiscount
      );
      lineCouponDiscount =
        index === lines.length - 1
          ? remainingCouponDiscount
          : Math.min(
              remainingCouponDiscount,
              roundCurrency(
                (couponDiscountAmount * lineEligibleAmount) / eligibleSubtotal
              )
            );
      lineCouponDiscount = Math.max(
        0,
        Math.min(lineEligibleAmount, lineCouponDiscount)
      );
      allocatedCouponDiscount = roundCurrency(
        allocatedCouponDiscount + lineCouponDiscount
      );
    }

    const lineDiscount = roundCurrency(
      manualLineDiscount + lineCouponDiscount
    );
    const lineTaxableAmount = roundCurrency(item.lineSubtotal - lineDiscount);
    const lineTax = calculateTaxBreakdown(
      lineTaxableAmount,
      item.gstRate,
      taxType
    );
    taxableAmount = roundCurrency(taxableAmount + lineTaxableAmount);
    taxTotal = roundCurrency(taxTotal + lineTax.totalTax);

    const group = taxByRate.get(item.gstRate) || {
      taxRate: item.gstRate,
      taxableAmount: 0,
      taxType: lineTax.taxType,
      cgstAmount: lineTax.cgstAmount === null ? null : 0,
      sgstAmount: lineTax.sgstAmount === null ? null : 0,
      igstAmount: lineTax.igstAmount === null ? null : 0,
      totalTax: 0
    };
    group.taxableAmount = roundCurrency(group.taxableAmount + lineTaxableAmount);
    group.totalTax = roundCurrency(group.totalTax + lineTax.totalTax);
    if (group.cgstAmount !== null) {
      group.cgstAmount = roundCurrency(group.cgstAmount + lineTax.cgstAmount);
      group.sgstAmount = roundCurrency(group.sgstAmount + lineTax.sgstAmount);
    }
    if (group.igstAmount !== null) {
      group.igstAmount = roundCurrency(group.igstAmount + lineTax.igstAmount);
    }
    taxByRate.set(item.gstRate, group);

    return {
      ...item,
      lineDiscount,
      taxableAmount: lineTaxableAmount,
      taxBreakdown: lineTax,
      lineTotal: roundCurrency(lineTaxableAmount + lineTax.totalTax)
    };
  });

  return {
    subtotal,
    totalQuantity: items.reduce((total, item) => total + item.quantity, 0),
    manualDiscountAmount: discountError ? 0 : discountAmount,
    couponDiscountAmount: discountError ? 0 : couponDiscountAmount,
    totalDiscount: discountError
      ? 0
      : roundCurrency(discountAmount + couponDiscountAmount),
    discountError,
    taxableAmount,
    taxTotal,
    total: roundCurrency(taxableAmount + taxTotal),
    items: pricedItems,
    taxBreakdown: [...taxByRate.values()].sort(
      (rateA, rateB) => rateA.taxRate - rateB.taxRate
    )
  };
};
