import test from "node:test";
import assert from "node:assert/strict";

const storage = new Map();
globalThis.window = {
  localStorage: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key)
  }
};
const { calculatePosTotals, usePosCartStore } = await import(
  "../src/store/usePosCartStore.js"
);

const items = [
  {
    productId: "product-a",
    name: "Rice",
    sku: "RICE-1",
    quantity: 2,
    sellingPrice: 100,
    gstRate: 18,
    unit: "kg"
  },
  {
    productId: "product-b",
    name: "Tea",
    sku: "TEA-1",
    quantity: 2,
    sellingPrice: 50,
    gstRate: 5,
    unit: "pack"
  }
];

test("billing preview calculates per-item amounts and tax-exclusive GST", () => {
  const totals = calculatePosTotals(items);

  assert.equal(totals.totalQuantity, 4);
  assert.equal(totals.subtotal, 300);
  assert.equal(totals.totalDiscount, 0);
  assert.equal(totals.taxableAmount, 300);
  assert.equal(totals.taxTotal, 41);
  assert.equal(totals.total, 341);
  assert.deepEqual(
    totals.items.map(({ lineSubtotal, taxableAmount, lineTotal }) => ({
      lineSubtotal,
      taxableAmount,
      lineTotal
    })),
    [
      { lineSubtotal: 200, taxableAmount: 200, lineTotal: 236 },
      { lineSubtotal: 100, taxableAmount: 100, lineTotal: 105 }
    ]
  );
  assert.equal(totals.taxBreakdown[0].taxRate, 5);
  assert.equal(totals.taxBreakdown[1].taxRate, 18);
  assert.equal(totals.taxBreakdown[1].taxType, "unconfigured");
  assert.equal(totals.taxBreakdown[1].cgstAmount, null);
});

test("billing preview allocates percentage and fixed discounts before tax", () => {
  const percentage = calculatePosTotals(items, {
    type: "percentage",
    value: 10
  });
  assert.equal(percentage.totalDiscount, 30);
  assert.equal(percentage.taxableAmount, 270);
  assert.equal(percentage.taxTotal, 36.9);
  assert.equal(percentage.total, 306.9);
  assert.equal(
    percentage.items.reduce((total, item) => total + item.lineDiscount, 0),
    percentage.totalDiscount
  );

  const fixed = calculatePosTotals(items, { type: "fixed", value: 30 });
  assert.equal(fixed.totalDiscount, 30);
  assert.equal(fixed.taxableAmount, 270);
  assert.equal(fixed.taxTotal, 36.9);
  assert.equal(fixed.total, 306.9);
});

test("billing preview flags unauthorized amounts rather than silently capping discounts", () => {
  const totals = calculatePosTotals(items, { type: "fixed", value: 301 });
  assert.match(totals.discountError, /cannot exceed the cart subtotal/);
  assert.equal(totals.totalDiscount, 0);
  assert.equal(totals.total, 341);
});

test("coupon stacks after the manual discount and is removed without changing it", () => {
  const withCoupon = calculatePosTotals(
    items,
    { type: "fixed", value: 30 },
    undefined,
    { discountAmount: 27 }
  );
  assert.equal(withCoupon.manualDiscountAmount, 30);
  assert.equal(withCoupon.couponDiscountAmount, 27);
  assert.equal(withCoupon.totalDiscount, 57);
  assert.equal(withCoupon.taxableAmount, 243);
  assert.equal(withCoupon.taxTotal, 33.21);
  assert.equal(withCoupon.total, 276.21);
  assert.equal(
    withCoupon.items.reduce((sum, item) => sum + item.lineDiscount, 0),
    57
  );

  const removed = calculatePosTotals(items, { type: "fixed", value: 30 });
  assert.equal(removed.manualDiscountAmount, 30);
  assert.equal(removed.couponDiscountAmount, 0);
  assert.equal(removed.totalDiscount, 30);
  assert.equal(removed.total, 306.9);
});

test("configured local and interstate tax modes produce the correct tax components", () => {
  const local = calculatePosTotals([items[0]], null, "intrastate");
  assert.equal(local.taxBreakdown[0].cgstAmount, 18);
  assert.equal(local.taxBreakdown[0].sgstAmount, 18);
  assert.equal(local.taxBreakdown[0].igstAmount, null);
  assert.equal(local.taxBreakdown[0].totalTax, 36);

  const interstate = calculatePosTotals([items[0]], null, "interstate");
  assert.equal(interstate.taxBreakdown[0].cgstAmount, null);
  assert.equal(interstate.taxBreakdown[0].sgstAmount, null);
  assert.equal(interstate.taxBreakdown[0].igstAmount, 36);
  assert.equal(interstate.taxBreakdown[0].totalTax, 36);
});

test("cart clear and removing its last item clear the stored discount", () => {
  const store = usePosCartStore.getState();
  store.clearCart();
  store.setDiscount({ type: "percentage", value: 10 });
  const product = {
    _id: "product-a",
    name: "Rice",
    sku: "RICE-1",
    sellingPrice: 100,
    gstRate: 18,
    totalStock: 5,
    unit: "kg"
  };
  assert.equal(store.addProduct(product).ok, true);
  assert.equal(usePosCartStore.getState().items[0].quantity, 1);
  assert.equal(usePosCartStore.getState().setQuantity("product-a", 3).ok, true);
  assert.equal(usePosCartStore.getState().items[0].quantity, 3);
  usePosCartStore.getState().removeProduct("product-a");
  assert.equal(usePosCartStore.getState().items.length, 0);
  assert.equal(usePosCartStore.getState().discount, null);
});

test("POS cart rejects products with no unexpired sellable stock", () => {
  const result = usePosCartStore.getState().addProduct({
    _id: "expired-product",
    name: "Expired Product",
    sellingPrice: 10,
    gstRate: 0,
    totalStock: 5,
    availableStock: 0
  });

  assert.deepEqual(result, {
    ok: false,
    message: "Expired Product is out of stock."
  });
  assert.equal(usePosCartStore.getState().items.length, 0);
});
