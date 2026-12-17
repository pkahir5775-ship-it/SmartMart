import assert from "node:assert/strict";
import test from "node:test";

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key)
};
globalThis.window = { localStorage: globalThis.localStorage };

const {
  getSellableBatchStock,
  getPosCartOwnerId,
  hasCartSnapshotChanged,
  reconcileCartWithInventory,
  sanitizePersistedCartState,
  usePosCartStore
} = await import("./usePosCartStore.js?pos-cart-tests");

const cartOwnerId = "aaaaaaaaaaaaaaaaaaaaaaaa";
const productId = "0123456789abcdef01234567";

test("resolves cart ownership from formatted auth profiles and legacy Mongo IDs", () => {
  assert.equal(getPosCartOwnerId({ id: cartOwnerId }), cartOwnerId);
  assert.equal(getPosCartOwnerId({ _id: cartOwnerId }), cartOwnerId);
  assert.equal(getPosCartOwnerId(null), null);
});

test("persists displayable product details for immediate hydration, then requires fresh validation", async () => {
  const store = usePosCartStore.getState();
  store.resetForLogout();
  store.setCartOwner(cartOwnerId);
  assert.equal(
    store.addProduct({
      _id: productId,
      name: "Old product name",
      sku: "OLD-SKU",
      barcode: "8901234567890",
      unit: "pack",
      sellingPrice: 45,
      gstRate: 5,
      totalStock: 10,
      availableStock: 10,
      isActive: true
    }).ok,
    true
  );
  usePosCartStore.getState().setDiscount({ type: "percentage", value: 10 });
  usePosCartStore.getState().setCheckoutAttempt({
    fingerprint: '{"items":[{"productId":"0123456789abcdef01234567","quantity":1}]}',
    key: "checkout-attempt-123"
  });

  const saved = JSON.parse(localStorage.getItem("smartmart-pos-cart"));
  assert.equal(saved.state.cartOwnerId, cartOwnerId);
  assert.deepEqual(saved.state.items, [
    {
      productId,
      quantity: 1,
      name: "Old product name",
      sku: "OLD-SKU",
      barcode: "8901234567890",
      imageUrl: "",
      unit: "pack",
      sellingPrice: 45,
      gstRate: 5,
      availableStock: 10,
      isActive: true,
      inventoryConsistent: true
    }
  ]);

  const reloadedModule = await import(
    "./usePosCartStore.js?pos-cart-tests-reload"
  );
  const reloadedState = reloadedModule.usePosCartStore.getState();
  assert.equal(reloadedState.cartNeedsRevalidation, true);
  assert.equal(reloadedState.items[0].productId, productId);
  assert.equal(reloadedState.items[0].quantity, 1);
  assert.equal(reloadedState.items[0].name, "Old product name");
  assert.equal(reloadedState.items[0].sellingPrice, 45);
  assert.equal(reloadedState.items[0].availableStock, 10);
  assert.deepEqual(reloadedState.discount, { type: "percentage", value: 10 });
  assert.equal(reloadedState.checkoutAttempt.key, "checkout-attempt-123");
});

test("sanitizes persisted snapshots, handles legacy minimal items, and isolates owners", () => {
  const sanitized = sanitizePersistedCartState({
    cartOwnerId,
    items: [
      { productId, quantity: 2, name: "Stale", sellingPrice: -5, gstRate: "bad" },
      { productId: "not-an-object-id", quantity: 1 },
      { productId, quantity: 0 }
    ],
    discount: { type: "percentage", value: 15 },
    checkoutAttempt: { fingerprint: "old", key: "short" }
  });

  assert.deepEqual(sanitized.items, [
    {
      productId,
      quantity: 2,
      name: "Stale",
      sku: "",
      barcode: "",
      imageUrl: "",
      unit: "pcs",
      sellingPrice: 0,
      gstRate: 0,
      availableStock: 2,
      isActive: true,
      inventoryConsistent: true
    }
  ]);
  assert.deepEqual(sanitized.discount, { type: "percentage", value: 15 });
  assert.equal(sanitized.checkoutAttempt, null);

  const legacySanitized = sanitizePersistedCartState({
    cartOwnerId,
    items: [{ productId, quantity: 3 }]
  });
  assert.equal(legacySanitized.items[0].name, "Restoring product…");
  assert.equal(legacySanitized.items[0].sellingPrice, 0);
  assert.equal(legacySanitized.items[0].availableStock, 3);

  assert.deepEqual(
    sanitizePersistedCartState({
      cartOwnerId: null,
      items: [{ productId, quantity: 2 }]
    }).items,
    []
  );

  usePosCartStore.getState().setCartOwner("bbbbbbbbbbbbbbbbbbbbbbbb");
  assert.deepEqual(usePosCartStore.getState().items, []);
  assert.equal(usePosCartStore.getState().discount, null);
});

test("logout reset clears the cart once and is idempotent", () => {
  const store = usePosCartStore.getState();
  store.setCartOwner(cartOwnerId);
  store.addProduct({
    _id: productId,
    name: "Current product",
    sku: "CURRENT-SKU",
    sellingPrice: 25,
    gstRate: 18,
    availableStock: 5,
    isActive: true
  });
  usePosCartStore.getState().setDiscount({ type: "percentage", value: 10 });

  let notifications = 0;
  const unsubscribe = usePosCartStore.subscribe(() => {
    notifications += 1;
  });

  usePosCartStore.getState().resetForLogout();
  const clearedState = usePosCartStore.getState();
  usePosCartStore.getState().resetForLogout();

  assert.equal(clearedState.cartOwnerId, null);
  assert.deepEqual(clearedState.items, []);
  assert.equal(usePosCartStore.getState(), clearedState);
  assert.equal(notifications, 1);
  unsubscribe();
});

test("adding a scanned persisted product keeps its quantity while refresh revalidation runs", () => {
  usePosCartStore.setState({
    cartOwnerId,
    items: [{ productId, quantity: 1 }],
    discount: null,
    checkoutAttempt: null,
    cartNeedsRevalidation: true
  });

  const result = usePosCartStore.getState().addProduct({
    _id: productId,
    name: "Fresh product",
    sku: "FRESH-SKU",
    sellingPrice: 30,
    gstRate: 18,
    availableStock: 4,
    isActive: true
  });
  const state = usePosCartStore.getState();

  assert.equal(result.ok, true);
  assert.equal(state.items[0].quantity, 2);
  assert.equal(state.items[0].name, "Fresh product");
  assert.equal(state.items[0].sellingPrice, 30);
  assert.equal(state.cartNeedsRevalidation, true);
});

test("rebuilds cart snapshots from current product and sellable batch data", () => {
  const now = new Date("2026-01-01T00:00:00.000Z").getTime();
  const batches = [
    { status: "active", quantity: 3, expiryDate: "2027-01-01T00:00:00.000Z" },
    { status: "active", quantity: 4, expiryDate: "2025-01-01T00:00:00.000Z" },
    { status: "inactive", quantity: 2, expiryDate: "2027-01-01T00:00:00.000Z" }
  ];

  assert.equal(getSellableBatchStock(batches, now), 3);
  const refreshed = reconcileCartWithInventory(
    [{ productId, quantity: 2 }],
    [
      {
        product: {
          _id: productId,
          name: "Current product name",
          sku: "CURRENT-SKU",
          sellingPrice: 25,
          gstRate: 18,
          totalStock: 9,
          isActive: true
        },
        batches
      }
    ],
    now
  );

  assert.equal(refreshed.items[0].name, "Current product name");
  assert.equal(refreshed.items[0].sellingPrice, 25);
  assert.equal(refreshed.items[0].gstRate, 18);
  assert.equal(refreshed.items[0].availableStock, 3);
  assert.equal(refreshed.items[0].quantity, 2);
  assert.equal(refreshed.items[0].inventoryConsistent, true);
  assert.equal(refreshed.invalidItems.length, 0);
  assert.equal(
    hasCartSnapshotChanged(
      [{ productId, quantity: 2, sellingPrice: 20, availableStock: 8 }],
      refreshed.items
    ),
    true
  );
});

test("keeps an over-stocked saved quantity visible but requires it to be reduced", () => {
  const result = reconcileCartWithInventory(
    [{ productId, quantity: 5 }],
    [
      {
        product: {
          _id: productId,
          name: "Current product",
          sku: "CURRENT-SKU",
          sellingPrice: 25,
          gstRate: 18,
          totalStock: 2,
          isActive: true
        },
        batches: [
          { status: "active", quantity: 2, expiryDate: null }
        ]
      }
    ]
  );

  assert.equal(result.items[0].quantity, 5);
  assert.equal(result.items[0].availableStock, 2);
  assert.equal(result.invalidItems.length, 1);

  usePosCartStore.getState().setCartOwner(cartOwnerId);
  usePosCartStore.getState().setRevalidatedItems(result.items);
  assert.equal(usePosCartStore.getState().setQuantity(productId, 2).ok, true);
  assert.equal(usePosCartStore.getState().items[0].quantity, 2);
});

test("restoreHeldCart loads server-validated held items, quantities, and discount cleanly", () => {
  const store = usePosCartStore.getState();
  store.setCartOwner(cartOwnerId);
  store.setCheckoutAttempt({ fingerprint: "prev", key: "prev-key-1234" });

  store.restoreHeldCart({
    items: [
      {
        _id: productId,
        name: "Resumed Sugar",
        sku: "SUGAR-1",
        sellingPrice: 55,
        gstRate: 5,
        availableStock: 8,
        isActive: true,
        inventoryConsistent: true,
        quantity: 3
      }
    ],
    discount: { type: "percentage", value: 10 }
  });

  const state = usePosCartStore.getState();
  assert.equal(state.cartNeedsRevalidation, false);
  assert.equal(state.checkoutAttempt, null);
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].name, "Resumed Sugar");
  assert.equal(state.items[0].quantity, 3);
  assert.deepEqual(state.discount, { type: "percentage", value: 10 });
});
