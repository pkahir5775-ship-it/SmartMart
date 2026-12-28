import assert from "node:assert/strict";
import test from "node:test";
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

const wait = (milliseconds = 20) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

beforeAllSetup();

async function beforeAllSetup() {
  test.before(async () => {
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

  test.after(async () => {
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
}

test("available coupons apply, refresh, revalidate, and coexist with manual entry", async () => {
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
  let availableRequests = 0;
  let validateRequests = 0;
  let manualCode = "";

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
    if (path.endsWith("/coupons/available")) {
      availableRequests += 1;
      const payload = JSON.parse(config.data);
      const quantity = payload.items[0].quantity;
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
            couponDiscountAmount: quantity * 10
          }
        ],
        subtotal: quantity * 100,
        eligibleAmount: quantity * 100
      });
    }
    if (path.endsWith("/coupons/validate")) {
      validateRequests += 1;
      const payload = JSON.parse(config.data);
      manualCode = payload.code;
      if (validateRequests === 2) {
        const error = new Error("This coupon is no longer valid for this checkout.");
        error.response = {
          status: 400,
          data: {
            message: "Validation failed",
            errors: [
              {
                field: "code",
                message: "This coupon is no longer valid for this checkout."
              }
            ]
          }
        };
        throw error;
      }
      return response(config, {
        coupon: {
          code: payload.code,
          description: "Save ten percent",
          discountType: "percentage",
          discountValue: 10
        },
        couponDiscountAmount: payload.items[0].quantity * 10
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
        availableStock: 2,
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
    await wait();
  });

  const availableButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent.includes("Available Coupons")
  );
  assert.ok(availableButton);
  await act(async () => {
    availableButton.click();
    await wait();
  });
  assert.match(container.textContent, /SAVE10/);
  assert.match(container.textContent, /Minimum purchase/);
  assert.match(container.textContent, /Maximum discount/);

  await act(async () => {
    usePosCartStore.getState().setQuantity(productId, 2);
    await wait();
  });
  assert.equal(availableRequests, 2);
  assert.match(container.textContent, /₹20\.00/);

  const applyButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent === "Apply"
  );
  assert.ok(applyButton);
  await act(async () => {
    applyButton.click();
    await wait();
  });
  assert.equal(validateRequests, 1);
  assert.match(container.textContent, /SAVE10 applied/);
  assert.match(container.textContent, /You save ₹20\.00/);

  const addCustomerButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent.includes("Add Customer")
  );
  assert.ok(addCustomerButton, "the customer details dialog should be available");
  await act(async () => {
    addCustomerButton.click();
    await wait();
  });

  const customerInput = container.querySelector("#checkoutCustomerSearch");
  assert.ok(customerInput, "the customer search should render in the dialog");
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    ).set.call(customerInput, "Asha");
    customerInput.dispatchEvent(new window.Event("input", { bubbles: true }));
    await wait(300);
  });
  const customerOption = container.querySelector(
    'button[aria-label="Select customer Asha Sharma"]'
  );
  assert.ok(customerOption);
  await act(async () => {
    customerOption.click();
    await wait(250);
  });
  assert.equal(validateRequests, 2);
  assert.ok(
    [...container.querySelectorAll('[role="alert"]')].some((element) =>
      element.textContent.includes(
        "This coupon is no longer valid for this checkout"
      )
    ),
    "the server's coupon rejection should be shown"
  );
  assert.ok(
    container.querySelector("#checkoutCouponCode"),
    "an invalidated coupon should no longer be shown as applied"
  );
  assert.equal(container.querySelector("#checkoutCouponCode").value, "");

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
    await wait();
  });
  assert.equal(manualCode, "SAVE10");
  assert.equal(validateRequests, 3);
  assert.match(container.textContent, /SAVE10 applied/);
});
