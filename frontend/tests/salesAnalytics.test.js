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
let RealtimeContext;
let SalesAnalyticsPage;
let formatSalesTrendBucket;
let axiosClient;
let originalAdapter;
let originalGlobals = {};
let root;
let container;

const response = (config, data) => ({
  data: { statusCode: 200, success: true, data, message: "OK" },
  status: 200,
  statusText: "OK",
  headers: {},
  config
});

const realtimeValue = {
  connected: false,
  subscribeDashboardEvents: () => () => {}
};

const mountAnalyticsPage = async () => {
  // Set viewport to mobile width so filter sheet renders (sm:hidden)
  dom.window.innerWidth = 390;
  dom.window.innerHeight = 844;
  dom.window.dispatchEvent(new dom.window.Event('resize'));

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      React.createElement(
        RealtimeContext.Provider,
        { value: realtimeValue },
        React.createElement(
          MemoryRouter,
          null,
          React.createElement(
            React.StrictMode,
            null,
            React.createElement(SalesAnalyticsPage)
          )
        )
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
};

const unmountAnalyticsPage = async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  root = null;
  container = null;
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost/",
    pretendToBeVisual: true
  });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element,
    SVGElement: dom.window.SVGElement,
    MutationObserver: dom.window.MutationObserver,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    ResizeObserver: class {
      constructor(callback) {
        this.callback = callback;
      }
      observe(target) {
        this.callback([{ target, contentRect: { width: 800, height: 288 } }]);
      }
      unobserve() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true
  };
  for (const [key, value] of Object.entries(globals)) {
    originalGlobals[key] = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {
      configurable: true,
      value
    });
  }
  dom.window.matchMedia = (media) => {
    const isMobile = media === "(max-width: 639.98px)" ? dom.window.innerWidth <= 639.98 : false;
    return {
      matches: isMobile,
      media,
      addEventListener() {},
      removeEventListener() {}
    };
  };

  vite = await createServer({
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    appType: "custom",
    logLevel: "error",
    server: { middlewareMode: true, ws: false }
  });

  // Set viewport to mobile width so filter sheet renders
  dom.window.innerWidth = 390;
  dom.window.innerHeight = 844;
  dom.window.dispatchEvent(new dom.window.Event('resize'));
  ({ default: React } = await import("react"));
  ({ act } = await import("react"));
  ({ createRoot } = await import("react-dom/client"));
  ({ MemoryRouter } = await import("react-router-dom"));
  ({ RealtimeContext } = await vite.ssrLoadModule(
    "/src/providers/RealtimeContext.js"
  ));
  ({ SalesAnalyticsPage } = await vite.ssrLoadModule(
    "/src/pages/sales/SalesAnalyticsPage.jsx"
  ));
  ({ formatSalesTrendBucket } = await vite.ssrLoadModule(
    "/src/utils/salesTrend.js"
  ));
  ({ axiosClient } = await vite.ssrLoadModule("/src/api/axiosClient.js"));
  originalAdapter = axiosClient.defaults.adapter;
});

after(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  if (axiosClient) axiosClient.defaults.adapter = originalAdapter;
  if (vite) await vite.close();
  dom?.window.close();
  for (const [key, descriptor] of Object.entries(originalGlobals)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});

test("interval changes fetch only the selected trend series and retain report data", async () => {
  const requests = [];
  let weeklySignal;
  let weeklyAborts = 0;
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    requests.push({ path, params: { ...config.params } });
    if (path.endsWith("/sales/analytics/report")) {
      return response(config, {
        summary: {
          totalRevenue: 100,
          totalSales: 1,
          totalProductsSold: 2,
          averageSaleValue: 100,
          totalDiscounts: 0,
          totalTax: 0
        },
        topProducts: [],
        categories: [
          { categoryId: "category", categoryName: "Grocery", productsSold: 2, revenue: 100 }
        ]
      });
    }
    if (path.endsWith("/sales/analytics/trends")) {
      if (config.params.granularity === "weekly") {
        weeklySignal = config.signal;
        return new Promise((resolve, reject) => {
          const timer = setTimeout(
            () => resolve(response(config, {
              trends: [],
              summary: {
                totalRevenue: 200,
                totalSales: 2,
                totalProductsSold: 4,
                averageSaleValue: 100,
                totalDiscounts: 10,
                totalTax: 30
              }
            })),
            100
          );
          config.signal.addEventListener("abort", () => {
            clearTimeout(timer);
            weeklyAborts += 1;
            reject(new Error("Weekly analytics request cancelled."));
          }, { once: true });
        });
      }
      const summary = config.params.granularity === "monthly"
        ? {
            totalRevenue: 360,
            totalSales: 3,
            totalProductsSold: 7,
            averageSaleValue: 120,
            totalDiscounts: 25,
            totalTax: 54
          }
        : {
            totalRevenue: 100,
            totalSales: 1,
            totalProductsSold: 2,
            averageSaleValue: 100,
            totalDiscounts: 5,
            totalTax: 15
          };
      return response(config, {
        trends: [{
          date: "2026-04-14T18:30:00.000Z",
          revenue: 100,
          grossRevenue: 100,
          salesReturns: 0,
          netRevenue: 100,
          salesCount: 1,
          productsSold: 2
        }],
        summary
      });
    }
    assert.fail(`Unexpected analytics request: ${path}`);
  };

  await mountAnalyticsPage();

  const openFilterSheet = async () => {
    const filterButton = [...container.querySelectorAll("button")]
      .find((btn) => btn.textContent.includes("Filters"));
    assert.ok(filterButton, "Expected a Filters button");
    await act(async () => {
      filterButton.click();
      await new Promise((resolve) => setTimeout(resolve, 500));
    });
  };

  const selectInterval = async (label) => {
    const button = document.body.querySelector(`button[data-testid="interval-${label.toLowerCase()}"]`);
    assert.ok(button, `Expected a ${label} interval button`);
    await act(async () => {
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  };

  assert.equal(requests.filter(({ path }) => path.endsWith("/report")).length, 1);
  assert.deepEqual(
    requests
      .filter(({ path }) => path.endsWith("/trends"))
      .map(({ params }) => params.granularity),
    ["daily"]
  );
  assert.match(container.textContent, /Total Revenue/);
  assert.match(container.textContent, /Grocery/);
  const cardValue = (title) => {
    const heading = [...container.querySelectorAll("h3")]
      .find((item) => item.textContent === title);
    return heading?.parentElement?.textContent || "";
  };
  assert.match(cardValue("Total Revenue"), /100/);
  assert.match(cardValue("Total Sales"), /1/);
  assert.match(cardValue("Products Sold"), /2/);
  assert.match(cardValue("Average Sale Value"), /100/);
  assert.match(cardValue("Total Discounts"), /5/);
  assert.match(cardValue("Tax on Sales"), /15/);

  await openFilterSheet();

  await selectInterval("Weekly");
  // Click Apply Filters to trigger the fetch
  let applyButton = document.body.querySelector('button[data-testid="apply-filters"]');
  if (!applyButton) {
    // Find by text
    const buttons = document.body.querySelectorAll("button");
    for (const btn of buttons) {
      if (btn.textContent.includes("Apply Filters")) {
        applyButton = btn;
        break;
      }
    }
  }
  assert.ok(applyButton, "Expected an Apply Filters button");
  await act(async () => {
    applyButton.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  // Wait for the weekly request to complete (mock resolves in 100ms)
  await act(async () => new Promise((resolve) => setTimeout(resolve, 200)));
  assert.match(cardValue("Total Revenue"), /200/);

  // Re-open filter sheet for monthly
  await openFilterSheet();

  await selectInterval("Monthly");
  // Click Apply Filters again for monthly
  applyButton = document.body.querySelector('button[data-testid="apply-filters"]');
  if (!applyButton) {
    const buttons = document.body.querySelectorAll("button");
    for (const btn of buttons) {
      if (btn.textContent.includes("Apply Filters")) {
        applyButton = btn;
        break;
      }
    }
  }
  assert.ok(applyButton, "Expected an Apply Filters button");
  await act(async () => {
    applyButton.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 200)));
  assert.match(cardValue("Total Revenue"), /360/);
  assert.match(cardValue("Total Sales"), /3/);
  assert.match(cardValue("Products Sold"), /7/);
  assert.match(cardValue("Average Sale Value"), /120/);
  assert.match(cardValue("Total Discounts"), /25/);
  assert.match(cardValue("Tax on Sales"), /54/);
  assert.equal(weeklySignal.aborted, true);
  assert.equal(weeklyAborts, 1);

  // Re-open filter sheet for daily
  await openFilterSheet();
  await selectInterval("Daily");
  // Click Apply Filters for daily
  applyButton = document.body.querySelector('button[data-testid="apply-filters"]');
  if (!applyButton) {
    const buttons = document.body.querySelectorAll("button");
    for (const btn of buttons) {
      if (btn.textContent.includes("Apply Filters")) {
        applyButton = btn;
        break;
      }
    }
  }
  assert.ok(applyButton, "Expected an Apply Filters button");
  await act(async () => {
    applyButton.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 200)));

  assert.equal(requests.filter(({ path }) => path.endsWith("/report")).length, 1);
  assert.deepEqual(
    requests
      .filter(({ path }) => path.endsWith("/trends"))
      .map(({ params }) => params.granularity),
    ["daily", "weekly", "monthly", "daily"]
  );
  assert.match(container.textContent, /Total Revenue/);
  assert.match(container.textContent, /Grocery/);
});

test("daily, weekly, and monthly chart labels use India business dates", () => {
  assert.equal(
    formatSalesTrendBucket("2026-03-31T18:30:00.000Z", "daily"),
    "01 Apr"
  );
  assert.equal(
    formatSalesTrendBucket("2026-04-12T18:30:00.000Z", "weekly"),
    "13 Apr 26"
  );
  assert.equal(
    formatSalesTrendBucket("2026-03-31T18:30:00.000Z", "monthly"),
    "Apr 26"
  );
});

test("trend errors are recoverable and empty analytics data shows the empty state", async () => {
  await unmountAnalyticsPage();
  let trendRequestCount = 0;
  let reportRequestCount = 0;
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    if (path.endsWith("/sales/analytics/report")) {
      reportRequestCount += 1;
      return response(config, {
        summary: {
          totalRevenue: 0,
          totalSales: 0,
          totalProductsSold: 0,
          averageSaleValue: 0,
          totalDiscounts: 0,
          totalTax: 0
        },
        topProducts: [],
        categories: []
      });
    }
    if (path.endsWith("/sales/analytics/trends")) {
      trendRequestCount += 1;
      if (trendRequestCount === 1) {
        const error = new Error("Analytics service unavailable.");
        error.config = config;
        error.response = {
          status: 503,
          data: { message: "Analytics service unavailable." },
          config
        };
        throw error;
      }
      return response(config, {
        trends: [],
        summary: {
          totalRevenue: 0,
          totalSales: 0,
          totalProductsSold: 0,
          averageSaleValue: 0,
          totalDiscounts: 0,
          totalTax: 0
        }
      });
    }
    assert.fail(`Unexpected analytics request: ${path}`);
  };

  await mountAnalyticsPage();
  assert.match(container.textContent, /Analytics service unavailable/);
  assert.match(container.textContent, /Total Revenue/);

  const retryButton = [...container.querySelectorAll("button")]
    .find((button) => button.textContent.includes("Try again"));
  assert.ok(retryButton);
  await act(async () => {
    retryButton.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  assert.equal(trendRequestCount, 2);
  assert.equal(reportRequestCount, 1);
  const cardValue = (title) => {
    const heading = [...container.querySelectorAll("h3")]
      .find((item) => item.textContent === title);
    return heading?.parentElement?.textContent || "";
  };
  assert.match(cardValue("Total Revenue"), /0/);
  assert.match(cardValue("Total Sales"), /0/);
  assert.match(cardValue("Products Sold"), /0/);
  assert.match(cardValue("Average Sale Value"), /0/);
  assert.match(cardValue("Total Discounts"), /0/);
  assert.match(cardValue("Tax on Sales"), /0/);
  assert.match(container.textContent, /No sales in this date range/);
  assert.match(container.textContent, /No completed sales in this date range/);
});
