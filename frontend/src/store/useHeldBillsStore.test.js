import assert from "node:assert/strict";
import test from "node:test";

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key)
};
globalThis.window = { localStorage: globalThis.localStorage };

const { sanitizePersistedHeldBillsState, useHeldBillsStore } = await import(
  "./useHeldBillsStore.js?held-bills-store-test"
);

const ownerA = "aaaaaaaaaaaaaaaaaaaaaaaa";
const ownerB = "bbbbbbbbbbbbbbbbbbbbbbbb";

test("caches held bills for immediate hydration after reload and tracks session sync", async () => {
  const store = useHeldBillsStore.getState();
  store.resetForLogout();
  store.setHeldBills(ownerA, [
    {
      _id: "hold-1",
      holdNumber: "HOLD-20261209-0001",
      note: "Counter 1",
      items: [
        {
          productId: "0123456789abcdef01234567",
          productName: "Milk",
          sku: "MILK-1",
          quantity: 2,
          unitSellingPrice: 40,
          taxRate: 5
        }
      ],
      discount: { type: "none", value: 0, amount: 0 },
      estimatedTotal: 84,
      createdAt: "2026-12-09T10:00:00.000Z"
    }
  ]);

  assert.equal(useHeldBillsStore.getState().hasSyncedOnce, true);

  const reloaded = await import(
    "./useHeldBillsStore.js?held-bills-store-reload"
  );
  const reloadedState = reloaded.useHeldBillsStore.getState();
  assert.equal(reloadedState.ownerId, ownerA);
  assert.equal(reloadedState.heldBills.length, 1);
  assert.equal(reloadedState.heldBills[0].holdNumber, "HOLD-20261209-0001");
  assert.equal(reloadedState.hasSyncedOnce, false);
});

test("isolates cached held bills by owner and supports prepend/remove updates", () => {
  const store = useHeldBillsStore.getState();
  store.resetForLogout();
  store.setOwner(ownerA);
  store.prependHeldBill(ownerA, {
    _id: "hold-2",
    holdNumber: "HOLD-20261209-0002",
    items: [
      {
        productId: "0123456789abcdef01234567",
        productName: "Bread",
        quantity: 1,
        unitSellingPrice: 30,
        taxRate: 0
      }
    ],
    estimatedTotal: 30
  });
  assert.equal(useHeldBillsStore.getState().heldBills.length, 1);

  store.setOwner(ownerB);
  assert.equal(useHeldBillsStore.getState().ownerId, ownerB);
  assert.deepEqual(useHeldBillsStore.getState().heldBills, []);

  store.prependHeldBill(ownerB, {
    _id: "hold-3",
    holdNumber: "HOLD-20261209-0003",
    items: [
      {
        productId: "0123456789abcdef01234567",
        productName: "Tea",
        quantity: 1,
        unitSellingPrice: 50,
        taxRate: 5
      }
    ],
    estimatedTotal: 52.5
  });
  store.removeHeldBill("hold-3");
  assert.deepEqual(useHeldBillsStore.getState().heldBills, []);
});

test("sanitizes corrupted persisted held bills safely", () => {
  const sanitized = sanitizePersistedHeldBillsState({
    ownerId: ownerA,
    heldBills: [
      { _id: "bad-no-items", holdNumber: "HOLD-1", items: [] },
      { holdNumber: "MISSING-ID", items: [{ productName: "A", quantity: 1 }] }
    ]
  });
  assert.deepEqual(sanitized, { ownerId: ownerA, heldBills: [] });

  assert.deepEqual(
    sanitizePersistedHeldBillsState({
      ownerId: null,
      heldBills: [{ _id: "x", holdNumber: "H1", items: [{ productName: "A", quantity: 1 }] }]
    }),
    { ownerId: null, heldBills: [] }
  );
});
