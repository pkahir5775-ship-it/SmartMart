import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

let dom;
let vite;
let React;
let act;
let createRoot;
let MemoryRouter;
let Route;
let Routes;
let useLocation;
let RealtimeProvider;
let AdminDashboardPage;
let InventoryPage;
let axiosClient;
let originalAdapter;
let root;
let container;
let originalNavigatorDescriptor;

const nearExpiryBatch = {
  _id: "000000000000000000000001",
  batchNo: "BATCH-EXPIRING",
  quantity: 4,
  expiryDate: "2026-12-20T00:00:00.000Z",
  remainingDays: 6,
  isExpired: false,
  productId: {
    name: "Fresh Juice",
    sku: "JUICE-1",
    barcode: "1234567890123",
    unit: "bottle"
  }
};

const response = (config, data) => ({
  data: { statusCode: 200, success: true, data },
  status: 200,
  statusText: "OK",
  headers: {},
  config
});

const renderAt = async (initialEntry) => {
  const LocationProbe = () => {
    const location = useLocation();
    return React.createElement(
      "output",
      { "data-testid": "location" },
      `${location.pathname}${location.search}`
    );
  };
  const RouterHarness = () =>
    React.createElement(
      RealtimeProvider,
      null,
      React.createElement(
        MemoryRouter,
        { initialEntries: [initialEntry] },
        React.createElement(
          React.Fragment,
          null,
          React.createElement(LocationProbe),
          React.createElement(
            Routes,
            null,
            React.createElement(Route, {
              path: "/dashboard",
              element: React.createElement(AdminDashboardPage)
            }),
            React.createElement(Route, {
              path: "/inventory",
              element: React.createElement(InventoryPage)
            })
          )
        )
      )
    );

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(React.createElement(RouterHarness));
    await new Promise((resolve) => setTimeout(resolve, 80));
  });
};

const installInventoryApiMock = (requests, { failExpiring = false } = {}) => {
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    requests.push({ path, params: config.params || {} });

    if (path.endsWith("/inventory/overview")) {
      return response(config, {
        overview: {
          totalProducts: 1,
          totalStockUnits: 4,
          lowStockCount: 0,
          outOfStockCount: 0,
          expiringSoonCount: 1
        }
      });
    }
    if (path.endsWith("/inventory/low-stock")) {
      return response(config, { products: [] });
    }
    if (path.endsWith("/inventory/expiring")) {
      if (failExpiring) throw new Error("Expiry service unavailable");
      return response(config, { batches: [nearExpiryBatch] });
    }
    if (path === "/inventory") {
      return response(config, {
        items: [
          {
            _id: "000000000000000000000002",
            name: "Regular Stock Product",
            sku: "STOCK-1",
            totalStock: 8,
            minStockLevel: 2,
            activeBatches: 1,
            unit: "unit"
          }
        ],
        pagination: { page: 1, totalPages: 1, total: 1 }
      });
    }
    if (path.endsWith("/categories")) {
      return response(config, { categories: [] });
    }
    if (path.endsWith("/sales/analytics")) {
      return response(config, {
        summary: {
          grossSales: 0,
          salesReturns: 0,
          netSales: 0,
          pendingRefundTotal: 0,
          totalSales: 0,
          averageSaleValue: 0,
          totalTax: 0
        }
      });
    }
    if (path.endsWith("/sales/analytics/trends")) {
      return response(config, { trends: [] });
    }
    throw new Error(`Unexpected API request: ${config.method} ${path}`);
  };
};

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
  ({ MemoryRouter, Route, Routes, useLocation } = await import("react-router-dom"));
  ({ RealtimeProvider } = await vite.ssrLoadModule(
    "/src/providers/RealtimeProvider.jsx"
  ));
  ({ AdminDashboardPage } = await vite.ssrLoadModule(
    "/src/pages/admin/AdminDashboardPage.jsx"
  ));
  ({ InventoryPage } = await vite.ssrLoadModule(
    "/src/pages/inventory/InventoryPage.jsx"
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

test("dashboard near-expiry card navigates to the filtered inventory list", async () => {
  const requests = [];
  installInventoryApiMock(requests);
  await renderAt("/dashboard");

  const cardLink = [...container.querySelectorAll("a")].find((link) =>
    link.textContent.includes("Near Expiry Products")
  );
  assert.ok(cardLink, "the full dashboard card should be a navigation link");
  assert.equal(cardLink.getAttribute("href"), "/inventory?filter=near-expiry");

  await act(async () => {
    cardLink.querySelector("p").click();
    await new Promise((resolve) => setTimeout(resolve, 80));
  });

  assert.equal(
    container.querySelector('[data-testid="location"]').textContent,
    "/inventory?filter=near-expiry"
  );
  assert.ok(
    requests.some(
      ({ path, params }) =>
        path.endsWith("/inventory/expiring") &&
        params.nearExpiry === "true"
    )
  );
  assert.match(container.textContent, /BATCH-EXPIRING/);
  assert.match(container.textContent, /Fresh Juice/);
});

test("near-expiry filter survives direct load and clearing returns to normal inventory", async () => {
  const requests = [];
  installInventoryApiMock(requests);
  await renderAt("/inventory?filter=near-expiry");

  assert.ok(
    requests.some(
      ({ path, params }) =>
        path.endsWith("/inventory/expiring") &&
        params.nearExpiry === "true"
    )
  );
  assert.match(container.textContent, /BATCH-EXPIRING/);

  const clearButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent.includes("Clear filter")
  );
  assert.ok(clearButton);
  await act(async () => {
    clearButton.click();
    await new Promise((resolve) => setTimeout(resolve, 80));
  });

  assert.equal(
    container.querySelector('[data-testid="location"]').textContent,
    "/inventory"
  );
  assert.match(container.textContent, /Regular Stock Product/);
  assert.doesNotMatch(container.textContent, /Near Expiry filter applied/);
});
