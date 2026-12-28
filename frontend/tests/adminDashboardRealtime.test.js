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
let AdminDashboardPage;
let RealtimeProvider;
let axiosClient;
let useAuthStore;
let originalAdapter;
let originalNavigatorDescriptor;
let root;
let container;

const response = (config, data) => ({
  data: { statusCode: 200, success: true, data },
  status: 200,
  statusText: "OK",
  headers: {},
  config
});

const makeSocket = () => {
  const handlers = new Map();
  const onCounts = new Map();
  return {
    handlers,
    onCounts,
    connectCalls: 0,
    disconnectCalls: 0,
    on(eventName, handler) {
      const eventHandlers = handlers.get(eventName) || new Set();
      eventHandlers.add(handler);
      handlers.set(eventName, eventHandlers);
      onCounts.set(eventName, (onCounts.get(eventName) || 0) + 1);
      return this;
    },
    off(eventName, handler) {
      const eventHandlers = handlers.get(eventName);
      eventHandlers?.delete(handler);
      if (eventHandlers?.size === 0) handlers.delete(eventName);
      return this;
    },
    connect() {
      this.connectCalls += 1;
    },
    disconnect() {
      this.disconnectCalls += 1;
      this.trigger("disconnect");
    },
    trigger(eventName, payload) {
      for (const handler of handlers.get(eventName) || []) {
        handler(payload);
      }
    }
  };
};

const flush = async () => {
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
};

const requestCount = (requests, suffix) =>
  requests.filter((request) => request.endsWith(suffix)).length;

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
  ({ AdminDashboardPage } = await vite.ssrLoadModule(
    "/src/pages/admin/AdminDashboardPage.jsx"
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

test("Admin dashboard refetches only affected data and refreshes after reconnect", async () => {
  const requests = [];
  const socket = makeSocket();
  let socketFactoryCalls = 0;
  const socketFactory = () => {
    socketFactoryCalls += 1;
    return socket;
  };
  useAuthStore.setState({
    token: "admin-dashboard-token",
    user: { id: "admin-user", name: "Admin", role: "Admin" },
    isAuthInitialized: true
  });
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    requests.push(path);
    if (path.endsWith("/inventory/overview")) {
      return response(config, {
        overview: {
          totalProducts: 10,
          totalStockUnits: 50,
          lowStockCount: 2,
          outOfStockCount: 1,
          expiringSoonCount: 0
        }
      });
    }
    if (path.endsWith("/inventory/low-stock")) {
      return response(config, { products: [] });
    }
    if (path.endsWith("/sales/analytics")) {
      return response(config, {
        summary: {
          grossSales: 100,
          netSales: 90,
          salesReturns: 10,
          pendingRefundTotal: 0,
          totalSales: 2,
          averageSaleValue: 45,
          totalDiscounts: 0,
          totalTax: 5
        }
      });
    }
    if (path.endsWith("/sales/analytics/trends")) {
      return response(config, { trends: [] });
    }
    assert.fail(`Unexpected Admin dashboard request: ${path}`);
  };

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
          { socketFactory },
          React.createElement(AdminDashboardPage)
        )
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 100));
  });

  const inventoryOverviewPath = "/inventory/overview";
  const lowStockPath = "/inventory/low-stock";
  const salesSummaryPath = "/sales/analytics";
  const salesTrendsPath = "/sales/analytics/trends";
  const salesPaths = [salesSummaryPath, salesTrendsPath];
  const inventoryPaths = [inventoryOverviewPath, lowStockPath];
  const counts = (paths) => paths.map((path) => requestCount(requests, path));

  assert.deepEqual(counts(salesPaths), [1, 1]);
  assert.deepEqual(counts(inventoryPaths), [1, 1]);
  assert.equal(socketFactoryCalls, 1);
  assert.equal(socket.connectCalls, 1);
  await act(async () => {
    socket.trigger("connect");
    await Promise.resolve();
  });
  await flush();
  assert.deepEqual(counts(salesPaths), [1, 1]);
  assert.deepEqual(counts(inventoryPaths), [1, 1]);

  const eventConstants = await vite.ssrLoadModule(
    "/src/constants/dashboardEvents.js"
  );
  const { DASHBOARD_EVENTS } = eventConstants;
  for (const eventName of [
    DASHBOARD_EVENTS.SALES_CHANGED,
    DASHBOARD_EVENTS.SALES_RETURNS_CHANGED
  ]) {
    const beforeSales = counts(salesPaths);
    const beforeInventory = counts(inventoryPaths);
    await act(async () => {
      socket.trigger(eventName);
      await Promise.resolve();
    });
    await flush();
    assert.deepEqual(counts(salesPaths), beforeSales.map((count) => count + 1));
    assert.deepEqual(counts(inventoryPaths), beforeInventory);
  }

  for (const eventName of [
    DASHBOARD_EVENTS.INVENTORY_CHANGED,
    DASHBOARD_EVENTS.PRODUCTS_CHANGED,
    DASHBOARD_EVENTS.CATEGORIES_CHANGED
  ]) {
    const beforeSales = counts(salesPaths);
    const beforeInventory = counts(inventoryPaths);
    await act(async () => {
      socket.trigger(eventName);
      await Promise.resolve();
    });
    await flush();
    assert.deepEqual(counts(salesPaths), beforeSales);
    assert.deepEqual(
      counts(inventoryPaths),
      beforeInventory.map((count) => count + 1)
    );
  }

  const beforeUnrelated = requests.length;
  for (const eventName of [
    DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED,
    DASHBOARD_EVENTS.GOODS_RECEIPTS_CHANGED,
    DASHBOARD_EVENTS.SUPPLIER_PAYMENTS_CHANGED,
    DASHBOARD_EVENTS.HELD_BILLS_CHANGED
  ]) {
    socket.trigger(eventName);
  }
  await flush();
  assert.equal(requests.length, beforeUnrelated);

  const beforeStock = counts(inventoryPaths);
  await act(async () => {
    socket.trigger(DASHBOARD_EVENTS.INVENTORY_CHANGED);
    socket.trigger(DASHBOARD_EVENTS.INVENTORY_CHANGED);
    await Promise.resolve();
  });
  await flush();
  assert.deepEqual(counts(inventoryPaths), beforeStock.map((count) => count + 1));
  assert.equal(socket.onCounts.get(DASHBOARD_EVENTS.INVENTORY_CHANGED), 1);
  assert.equal(socket.onCounts.get(DASHBOARD_EVENTS.SALES_CHANGED), 1);

  const beforeReconnectSales = counts(salesPaths);
  const beforeReconnectInventory = counts(inventoryPaths);
  await act(async () => {
    socket.trigger("disconnect");
    socket.trigger("connect");
    await Promise.resolve();
  });
  await flush();
  assert.deepEqual(
    counts(salesPaths),
    beforeReconnectSales.map((count) => count + 1)
  );
  assert.deepEqual(
    counts(inventoryPaths),
    beforeReconnectInventory.map((count) => count + 1)
  );

  await act(async () => root.unmount());
  root = null;
  container.remove();
  container = null;
  const requestsAfterUnmount = requests.length;
  socket.trigger(DASHBOARD_EVENTS.SALES_CHANGED);
  socket.trigger(DASHBOARD_EVENTS.INVENTORY_CHANGED);
  await flush();
  assert.equal(requests.length, requestsAfterUnmount);
  assert.equal(socket.handlers.size, 0);
  assert.equal(socket.disconnectCalls, 1);
});
