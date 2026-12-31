import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { MemoryRouter } from "react-router-dom";
import { withRealtimeTestProvider } from "./helpers/realtimeTestProvider.js";

let dom;
let vite;
let React;
let act;
let createRoot;
let CheckoutPage;
let RealtimeContext;
let useAuthStore;
let usePosCartStore;
let axiosClient;
let originalAdapter;
let root;
let container;
let originalNavigatorDescriptor;

const response = (config, data) => ({
  data: { statusCode: 200, data },
  status: 200,
  statusText: "OK",
  headers: {},
  config
});

before(async () => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost/",
    pretendToBeVisual: true
  });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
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
  const reactModule = await import("react");
  React = reactModule.default;
  act = reactModule.act;
  ({ createRoot } = await import("react-dom/client"));
  ({ useAuthStore } = await vite.ssrLoadModule("/src/store/useAuthStore.js"));
  ({ usePosCartStore } = await vite.ssrLoadModule("/src/store/usePosCartStore.js"));
  ({ CheckoutPage } = await vite.ssrLoadModule("/src/pages/pos/CheckoutPage.jsx"));
  ({ RealtimeContext } = await vite.ssrLoadModule(
    "/src/providers/RealtimeContext.js"
  ));
  ({ axiosClient } = await vite.ssrLoadModule("/src/api/axiosClient.js"));
  originalAdapter = axiosClient.defaults.adapter;
});

after(async () => {
  if (root) await act(async () => root.unmount());
  if (axiosClient) axiosClient.defaults.adapter = originalAdapter;
  if (vite) await vite.close();
  dom?.window.close();
  delete globalThis.window;
  delete globalThis.document;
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
  usePosCartStore.getState().clearCart();
  useAuthStore.setState({ token: null, user: null });
});

test("POS loyalty input sends manually entered points with the selected customer at checkout", async () => {
  const productId = "000000000000000000000001";
  const customer = {
    _id: "000000000000000000000002",
    name: "Asha Sharma",
    mobile: "9876543210",
    loyaltyPointsBalance: 10
  };
  const user = {
    _id: "000000000000000000000003",
    name: "Cashier One",
    role: "Cashier"
  };
  let submittedPayload = null;
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    if (path.endsWith("/loyalty/settings")) {
      return response(config, {
        settings: {
          earningSpendAmount: 100,
          earningPoints: 1,
          redemptionValuePerPoint: 1
        }
      });
    }
    if (path.endsWith("/customers/search")) {
      return response(config, { customers: [customer] });
    }
    if (path.endsWith(`/inventory/product/${productId}`)) {
      return response(config, {
        product: {
          _id: productId,
          name: "Test Product",
          sku: "TEST-001",
          sellingPrice: 100,
          gstRate: 18,
          totalStock: 1,
          isActive: true
        },
        batches: [{ quantity: 1, status: "active", expiryDate: null }]
      });
    }
    if (path.endsWith("/sales/checkout")) {
      submittedPayload = JSON.parse(config.data);
      return response(config, {
        sale: {
          saleNumber: "SALE-LOYALTY-001",
          totalAmount: 113,
          saleDate: new Date().toISOString(),
          items: [],
          subtotal: 100,
          taxTotal: 18,
          taxableAmount: 100,
          totalDiscount: 0,
          discount: null,
          coupon: null,
          couponDiscountAmount: 0,
          loyaltyRedeemedAmount: 5,
          loyaltyRedeemedPoints: 5,
          loyaltyEarnedPoints: 1,
          taxBreakdown: [],
          payments: [{ mode: "cash", amount: 113 }],
          customerName: "Asha Sharma",
          customerMobile: "9876543210",
          soldBy: { name: "Cashier One" }
        }
      });
    }
    throw new Error(`Unexpected API request: ${config.method} ${path}`);
  };

  useAuthStore.setState({
    user,
    token: "test-token",
    isBootstrapping: false,
    isVerifyingSession: false
  });
  usePosCartStore.setState({
    cartOwnerId: user._id,
    items: [
      {
        productId,
        name: "Test Product",
        sku: "TEST-001",
        barcode: "",
        imageUrl: "",
        unit: "pcs",
        sellingPrice: 100,
        gstRate: 18,
        availableStock: 1,
        isActive: true,
        inventoryConsistent: true,
        quantity: 1
      }
    ],
    discount: null,
    checkoutAttempt: null,
    cartNeedsRevalidation: false
  });

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      withRealtimeTestProvider(
        React,
        RealtimeContext,
        React.createElement(
          MemoryRouter,
          null,
          React.createElement(CheckoutPage)
        )
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  const addCustomerButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent.includes("Add Customer")
  );
  assert.ok(addCustomerButton, "the customer details dialog should be available");
  await act(async () => {
    addCustomerButton.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  const customerInput = container.querySelector("#checkoutCustomerSearch");
  assert.ok(customerInput, "the customer search should render in the dialog");
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    ).set.call(customerInput, "Asha");
    customerInput.dispatchEvent(new window.Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
  const customerOption = container.querySelector(
    'button[aria-label="Select customer Asha Sharma"]'
  );
  assert.ok(customerOption);
  await act(async () => customerOption.click());

  const pointsInput = container.querySelector("#checkoutRedeemPoints");
  assert.ok(pointsInput);
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    ).set.call(pointsInput, "5");
    pointsInput.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  assert.equal(pointsInput.value, "5");

  const completeButton = [...container.querySelectorAll("button")].find((button) =>
    button.textContent.includes("Complete Sale")
  );
  assert.ok(completeButton);
  await act(async () => {
    completeButton.click();
    await new Promise((resolve) => setTimeout(resolve, 100));
  });

  assert.equal(submittedPayload.customerId, customer._id);
  assert.equal(submittedPayload.redeemPoints, 5);
  assert.match(container.textContent, /Sale SALE-LOYALTY-001 confirmed/);
});
