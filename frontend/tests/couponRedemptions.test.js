import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { withRealtimeTestProvider } from "./helpers/realtimeTestProvider.js";

let dom;
let vite;
let React;
let act;
let createRoot;
let CouponRedemptionsPage;
let RealtimeContext;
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
  ({ default: React } = await import("react"));
  ({ act } = await import("react"));
  ({ createRoot } = await import("react-dom/client"));
  ({ CouponRedemptionsPage } = await vite.ssrLoadModule(
    "/src/pages/admin/CouponRedemptionsPage.jsx"
  ));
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
});

test("coupon redemption page loads analytics, filters history, paginates, and opens details", async () => {
  const redemptionId = "000000000000000000000001";
  const requests = [];
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    requests.push({ path, params: config.params });
    if (path.endsWith("/coupons/redemptions/analytics")) {
      return response(config, {
        summary: {
          totalCouponsCreated: 3,
          totalRedemptions: 2,
          totalDiscount: 30
        },
        mostRedeemedCoupons: [
          {
            couponId: "000000000000000000000002",
            couponCode: "SAVE10",
            redemptionCount: 2,
            totalDiscount: 30
          }
        ],
        zeroRedemptionCoupons: [
          {
            couponId: "000000000000000000000003",
            couponCode: "ZERO"
          }
        ],
        couponStats: [
          {
            couponId: "000000000000000000000002",
            couponCode: "SAVE10",
            redemptionCount: 2,
            totalDiscount: 30
          },
          {
            couponId: "000000000000000000000003",
            couponCode: "ZERO",
            redemptionCount: 0,
            totalDiscount: 0
          }
        ]
      });
    }
    if (path.endsWith(`/coupons/redemptions/${redemptionId}`)) {
      return response(config, {
        redemption: {
          _id: redemptionId,
          couponCode: "SAVE10",
          saleNumber: "SALE-20261211-0001",
          customerName: "Asha Sharma",
          cashierName: "Cashier One",
          subtotal: 200,
          discountAmount: 20,
          redeemedAt: "2026-12-11T10:00:00.000Z"
        }
      });
    }
    if (path.endsWith("/coupons/redemptions")) {
      return response(config, {
        redemptions: [
          {
            _id: redemptionId,
            couponCode: "SAVE10",
            saleNumber: "SALE-20261211-0001",
            customerName: "Asha Sharma",
            cashierName: "Cashier One",
            discountAmount: 20,
            redeemedAt: "2026-12-11T10:00:00.000Z"
          }
        ],
        pagination: {
          page: config.params.page,
          limit: 20,
          total: 21,
          totalPages: 2
        }
      });
    }
    throw new Error(`Unexpected API request: ${config.method} ${path}`);
  };

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      withRealtimeTestProvider(
        React,
        RealtimeContext,
        React.createElement(CouponRedemptionsPage)
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 30));
  });

  assert.match(container.textContent, /Successful Redemptions/);
  assert.match(container.textContent, /SAVE10/);
  assert.match(container.textContent, /ZERO/);
  assert.match(container.textContent, /Coupon-wise performance/);

  const couponInput = container.querySelector('input[aria-label="Coupon code"]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    ).set.call(couponInput, "SAVE10");
    couponInput.dispatchEvent(new window.Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  const filteredRequest = requests.find(
    ({ path, params }) =>
      path.endsWith("/coupons/redemptions") &&
      params.couponCode === "SAVE10"
  );
  assert.ok(filteredRequest);

  const nextButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent.includes("Next")
  );
  assert.ok(nextButton);
  await act(async () => {
    nextButton.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.ok(
    requests.some(
      ({ path, params }) =>
        path.endsWith("/coupons/redemptions") && params.page === 2
    )
  );

  const viewButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent.includes("View")
  );
  assert.ok(viewButton);
  await act(async () => {
    viewButton.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.match(container.textContent, /Redemption details/);
  assert.match(container.textContent, /Sale subtotal/);
  assert.match(container.textContent, /₹200\.00/);
});
