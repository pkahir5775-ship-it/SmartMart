import { create } from "zustand";
import { persist } from "zustand/middleware";

const MAX_CACHED_HELD_BILLS = 100;

const normalizeOwnerId = (value) => {
  const ownerId =
    typeof value === "string"
      ? value.trim()
      : value && typeof value.toString === "function"
        ? value.toString().trim()
        : "";
  return ownerId && ownerId.length <= 128 ? ownerId : null;
};

const sanitizeHeldBill = (bill) => {
  if (!bill || typeof bill._id !== "string" || typeof bill.holdNumber !== "string") {
    return null;
  }
  const items = Array.isArray(bill.items)
    ? bill.items
        .filter(
          (item) =>
            item &&
            typeof item.productName === "string" &&
            Number.isSafeInteger(Number(item.quantity)) &&
            Number(item.quantity) > 0
        )
        .map((item) => ({
          productId: String(item.productId || ""),
          productName: item.productName,
          sku: String(item.sku || ""),
          quantity: Number(item.quantity),
          unitSellingPrice: Number.isFinite(Number(item.unitSellingPrice))
            ? Number(item.unitSellingPrice)
            : 0,
          taxRate: Number.isFinite(Number(item.taxRate)) ? Number(item.taxRate) : 0
        }))
    : [];

  if (items.length === 0) return null;

  const discount =
    bill.discount &&
    ["percentage", "fixed"].includes(bill.discount.type) &&
    Number.isFinite(Number(bill.discount.value))
      ? {
          type: bill.discount.type,
          value: Number(bill.discount.value),
          amount: Number.isFinite(Number(bill.discount.amount))
            ? Number(bill.discount.amount)
            : 0
        }
      : { type: "none", value: 0, amount: 0 };

  return {
    _id: bill._id,
    holdNumber: bill.holdNumber,
    note: typeof bill.note === "string" ? bill.note : "",
    items,
    discount,
    estimatedTotal: Number.isFinite(Number(bill.estimatedTotal))
      ? Number(bill.estimatedTotal)
      : 0,
    createdAt: bill.createdAt || null,
    updatedAt: bill.updatedAt || null
  };
};

export const sanitizePersistedHeldBillsState = (persistedState) => {
  const ownerId = normalizeOwnerId(persistedState?.ownerId);
  if (!ownerId || !Array.isArray(persistedState?.heldBills)) {
    return { ownerId, heldBills: [] };
  }
  const heldBills = [];
  for (const bill of persistedState.heldBills) {
    if (heldBills.length >= MAX_CACHED_HELD_BILLS) break;
    const sanitized = sanitizeHeldBill(bill);
    if (sanitized) heldBills.push(sanitized);
  }
  return { ownerId, heldBills };
};

const areHeldBillsEqual = (current, next) => {
  if (current.length !== next.length) return false;
  return current.every((bill, index) => {
    const candidate = next[index];
    return (
      bill._id === candidate?._id &&
      bill.holdNumber === candidate?.holdNumber &&
      bill.updatedAt === candidate?.updatedAt &&
      bill.estimatedTotal === candidate?.estimatedTotal &&
      bill.note === candidate?.note
    );
  });
};

export const useHeldBillsStore = create(
  persist(
    (set, get) => ({
      ownerId: null,
      heldBills: [],
      hasSyncedOnce: false,

      setOwner: (ownerId) => {
        const normalized = normalizeOwnerId(ownerId);
        set((state) => {
          if (state.ownerId === normalized) return state;
          return {
            ownerId: normalized,
            heldBills: [],
            hasSyncedOnce: false
          };
        });
      },

      resetForLogout: () => {
        const state = get();
        if (
          state.ownerId === null &&
          state.heldBills.length === 0 &&
          state.hasSyncedOnce === false
        ) {
          return;
        }
        set({
          ownerId: null,
          heldBills: [],
          hasSyncedOnce: false
        });
      },

      setHeldBills: (ownerId, heldBills) => {
        const normalized = normalizeOwnerId(ownerId);
        if (!normalized) return;
        const sanitized = (Array.isArray(heldBills) ? heldBills : [])
          .slice(0, MAX_CACHED_HELD_BILLS)
          .map(sanitizeHeldBill)
          .filter(Boolean);

        set((state) => {
          if (
            state.ownerId === normalized &&
            state.hasSyncedOnce === true &&
            areHeldBillsEqual(state.heldBills, sanitized)
          ) {
            return state;
          }
          return {
            ownerId: normalized,
            heldBills: sanitized,
            hasSyncedOnce: true
          };
        });
      },

      prependHeldBill: (ownerId, heldBill) => {
        const normalized = normalizeOwnerId(ownerId);
        const sanitized = sanitizeHeldBill(heldBill);
        if (!normalized || !sanitized) return;

        set((state) => {
          const base =
            state.ownerId === normalized
              ? state.heldBills.filter((bill) => bill._id !== sanitized._id)
              : [];
          return {
            ownerId: normalized,
            heldBills: [sanitized, ...base]
          };
        });
      },

      removeHeldBill: (heldBillId) => {
        set((state) => {
          const next = state.heldBills.filter((bill) => bill._id !== heldBillId);
          if (next.length === state.heldBills.length) return state;
          return { heldBills: next };
        });
      }
    }),
    {
      name: "smartmart-held-bills",
      version: 1,
      partialize: (state) => ({
        ownerId: state.ownerId,
        heldBills: state.heldBills
      }),
      migrate: (persistedState) => sanitizePersistedHeldBillsState(persistedState),
      merge: (persistedState, currentState) => ({
        ...currentState,
        ...sanitizePersistedHeldBillsState(persistedState),
        hasSyncedOnce: false
      })
    }
  )
);
