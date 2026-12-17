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
let CashierSalesReportPage;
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
  ({ CashierSalesReportPage } = await vite.ssrLoadModule(
    "/src/pages/sales/CashierSalesReportPage.jsx"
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

test("cashier report loads date-filtered totals and expands paginated sale details", async () => {
  const cashierId = "000000000000000000000001";
  const requests = [];
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    requests.push({ path, params: config.params });
    if (path.endsWith("/sales/analytics/cashiers")) {
      return response(config, {
        cashiers: [
          {
            cashierId,
            cashierName: "Cashier One",
            cashierEmail: "cashier@example.test",
            cashierRole: "Cashier",
            transactionCount: 2,
            totalUnitsSold: 3,
            totalRevenue: 354,
            averageTransactionValue: 177
          }
        ]
      });
    }
    if (path.endsWith(`/sales/analytics/cashiers/${cashierId}`)) {
      return response(config, {
        cashier: {
          cashierId,
          cashierName: "Cashier One",
          cashierEmail: "cashier@example.test",
          cashierRole: "Cashier"
        },
        sales: [
          {
            saleNumber: "SALE-20260415-0001",
            saleDate: "2026-04-15T10:00:00.000Z",
            customerName: "Walk-in Customer",
            totalAmount: 354,
            items: [{ productName: "Rice", quantity: 3 }]
          }
        ],
        pagination: { page: 1, limit: 10, totalSales: 2, totalPages: 1 }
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
        React.createElement(CashierSalesReportPage)
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 30));
  });

  assert.match(container.textContent, /Cashier One/);
  assert.match(container.textContent, /Total Revenue/);
  assert.ok(requests[0].params.dateFrom);
  assert.ok(requests[0].params.dateTo);

  const expandButton = container.querySelector('button[aria-expanded="false"]');
  assert.ok(expandButton);
  await act(async () => {
    expandButton.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });

  assert.match(container.textContent, /SALE-20260415-0001/);
  assert.match(container.textContent, /Rice × 3/);
  const detailsRequest = requests.find(({ path }) =>
    path.endsWith(`/sales/analytics/cashiers/${cashierId}`)
  );
  assert.equal(detailsRequest.params.page, 1);
  assert.equal(detailsRequest.params.limit, 10);
});
