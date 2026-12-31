import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { MemoryRouter } from "react-router-dom";

let dom;
let vite;
let React;
let act;
let createRoot;
let CheckoutPage;
let RealtimeProvider;
let useAuthStore;
let usePosCartStore;
let axiosClient;
let originalAdapter;
let root;
let container;
let originalNavigatorDescriptor;

const productId = "000000000000000000000001";
const user = {
  _id: "000000000000000000000002",
  name: "Cashier One",
  role: "Cashier"
};

const response = (config, data) => ({
  data: { statusCode: 200, data },
  status: 200,
  statusText: "OK",
  headers: {},
  config
});

const wait = (milliseconds = 20) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const makeSocket = () => ({
  on() {
    return this;
  },
  off() {
    return this;
  },
  connect() {},
  disconnect() {}
});

const cartItem = (quantity = 1) => ({
  productId,
  name: "Test Product",
  sku: "TEST-001",
  barcode: "",
  imageUrl: "",
  unit: "pcs",
  sellingPrice: 100,
  gstRate: 18,
  availableStock: 5,
  isActive: true,
  inventoryConsistent: true,
  quantity
});

const setAuthenticatedCart = ({
  couponCode = "",
  quantity = 1,
  cartNeedsRevalidation = false
} = {}) => {
  useAuthStore.setState({
    user,
    token: "test-token",
    isBootstrapping: false,
    isVerifyingSession: false
  });
  usePosCartStore.setState({
    cartOwnerId: user._id,
    items: [cartItem(quantity)],
    discount: null,
    couponCode,
    checkoutAttempt: null,
    cartNeedsRevalidation
  });
};

const renderCheckout = async (props = {}) => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      React.createElement(
        RealtimeProvider,
        { socketFactory: makeSocket },
        React.createElement(
          MemoryRouter,
          null,
          React.createElement(CheckoutPage, props)
        )
      )
    );
    await wait();
  });
};

const unmountCheckout = async () => {
  if (root) await act(async () => root.unmount());
  root = null;
  container?.remove();
  container = null;
};

const loyaltyResponse = (config) =>
  response(config, {
    settings: {
      earningSpendAmount: 100,
      earningPoints: 1,
      redemptionValuePerPoint: 1
    }
  });

const inventoryResponse = (config) =>
  response(config, {
    product: {
      _id: productId,
      name: "Test Product",
      sku: "TEST-001",
      sellingPrice: 100,
      gstRate: 18,
      totalStock: 5,
      isActive: true
    },
    batches: [{ quantity: 5, status: "active", expiryDate: null }]
  });

const validCouponResponse = (config, code, quantity) =>
  response(config, {
    coupon: {
      code,
      description: "Save ten percent",
      discountType: "percentage",
      discountValue: 10
    },
    subtotal: quantity * 100,
    eligibleAmount: quantity * 100,
    couponDiscountAmount: quantity * 10
  });

before(async () => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost/",
    pretendToBeVisual: true
  });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.localStorage = dom.window.localStorage;
  originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "navigator"
  );
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: dom.window.navigator
  });
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.Element = dom.window.Element;
  globalThis.SVGElement = dom.window.SVGElement;
  globalThis.MutationObserver = dom.window.MutationObserver;
  globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;

  vite = await createServer({
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    appType: "custom",
    logLevel: "error",
    server: { middlewareMode: true, ws: false }
  });
  ({ default: React } = await import("react"));
  ({ act } = await import("react"));
  ({ createRoot } = await import("react-dom/client"));
  ({ CheckoutPage } = await vite.ssrLoadModule(
    "/src/pages/pos/CheckoutPage.jsx"
  ));
  ({ RealtimeProvider } = await vite.ssrLoadModule(
    "/src/providers/RealtimeProvider.jsx"
  ));
  ({ useAuthStore } = await vite.ssrLoadModule("/src/store/useAuthStore.js"));
  ({ usePosCartStore } = await vite.ssrLoadModule(
    "/src/store/usePosCartStore.js"
  ));
  ({ axiosClient } = await vite.ssrLoadModule("/src/api/axiosClient.js"));
  originalAdapter = axiosClient.defaults.adapter;
});

beforeEach(async () => {
  await unmountCheckout();
});

after(async () => {
  await unmountCheckout();
  if (axiosClient) axiosClient.defaults.adapter = originalAdapter;
  usePosCartStore.persist.clearStorage();
  usePosCartStore.getState().clearCart();
  useAuthStore.setState({ token: null, user: null });
  if (vite) await vite.close();
  dom?.window.close();
  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.localStorage;
  if (originalNavigatorDescriptor) {
    Object.defineProperty(globalThis, "navigator", originalNavigatorDescriptor);
  } else {
    delete globalThis.navigator;
  }
  delete globalThis.HTMLElement;
  delete globalThis.Element;
  delete globalThis.SVGElement;
  delete globalThis.MutationObserver;
  delete globalThis.getComputedStyle;
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

test("CheckoutPage renders under the authenticated RealtimeProvider", async () => {
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    if (path.endsWith("/loyalty/settings")) return loyaltyResponse(config);
    if (path.endsWith(`/inventory/product/${productId}`)) {
      return inventoryResponse(config);
    }
    throw new Error(`Unexpected API request: ${config.method} ${path}`);
  };
  setAuthenticatedCart();

  await renderCheckout();

  assert.match(container.textContent, /Checkout/);
});

test("applied coupon survives a page refresh in persisted cart state", async () => {
  let validateRequests = 0;
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    if (path.endsWith("/loyalty/settings")) return loyaltyResponse(config);
    if (path.endsWith(`/inventory/product/${productId}`)) {
      return inventoryResponse(config);
    }
    if (path.endsWith("/coupons/validate")) {
      validateRequests += 1;
      const payload = JSON.parse(config.data);
      return validCouponResponse(config, payload.code, payload.items[0].quantity);
    }
    throw new Error(`Unexpected API request: ${config.method} ${path}`);
  };

  setAuthenticatedCart({ couponCode: "SAVE10" });
  const persistedJson = localStorage.getItem("smartmart-pos-cart");
  const persisted = JSON.parse(persistedJson);
  assert.equal(persisted.state.couponCode, "SAVE10");

  await unmountCheckout();
  usePosCartStore.setState({
    cartOwnerId: null,
    items: [],
    discount: null,
    couponCode: "",
    checkoutAttempt: null,
    cartNeedsRevalidation: false
  });

  localStorage.setItem("smartmart-pos-cart", persistedJson);
  await usePosCartStore.persist.rehydrate();
  await renderCheckout();
  await wait(50);
  assert.equal(validateRequests, 1);
  assert.match(container.textContent, /SAVE10 applied/);
  assert.match(container.textContent, /You save ₹10\.00/);
});

test("checkout modal closes without changing the POS cart", async () => {
  let closeCount = 0;
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    if (path.endsWith("/loyalty/settings")) return loyaltyResponse(config);
    if (path.endsWith(`/inventory/product/${productId}`)) {
      return inventoryResponse(config);
    }
    throw new Error(`Unexpected API request: ${config.method} ${path}`);
  };
  setAuthenticatedCart({ quantity: 3 });
  useAuthStore.setState({ user: { ...user, role: "Admin" } });

  await renderCheckout({
    isModal: true,
    onClose: () => {
      closeCount += 1;
    },
  });

  assert.ok(container.querySelector('[role="dialog"][aria-modal="true"]'));
  assert.match(container.textContent, /Checkout/);
  assert.match(container.textContent, /Manual discount/);
  const closeButton = container.querySelector('[aria-label="Close modal"]');
  assert.ok(closeButton);

  await act(async () => {
    closeButton.dispatchEvent(
      new window.MouseEvent("click", { bubbles: true }),
    );
    await wait();
  });

  assert.equal(closeCount, 1);
  assert.equal(usePosCartStore.getState().items[0].quantity, 3);
});

test("successful modal checkout shows the existing sale receipt workflow", async () => {
  let checkoutRequests = 0;
  const sale = {
    _id: "sale-0001",
    saleNumber: "SM-0001",
    saleDate: "2025-01-15T10:00:00.000Z",
    customerName: "Walk-in Customer",
    subtotal: 100,
    totalDiscount: 0,
    taxableAmount: 100,
    taxTotal: 18,
    totalAmount: 118,
    items: [
      {
        productId,
        productName: "Test Product",
        sku: "TEST-001",
        quantity: 1,
        unit: "pcs",
        unitSellingPrice: 100,
        lineSubtotal: 100,
        lineDiscount: 0,
        taxableAmount: 100,
        taxRate: 18,
        lineTotal: 118,
        taxBreakdown: {
          totalTax: 18,
          cgstAmount: 9,
          sgstAmount: 9,
        },
      },
    ],
  };
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    if (path.endsWith("/loyalty/settings")) return loyaltyResponse(config);
    if (path.endsWith(`/inventory/product/${productId}`)) {
      return inventoryResponse(config);
    }
    if (path.endsWith("/sales/checkout")) {
      checkoutRequests += 1;
      return response(config, { sale });
    }
    throw new Error(`Unexpected API request: ${config.method} ${path}`);
  };
  setAuthenticatedCart();
  await renderCheckout({ isModal: true, onClose: () => {} });

  const completeButton = Array.from(container.querySelectorAll("button")).find(
    (button) => button.textContent.includes("Complete Sale"),
  );
  assert.ok(completeButton);

  await act(async () => {
    completeButton.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    completeButton.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    await wait(100);
  });

  assert.equal(checkoutRequests, 1);
  assert.match(container.textContent, /Sale SM-0001 confirmed/);
  assert.match(container.textContent, /Print A4 receipt/);
  assert.match(container.textContent, /Print thermal receipt/);
  assert.equal(usePosCartStore.getState().items.length, 0);
});

test("restored coupon is revalidated after cart hydration", async () => {
  let validateRequests = 0;
  let validatePayload = null;
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    if (path.endsWith("/loyalty/settings")) return loyaltyResponse(config);
    if (path.endsWith(`/inventory/product/${productId}`)) {
      return inventoryResponse(config);
    }
    if (path.endsWith("/coupons/validate")) {
      validateRequests += 1;
      validatePayload = JSON.parse(config.data);
      return validCouponResponse(
        config,
        validatePayload.code,
        validatePayload.items[0].quantity
      );
    }
    throw new Error(`Unexpected API request: ${config.method} ${path}`);
  };

  setAuthenticatedCart({
    couponCode: "SAVE10",
    quantity: 2,
    cartNeedsRevalidation: true
  });
  await renderCheckout();
  await wait(50);

  assert.equal(validateRequests, 1);
  assert.equal(validatePayload.items[0].quantity, 2);
  assert.equal(usePosCartStore.getState().couponCode, "SAVE10");
  assert.match(container.textContent, /You save ₹20\.00/);
});

test("expired or invalid restored coupon is removed safely", async () => {
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    if (path.endsWith("/loyalty/settings")) return loyaltyResponse(config);
    if (path.endsWith("/coupons/validate")) {
      const error = new Error("This coupon has expired.");
      error.response = {
        status: 400,
        data: {
          message: "Validation failed",
          errors: [{ field: "code", message: "This coupon has expired." }]
        }
      };
      throw error;
    }
    throw new Error(`Unexpected API request: ${config.method} ${path}`);
  };

  setAuthenticatedCart({ couponCode: "EXPIRED" });
  await renderCheckout();
  await wait(50);

  assert.equal(usePosCartStore.getState().couponCode, "");
  assert.match(container.textContent, /This coupon has expired/);
  assert.doesNotMatch(container.textContent, /EXPIRED applied/);
});

test("restored coupon validates asynchronously without blocking cart hydration", async () => {
  let resolveInventory;
  let resolveCouponValidation;
  let validateRequests = 0;
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    if (path.endsWith("/loyalty/settings")) return loyaltyResponse(config);
    if (path.endsWith(`/inventory/product/${productId}`)) {
      return new Promise((resolve) => {
        resolveInventory = () => resolve(inventoryResponse(config));
      });
    }
    if (path.endsWith("/coupons/validate")) {
      validateRequests += 1;
      const payload = JSON.parse(config.data);
      return new Promise((resolve) => {
        resolveCouponValidation = () =>
          resolve(
            validCouponResponse(
              config,
              payload.code,
              payload.items[0].quantity
            )
          );
      });
    }
    throw new Error(`Unexpected API request: ${config.method} ${path}`);
  };

  setAuthenticatedCart({
    couponCode: "SAVE10",
    cartNeedsRevalidation: true
  });
  await renderCheckout();
  await wait(20);

  assert.equal(validateRequests, 1);
  assert.equal(usePosCartStore.getState().couponCode, "SAVE10");
  assert.equal(
    container.querySelector("#checkoutCouponCode").value,
    "SAVE10"
  );
  assert.match(container.textContent, /Revalidating/);

  await act(async () => {
    resolveCouponValidation();
    await wait(50);
  });
  assert.match(container.textContent, /SAVE10 applied/);

  await act(async () => {
    resolveInventory();
    await wait(50);
  });
  assert.equal(validateRequests, 1);
  assert.match(container.textContent, /SAVE10 applied/);
});

test("manual and available coupon application persist and revalidate consistently", async () => {
  let validateRequests = 0;
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    if (path.endsWith("/loyalty/settings")) return loyaltyResponse(config);
    if (path.endsWith("/coupons/available")) {
      return response(config, {
        coupons: [
          {
            code: "SAVE10",
            description: "Save ten percent",
            discountType: "percentage",
            discountValue: 10,
            minPurchaseAmount: 50,
            maxDiscount: 25,
            expiryDate: "2027-12-31T23:59:59.999Z",
            couponDiscountAmount: 10
          }
        ]
      });
    }
    if (path.endsWith("/coupons/validate")) {
      validateRequests += 1;
      const payload = JSON.parse(config.data);
      return validCouponResponse(config, payload.code, payload.items[0].quantity);
    }
    throw new Error(`Unexpected API request: ${config.method} ${path}`);
  };

  setAuthenticatedCart();
  await renderCheckout();

  const availableButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent.includes("Available Coupons")
  );
  await act(async () => {
    availableButton.click();
    await wait(50);
  });
  const applyButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent === "Apply"
  );
  await act(async () => {
    applyButton.click();
    await wait(50);
  });
  assert.equal(usePosCartStore.getState().couponCode, "SAVE10");

  const removeButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent.includes("Remove coupon")
  );
  await act(async () => {
    removeButton.click();
    await wait();
  });
  assert.equal(usePosCartStore.getState().couponCode, "");

  const couponInput = container.querySelector("#checkoutCouponCode");
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    ).set.call(couponInput, "save10");
    couponInput.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  const manualApplyButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent.includes("Apply Coupon")
  );
  await act(async () => {
    manualApplyButton.click();
    await wait(50);
  });
  assert.equal(usePosCartStore.getState().couponCode, "SAVE10");

  await act(async () => {
    usePosCartStore.getState().setQuantity(productId, 2);
    await wait(50);
  });
  assert.equal(validateRequests, 3);
  assert.match(container.textContent, /You save ₹20\.00/);
});
