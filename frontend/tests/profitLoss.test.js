import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import ExcelJS from "exceljs";
import { createServer } from "vite";
import {
  getIndiaFiscalYearStart,
  getIndiaTodayDate
} from "../src/utils/indiaBusinessDate.js";
import { withRealtimeTestProvider } from "./helpers/realtimeTestProvider.js";

const reportFixture = {
  period: { dateFrom: "2026-04-01", dateTo: "2027-03-31" },
  summary: {
    totalRevenue: 500,
    salesReturns: 20,
    totalDiscounts: 30,
    netRevenue: 450,
    costOfGoodsSold: null,
    grossProfit: null,
    operatingExpenses: 75,
    netProfit: null,
    costCoverage: { complete: false, knownLines: 1, unknownLines: 2 }
  },
  monthly: [],
  breakdown: [
    { label: "Net Revenue", value: 450 },
    { label: "COGS", value: null },
    { label: "Gross Profit", value: null },
    { label: "Operating Expenses", value: 75 },
    { label: "Net Profit / Loss", value: null }
  ],
  expensesByCategory: [{ category: "Shop Rent", value: 75 }]
};
const emptyPageReport = {
  ...reportFixture,
  summary: {
    ...reportFixture.summary,
    totalRevenue: 0,
    salesReturns: 0,
    totalDiscounts: 0,
    netRevenue: 0,
    operatingExpenses: 0
  },
  breakdown: reportFixture.breakdown.map((item) => ({
    ...item,
    value: item.label === "COGS" || item.label.includes("Profit") ? null : 0
  })),
  expensesByCategory: []
};

let dom;
let vite;
let React;
let act;
let createRoot;
let ProfitLossPage;
let RealtimeContext;
let axiosClient;
let ADMIN_NAV_ITEMS;
let ROLES;
let originalAdapter;
let originalGlobals;
let root;
let container;

const response = (config, data) => ({
  data: { statusCode: 200, data },
  status: 200,
  statusText: "OK",
  headers: {},
  config
});

test("India calendar helpers switch date and fiscal year at IST midnight", () => {
  const beforeAprilInIndia = new Date("2026-03-31T18:29:59.999Z");
  const startOfAprilInIndia = new Date("2026-03-31T18:30:00.000Z");
  assert.equal(getIndiaTodayDate(beforeAprilInIndia), "2026-03-31");
  assert.equal(getIndiaFiscalYearStart(beforeAprilInIndia), 2025);
  assert.equal(getIndiaTodayDate(startOfAprilInIndia), "2026-04-01");
  assert.equal(getIndiaFiscalYearStart(startOfAprilInIndia), 2026);
});

const setInputValue = (input, value) => {
  assert.ok(input, "expected the form input to be rendered");
  const view = input.ownerDocument.defaultView;
  const prototype =
    input.tagName === "SELECT"
      ? view.HTMLSelectElement.prototype
      : input.tagName === "TEXTAREA"
        ? view.HTMLTextAreaElement.prototype
        : view.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value").set.call(input, value);
  input.dispatchEvent(new view.Event("input", { bubbles: true }));
  input.dispatchEvent(new view.Event("change", { bubbles: true }));
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost/",
    pretendToBeVisual: true
  });
  dom.window.scrollTo = () => {};
  originalGlobals = {
    window: globalThis.window,
    document: globalThis.document,
    navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
    HTMLElement: globalThis.HTMLElement,
    Element: globalThis.Element,
    SVGElement: globalThis.SVGElement,
    MutationObserver: globalThis.MutationObserver,
    ResizeObserver: globalThis.ResizeObserver,
    IntersectionObserver: globalThis.IntersectionObserver,
    getComputedStyle: globalThis.getComputedStyle,
    actEnvironment: globalThis.IS_REACT_ACT_ENVIRONMENT
  };
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: dom.window.navigator
  });
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.Element = dom.window.Element;
  globalThis.SVGElement = dom.window.SVGElement;
  globalThis.MutationObserver = dom.window.MutationObserver;
  globalThis.ResizeObserver = class {
    constructor(callback) {
      this.callback = callback;
    }
    observe(target) {
      this.callback([
        {
          target,
          contentRect: { width: 800, height: 288 }
        }
      ]);
    }
    unobserve() {}
    disconnect() {}
  };
  globalThis.IntersectionObserver = class {
    constructor(callback) {
      this.callback = callback;
    }

    observe(target) {
      this.callback([{ target, isIntersecting: true, intersectionRatio: 1 }]);
    }

    unobserve() {}
    disconnect() {}
  };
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
  ({ ProfitLossPage } = await vite.ssrLoadModule(
    "/src/pages/admin/ProfitLossPage.jsx"
  ));
  ({ RealtimeContext } = await vite.ssrLoadModule(
    "/src/providers/RealtimeContext.js"
  ));
  ({ axiosClient } = await vite.ssrLoadModule("/src/api/axiosClient.js"));
  ({ ADMIN_NAV_ITEMS, ROLES } = await vite.ssrLoadModule(
    "/src/constants/navigation.js"
  ).then(async (navigation) => ({
    ...navigation,
    ...(await vite.ssrLoadModule("/src/constants/roles.js"))
  })));
  originalAdapter = axiosClient.defaults.adapter;
});

after(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  if (axiosClient) axiosClient.defaults.adapter = originalAdapter;
  if (vite) await vite.close();
  dom?.window.close();
  for (const key of [
    "window",
    "document",
    "HTMLElement",
    "Element",
    "SVGElement",
    "MutationObserver",
    "ResizeObserver",
    "IntersectionObserver",
    "getComputedStyle",
    "IS_REACT_ACT_ENVIRONMENT"
  ]) {
    if (originalGlobals[key] === undefined) delete globalThis[key];
    else globalThis[key] = originalGlobals[key];
  }
  if (originalGlobals.navigator) {
    Object.defineProperty(globalThis, "navigator", originalGlobals.navigator);
  } else {
    delete globalThis.navigator;
  }
});

test("P&L workbook exports all requested sheets and preserves report values", async () => {
  const { createProfitLossWorkbook } = await vite.ssrLoadModule(
    "/src/utils/profitLossExcel.js"
  );
  const buffer = await createProfitLossWorkbook(reportFixture, {
    generatedAt: new Date("2027-03-31T12:00:00.000Z")
  }).xlsx.writeBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  assert.deepEqual(
    workbook.worksheets.map((sheet) => sheet.name),
    [
      "Profit & Loss Summary",
      "Revenue & Sales",
      "Cost of Goods Sold (COGS)",
      "Expenses",
      "Net Profit Analysis"
    ]
  );
  const sheet = workbook.getWorksheet("Profit & Loss Summary");
  assert.equal(sheet.getCell("A1").value, "SMARTMART | PROFIT & LOSS REPORT");
  assert.equal(
    sheet.getCell("B2").value,
    "01 Apr 2026 to 31 Mar 2027"
  );
  assert.equal(
    sheet.getCell("B3").value.toISOString(),
    new Date("2027-03-31T12:00:00.000Z").toISOString()
  );
  assert.match(sheet.getCell("B4").value, /2 lines missing reliable cost/);
  assert.equal(sheet.getCell("A8").value, "Total Revenue");
  assert.equal(sheet.getCell("B8").value, 500);
  assert.equal(sheet.getCell("B11").value, 450);
  assert.equal(sheet.getCell("B12").value, "Unavailable");
  assert.equal(sheet.getCell("B13").value, "Unavailable");
  assert.equal(sheet.getCell("B15").value, "Unavailable");
  assert.equal(sheet.getCell("B8").numFmt, '"INR" #,##0.00;[Red]("INR" #,##0.00);-');
  assert.equal(sheet.views[0].state, "frozen");
  assert.equal(sheet.autoFilter, "A7:C15");

  const revenueSheet = workbook.getWorksheet("Revenue & Sales");
  assert.equal(revenueSheet.getCell("B8").value, 500);
  assert.equal(revenueSheet.getCell("B11").value, 450);
  const cogsSheet = workbook.getWorksheet("Cost of Goods Sold (COGS)");
  assert.equal(cogsSheet.getCell("B8").value, "Unavailable");
  assert.match(cogsSheet.getCell("C8").value, /2 sale or return line/);
  const expensesSheet = workbook.getWorksheet("Expenses");
  assert.equal(expensesSheet.getCell("A8").value, "Shop Rent");
  assert.equal(expensesSheet.getCell("B8").value, 75);
  assert.equal(expensesSheet.getCell("A9").value, "Total Operating Expenses");
  assert.equal(expensesSheet.getCell("B9").value, 75);
  const analysisSheet = workbook.getWorksheet("Net Profit Analysis");
  assert.equal(analysisSheet.getCell("C8").value, 450);
  assert.equal(analysisSheet.getCell("C9").value, "Unavailable");
});

test("P&L workbook supports empty data and rejects invalid report inputs", async () => {
  const { createProfitLossWorkbook } = await vite.ssrLoadModule(
    "/src/utils/profitLossExcel.js"
  );
  const buffer = await createProfitLossWorkbook(emptyPageReport).xlsx.writeBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  assert.equal(
    workbook.getWorksheet("Expenses").getCell("A8").value,
    "No operating expenses recorded"
  );
  assert.equal(
    workbook.getWorksheet("Revenue & Sales").getCell("A15").value,
    "No monthly activity"
  );
  assert.throws(() => createProfitLossWorkbook(null), TypeError);
});

test("P&L page applies date filters and saves expenses without estimating unavailable cost", async () => {
  const requests = [];
  let expenses = [];
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    requests.push({ method: config.method, path, params: config.params });
    if (path.endsWith("/profit-loss/report")) {
      return response(config, emptyPageReport);
    }
    if (path.endsWith("/expenses") && config.method === "get") {
      return response(config, {
        expenses,
        pagination: { page: 1, limit: 10, total: expenses.length, totalPages: 1 }
      });
    }
    if (path.endsWith("/expenses") && config.method === "post") {
      const payload =
        typeof config.data === "string" ? JSON.parse(config.data) : config.data;
      const created = {
        ...payload,
        _id: "expense-1",
        expenseDate: `${payload.expenseDate}T00:00:00.000Z`
      };
      expenses = [created];
      return response(config, created);
    }
    throw new Error(`Unexpected P&L API request: ${config.method} ${path}`);
  };

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      withRealtimeTestProvider(
        React,
        RealtimeContext,
        React.createElement(ProfitLossPage)
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  assert.match(container.textContent, /Profit & Loss Report/);
  assert.match(container.textContent, /Historical cost data is incomplete/);
  assert.match(container.textContent, /Unavailable/);
  assert.ok(requests.some(({ path }) => path.endsWith("/profit-loss/report")));

  const startDate = container.querySelector(
    'input[aria-label="Report start date"]'
  );
  assert.ok(startDate, "the report start date filter should be rendered");
  await act(async () => {
    setInputValue(startDate, "2026-05-01");
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
  assert.ok(
    requests.some(
      ({ path, params }) =>
        path.endsWith("/profit-loss/report") && params.dateFrom === "2026-05-01"
    )
  );

  const addButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent.includes("Add expense")
  );
  await act(async () => addButton.click());
  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog);
  const inputs = dialog.querySelectorAll("input");
  assert.ok(inputs.length >= 3, "the expense dialog should render its required fields");
  assert.ok(dialog.querySelector("form"), "the expense form should be rendered");
  await act(async () => {
    setInputValue(inputs[0], "Shop rent");
    setInputValue(inputs[1], "75");
    setInputValue(inputs[2], "2026-05-04");
    dialog.querySelector("form").dispatchEvent(
      new window.Event("submit", { bubbles: true, cancelable: true })
    );
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
  assert.ok(
    requests.some(
      ({ method, path }) => method === "post" && path.endsWith("/expenses")
    )
  );
  assert.match(container.textContent, /Shop rent/);
  assert.equal(
    ADMIN_NAV_ITEMS.find((item) => item.path === "/profit-loss").roles[0],
    ROLES.ADMIN
  );
});
