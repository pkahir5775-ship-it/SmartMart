import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { withRealtimeTestProvider } from "./helpers/realtimeTestProvider.js";

const saleId = "000000000000000000000001";
const sale = {
  _id: saleId,
  saleNumber: "SM-SALE-2026-0001",
  saleDate: "2026-12-14T08:30:00.000Z",
  status: "completed",
  soldBy: { name: "Riya Cashier", role: "Cashier" },
  customerName: "Asha Customer",
  customerMobile: "9876543210",
  items: [
    {
      productName: "Saved Tea",
      sku: "TEA-01",
      barcode: "1234567890123",
      unit: "box",
      quantity: 1,
      unitSellingPrice: 125,
      lineDiscount: 5,
      taxableAmount: 120,
      taxRate: 5,
      taxBreakdown: {
        cgstAmount: 3,
        sgstAmount: 3,
        igstAmount: null,
        totalTax: 6
      },
      lineTotal: 126
    }
  ],
  subtotal: 125,
  discount: { type: "fixed", value: 5, amount: 5 },
  coupon: null,
  totalDiscount: 5,
  taxableAmount: 120,
  taxBreakdown: [],
  taxTotal: 6,
  totalAmount: 126,
  loyaltyEarnedPoints: 1,
  loyaltyRedeemedPoints: 0,
  loyaltyRedeemedAmount: 0
};

let dom;
let vite;
let React;
let act;
let createRoot;
let MemoryRouter;
let Route;
let Routes;
let SaleDetailsPage;
let RealtimeContext;
let axiosClient;
let originalAdapter;
let root;
let container;
let originalNavigatorDescriptor;
let originalCreateObjectURL;
let originalRevokeObjectURL;
let originalAnchorClick;

const response = (config, data) => ({
  data: { statusCode: 200, success: true, data },
  status: 200,
  statusText: "OK",
  headers: {},
  config
});

const renderSaleDetails = async () => {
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
          { initialEntries: [`/sales/${saleId}`] },
          React.createElement(
            Routes,
            null,
            React.createElement(Route, {
              path: "/sales/:saleId",
              element: React.createElement(SaleDetailsPage)
            })
          )
        )
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
};

const installSaleApiMock = (requests, { failInvoice = false } = {}) => {
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    requests.push({ path, responseType: config.responseType });
    if (path.endsWith("/invoice")) {
      if (failInvoice) throw new Error("Invoice service unavailable");
      return new Promise((resolve) => {
        resolveInvoiceRequest = () =>
          resolve({
            data: new Blob(["%PDF-test"], { type: "application/pdf" }),
            status: 200,
            statusText: "OK",
            headers: {},
            config
          });
      });
    }
    if (path === `/sales/${saleId}`) return response(config, { sale });
    throw new Error(`Unexpected API request: ${config.method} ${path}`);
  };
};

let resolveInvoiceRequest;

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
  ({ MemoryRouter, Route, Routes } = await import("react-router-dom"));
  ({ SaleDetailsPage } = await vite.ssrLoadModule(
    "/src/pages/sales/SaleDetailsPage.jsx"
  ));
  ({ RealtimeContext } = await vite.ssrLoadModule(
    "/src/providers/RealtimeContext.js"
  ));
  ({ axiosClient } = await vite.ssrLoadModule("/src/api/axiosClient.js"));
  originalAdapter = axiosClient.defaults.adapter;
  originalCreateObjectURL = globalThis.URL.createObjectURL;
  originalRevokeObjectURL = globalThis.URL.revokeObjectURL;
  originalAnchorClick = dom.window.HTMLAnchorElement.prototype.click;
});

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
  container?.remove();
  if (axiosClient) axiosClient.defaults.adapter = originalAdapter;
  globalThis.URL.createObjectURL = originalCreateObjectURL;
  globalThis.URL.revokeObjectURL = originalRevokeObjectURL;
  if (dom) dom.window.HTMLAnchorElement.prototype.click = originalAnchorClick;
  resolveInvoiceRequest = undefined;
});

after(async () => {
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

test("sale details downloads the saved completed-sale invoice with a unique reference filename", async () => {
  const requests = [];
  let downloadedFilename = "";
  let revokedUrl = "";
  installSaleApiMock(requests);
  globalThis.URL.createObjectURL = (blob) => {
    assert.equal(blob.type, "application/pdf");
    return "blob:invoice-test";
  };
  globalThis.URL.revokeObjectURL = (url) => {
    revokedUrl = url;
  };
  dom.window.HTMLAnchorElement.prototype.click = function click() {
    downloadedFilename = this.download;
  };

  await renderSaleDetails();
  const button = container.querySelector(
    'button[aria-label="Download invoice PDF"]'
  );
  assert.ok(button);

  await act(async () => button.click());
  assert.equal(button.disabled, true);
  assert.match(button.textContent, /Downloading/);

  await act(async () => {
    resolveInvoiceRequest();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  assert.ok(
    requests.some(
      ({ path, responseType }) =>
        path === `/sales/${saleId}/invoice` && responseType === "blob"
    )
  );
  assert.equal(downloadedFilename, "Invoice-SM-SALE-2026-0001.pdf");
  assert.equal(revokedUrl, "blob:invoice-test");
  assert.equal(button.disabled, false);
  assert.equal(container.querySelector('[role="alert"]'), null);
});

test("sale details surfaces invoice download failures", async () => {
  const requests = [];
  installSaleApiMock(requests, { failInvoice: true });
  await renderSaleDetails();

  const button = container.querySelector(
    'button[aria-label="Download invoice PDF"]'
  );
  assert.ok(button);
  await act(async () => {
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  assert.match(container.querySelector('[role="alert"]').textContent, /Invoice service unavailable/);
});
