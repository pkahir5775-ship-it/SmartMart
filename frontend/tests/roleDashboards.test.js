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
let StoreManagerDashboardPage;
let CashierDashboardPage;
let RealtimeProvider;
let axiosClient;
let useAuthStore;
let originalAdapter;
let root;
let container;
let originalNavigatorDescriptor;

const response = (config, data) => ({
  data: { statusCode: 200, success: true, data },
  status: 200,
  statusText: "OK",
  headers: {},
  config
});

const mountPage = async (Component) => {
  if (root) {
    await act(async () => root.unmount());
    container?.remove();
  }
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(
          RealtimeProvider,
          null,
          React.createElement(Component)
        )
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 180));
  });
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
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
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
  ({ MemoryRouter } = await import("react-router-dom"));
  ({ StoreManagerDashboardPage } = await vite.ssrLoadModule(
    "/src/pages/dashboard/StoreManagerDashboardPage.jsx"
  ));
  ({ CashierDashboardPage } = await vite.ssrLoadModule(
    "/src/pages/dashboard/CashierDashboardPage.jsx"
  ));
  ({ RealtimeProvider } = await vite.ssrLoadModule(
    "/src/providers/RealtimeProvider.jsx"
  ));
  ({ axiosClient } = await vite.ssrLoadModule("/src/api/axiosClient.js"));
  ({ useAuthStore } = await vite.ssrLoadModule("/src/store/useAuthStore.js"));
  originalAdapter = axiosClient.defaults.adapter;
});

after(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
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
  delete globalThis.ResizeObserver;
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

test("Store Manager dashboard renders live authorized data without Admin-only routes", async () => {
  const requests = [];
  useAuthStore.setState({
    user: { id: "m1", name: "Maya Manager", role: "StoreManager" }
  });
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    requests.push(path);
    if (path.endsWith("/inventory/overview")) {
      return response(config, {
        overview: {
          totalProducts: 42,
          totalStockUnits: 310,
          lowStockCount: 3,
          outOfStockCount: 1,
          expiringSoonCount: 2
        }
      });
    }
    if (path.endsWith("/inventory/low-stock")) {
      return response(config, { products: [] });
    }
    if (path.endsWith("/sales/analytics")) {
      return response(config, {
        summary: {
          grossSales: 25000,
          netSales: 24200,
          salesReturns: 800,
          totalSales: 19,
          averageSaleValue: 1315.79,
          totalTax: 1200
        }
      });
    }
    if (path.endsWith("/sales/analytics/trends")) {
      return response(config, { trends: [] });
    }
    if (path.endsWith("/purchase-orders")) {
      return response(config, {
        purchaseOrders: [
          {
            _id: "po1",
            poNumber: "PO-2026-001",
            supplierId: { name: "Fresh Foods" },
            orderDate: "2026-12-10T00:00:00.000Z",
            totalAmount: 5400,
            status: "approved"
          }
        ],
        pagination: { total: 1 }
      });
    }
    throw new Error(`Unexpected StoreManager API request: ${path}`);
  };

  await mountPage(StoreManagerDashboardPage);

  assert.match(container.textContent, /Store Manager Dashboard/);
  assert.match(container.textContent, /Maya Manager/);
  assert.match(container.textContent, /PO-2026-001/);
  assert.match(container.textContent, /Fresh Foods/);
  assert.ok(!requests.some((path) => path.includes("cashiers") || path.includes("audit")));

  const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
  for (const forbidden of ["/employees", "/audit-logs", "/coupons", "/loyalty", "/customers", "/cashier-report"]) {
    assert.ok(!hrefs.includes(forbidden), `StoreManager should not link to ${forbidden}`);
  }
});

test("Cashier dashboard renders live counter data without management or Admin routes", async () => {
  const requests = [];
  useAuthStore.setState({
    user: { id: "c1", name: "Carl Cashier", role: "Cashier" }
  });
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    requests.push(path);
    if (path.endsWith("/sales")) {
      return response(config, {
        sales: [
          {
            _id: "sale1",
            saleNumber: "SALE-20261214-0007",
            customerName: "Walk-in Customer",
            saleDate: "2026-12-14T10:30:00.000Z",
            totalAmount: 450
          }
        ],
        pagination: { total: 1 }
      });
    }
    if (path.endsWith("/held-bills")) {
      return response(config, {
        heldBills: [
          {
            _id: "hb1",
            holdNumber: "HOLD-004",
            items: [{ productId: "p1", quantity: 3 }],
            note: "Customer checking wallet"
          }
        ]
      });
    }
    if (path.endsWith("/sales-returns")) {
      return response(config, {
        returns: [],
        pagination: { total: 0 }
      });
    }
    if (path.endsWith("/inventory/overview")) {
      return response(config, {
        overview: { totalProducts: 42, totalStockUnits: 310 }
      });
    }
    throw new Error(`Unexpected Cashier API request: ${path}`);
  };

  await mountPage(CashierDashboardPage);

  assert.match(container.textContent, /Cashier Dashboard/);
  assert.match(container.textContent, /Carl Cashier/);
  assert.match(container.textContent, /SALE-20261214-0007/);
  assert.match(container.textContent, /HOLD-004/);
  assert.ok(!requests.some((path) => path.includes("analytics") || path.includes("purchase")));

  const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
  for (const forbidden of [
    "/inventory",
    "/products",
    "/purchases",
    "/employees",
    "/audit-logs",
    "/coupons",
    "/loyalty",
    "/customers",
    "/analytics"
  ]) {
    assert.ok(!hrefs.includes(forbidden), `Cashier should not link to ${forbidden}`);
  }
});
