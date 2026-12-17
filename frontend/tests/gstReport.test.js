import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import ExcelJS from "exceljs";
import { createGstReportWorkbook } from "../src/utils/gstReportExcel.js";
import { withRealtimeTestProvider } from "./helpers/realtimeTestProvider.js";

let dom;
let vite;
let React;
let act;
let createRoot;
let GstReportPage;
let RealtimeContext;
let axiosClient;
let createGstReportCsv;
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
  ({ GstReportPage } = await vite.ssrLoadModule(
    "/src/pages/sales/GstReportPage.jsx"
  ));
  ({ RealtimeContext } = await vite.ssrLoadModule(
    "/src/providers/RealtimeContext.js"
  ));
  ({ axiosClient } = await vite.ssrLoadModule("/src/api/axiosClient.js"));
  ({ createGstReportCsv } = await vite.ssrLoadModule("/src/utils/salesReportCsv.js"));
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

test("detailed GST report renders summaries, rate data, transactions, filters, and pagination", async (t) => {
  const requests = [];
  const scrollCalls = [];
  const originalScrollTo = window.scrollTo;
  const originalGetBoundingClientRect =
    window.HTMLElement.prototype.getBoundingClientRect;
  window.scrollTo = (...args) => scrollCalls.push(args);
  window.HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
    if (this.dataset?.paginationContent === "gst-transactions") {
      return {
        top: 420,
        bottom: 720,
        left: 0,
        right: 800,
        width: 800,
        height: 300
      };
    }
    return originalGetBoundingClientRect.call(this);
  };
  t.after(() => {
    window.scrollTo = originalScrollTo;
    window.HTMLElement.prototype.getBoundingClientRect =
      originalGetBoundingClientRect;
  });
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    requests.push({ path, params: config.params });
    if (path.endsWith("/sales/analytics/gst-report/pdf")) {
      return {
        data: new Blob(["%PDF-test"], { type: "application/pdf" }),
        status: 200,
        statusText: "OK",
        headers: {},
        config
      };
    }
    if (path.endsWith("/sales/analytics/gst-report")) {
      return response(config, {
        summary: {
          totalSalesAmount: 354,
          totalReturnsAmount: 40,
          netSalesAmount: 314,
          taxableSalesAmount: 300,
          totalTaxableAmount: 300,
          totalReturnsTaxableAmount: 30,
          nonTaxableSalesAmount: 54,
          taxableSalesCount: 2,
          nonTaxableSalesCount: 1,
          netTaxableAmount: 270,
          totalCgst: 24,
          totalSgst: 24,
          totalIgst: 0,
          totalGst: 48
        },
        rateSummary: [
          {
            gstRate: 18,
            taxableAmount: 270,
            cgstAmount: 24,
            sgstAmount: 24,
            igstAmount: 0,
            gstAmount: 48
          }
        ],
        transactions: [
          {
            _id: "000000000000000000000001",
            transactionType: "sale",
            transactionDate: "2026-04-15T10:00:00.000Z",
            reference: "SALE-20260415-0001",
            saleReference: "SALE-20260415-0001",
            customerName: "Riya Customer",
            taxableAmount: 300,
            cgstAmount: 27,
            sgstAmount: 27,
            igstAmount: 0,
            taxTotal: 54,
            finalAmount: 354,
            taxBreakdown: [{ taxRate: 18, taxableAmount: 300 }]
          },
          {
            _id: "000000000000000000000002",
            transactionType: "return",
            transactionDate: "2026-04-16T10:00:00.000Z",
            reference: "RET-20260416-0001",
            saleReference: "SALE-20260415-0001",
            customerName: "Riya Customer",
            taxableAmount: 30,
            cgstAmount: 3,
            sgstAmount: 3,
            igstAmount: 0,
            taxTotal: 6,
            finalAmount: 40,
            taxBreakdown: [{ taxRate: 18, taxableAmount: 30 }]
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
        React.createElement(GstReportPage)
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.equal(scrollCalls.length, 0);

  assert.match(container.textContent, /Detailed GST Report/);
  assert.match(container.textContent, /Total Sales/);
  assert.match(container.textContent, /Total Taxable Amount/);
  assert.match(container.textContent, /Total GST Collected/);
  assert.doesNotMatch(container.textContent, /Total (CGST|SGST|IGST)/);
  assert.match(container.textContent, /GST rate-wise summary/);
  assert.match(container.textContent, /SALE-20260415-0001/);
  assert.match(container.textContent, /Riya Customer/);
  assert.match(container.textContent, /18%/);
  assert.match(container.textContent, /HSN codes are not stored/);

  const gstRateSelect = container.querySelector('select[aria-label="GST rate"]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      window.HTMLSelectElement.prototype,
      "value"
    ).set.call(gstRateSelect, "18");
    gstRateSelect.dispatchEvent(new window.Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.ok(
    requests.some(
      ({ path, params }) =>
        path.endsWith("/sales/analytics/gst-report") &&
        params.gstRate === "18"
    )
  );
  assert.equal(scrollCalls.length, 0);

  const nextButton = container.querySelector('[aria-label="Next page"]');
  assert.ok(nextButton);
  await act(async () => {
    nextButton.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.ok(
    requests.some(
      ({ path, params }) =>
        path.endsWith("/sales/analytics/gst-report") && params.page === 2
    )
  );
  assert.equal(scrollCalls.length, 1);
  assert.deepEqual(scrollCalls[0][0], {
    top: 420,
    behavior: "smooth"
  });

  const previousButton = container.querySelector(
    '[aria-label="Previous page"]'
  );
  await act(async () => {
    previousButton.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.equal(scrollCalls.length, 2);
  assert.deepEqual(scrollCalls[1][0], {
    top: 420,
    behavior: "smooth"
  });

  const pageTwoButton = container.querySelector(
    '[aria-label="Go to page 2"]'
  );
  await act(async () => {
    pageTwoButton.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.equal(scrollCalls.length, 3);
  assert.deepEqual(scrollCalls[2][0], {
    top: 420,
    behavior: "smooth"
  });

  const expectedToday = new Date();
  const expectedDate = [
    expectedToday.getFullYear(),
    String(expectedToday.getMonth() + 1).padStart(2, "0"),
    String(expectedToday.getDate()).padStart(2, "0")
  ].join("-");
  const expectedWeekStart = new Date(expectedToday);
  expectedWeekStart.setDate(
    expectedWeekStart.getDate() - ((expectedWeekStart.getDay() + 6) % 7)
  );
  const expectedWeekDate = [
    expectedWeekStart.getFullYear(),
    String(expectedWeekStart.getMonth() + 1).padStart(2, "0"),
    String(expectedWeekStart.getDate()).padStart(2, "0")
  ].join("-");
  const weekButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent === "This Week"
  );
  await act(async () => {
    weekButton.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.ok(
    requests.some(
      ({ path, params }) =>
        path.endsWith("/sales/analytics/gst-report") &&
        params.dateFrom === expectedWeekDate &&
        params.dateTo === expectedDate
    )
  );

  const monthButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent === "This Month"
  );
  await act(async () => {
    monthButton.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.ok(
    requests.some(
      ({ path, params }) =>
        path.endsWith("/sales/analytics/gst-report") &&
        params.dateFrom === `${expectedToday.getFullYear()}-${String(expectedToday.getMonth() + 1).padStart(2, "0")}-01` &&
        params.dateTo === expectedDate
    )
  );

  const todayButton = [...container.querySelectorAll("button")].find(
    (button) => button.textContent === "Today"
  );
  await act(async () => {
    todayButton.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.ok(
    requests.some(
      ({ path, params }) =>
        path.endsWith("/sales/analytics/gst-report") &&
        params.dateFrom === expectedDate &&
        params.dateTo === expectedDate &&
        params.page === 1
    )
  );

  const clickedDownloads = [];
  const exportedBlobs = [];
  const originalCreateObjectURL = window.URL.createObjectURL;
  const originalRevokeObjectURL = window.URL.revokeObjectURL;
  const originalAnchorClick = window.HTMLAnchorElement.prototype.click;
  window.URL.createObjectURL = (blob) => {
    exportedBlobs.push(blob);
    return `blob:test-${exportedBlobs.length}`;
  };
  window.URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function click() {
    clickedDownloads.push({ href: this.href, download: this.download });
  };
  try {
    const excelButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent.includes("Excel (.xlsx)")
    );
    await act(async () => {
      excelButton.click();
      for (let attempt = 0; attempt < 30 && exportedBlobs.length === 0; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    });
    assert.ok(exportedBlobs[0], container.textContent);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await exportedBlobs[0].arrayBuffer());
    assert.deepEqual(workbook.worksheets.map((sheet) => sheet.name), [
      "Summary",
      "Customer Summary",
      "Transaction Details"
    ]);
    assert.match(workbook.getWorksheet("Summary").getCell("B2").value, /From \d{2}-\d{2}-\d{4} To \d{2}-\d{2}-\d{4}/);
    assert.equal(workbook.getWorksheet("Summary").getCell("B15").value, 48);
    assert.equal(
      workbook.getWorksheet("Customer Summary").getCell("C8").value,
      40
    );
    assert.equal(workbook.getWorksheet("Customer Summary").getCell("H8").value, 48);
    assert.equal(
      workbook.getWorksheet("Transaction Details").getCell("E7").value,
      "Riya Customer"
    );
    assert.equal(workbook.getWorksheet("Transaction Details").getCell("L7").value, 354);
    assert.equal(workbook.getWorksheet("Transaction Details").getCell("A8").value, "Return");
    assert.equal(workbook.getWorksheet("Transaction Details").getCell("L8").value, 40);
    assert.equal(workbook.getWorksheet("Transaction Details").views[0].ySplit, 6);
    assert.match(workbook.getWorksheet("Transaction Details").autoFilter, /A6:L8/);
    assert.equal(workbook.getWorksheet("Transaction Details").getCell("A6").font.bold, true);
    assert.match(
      workbook.getWorksheet("Transaction Details").getCell("G7").numFmt,
      /INR/
    );

    const pdfButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent.includes("Download PDF")
    );
    await act(async () => {
      pdfButton.click();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    assert.ok(
      requests.some(
        ({ path, params }) =>
          path.endsWith("/sales/analytics/gst-report/pdf") &&
          params.dateFrom === expectedDate &&
          params.dateTo === expectedDate &&
          params.gstRate === "18" &&
          params.page === 1
      )
    );
    assert.equal(clickedDownloads[0].download.endsWith(".xlsx"), true);
    assert.equal(clickedDownloads[1].download.endsWith(".pdf"), true);
  } finally {
    if (originalCreateObjectURL) {
      window.URL.createObjectURL = originalCreateObjectURL;
    } else {
      delete window.URL.createObjectURL;
    }
    if (originalRevokeObjectURL) {
      window.URL.revokeObjectURL = originalRevokeObjectURL;
    } else {
      delete window.URL.revokeObjectURL;
    }
    window.HTMLAnchorElement.prototype.click = originalAnchorClick;
  }
});

test("GST CSV export escapes spreadsheet formulas and uses saved report values", () => {
  const csv = createGstReportCsv(
    {
      summary: { totalGst: 18 },
      rateSummary: [],
      transactions: [
        {
          transactionType: "sale",
          reference: "=HYPERLINK(\"https://example.test\")",
          saleReference: "SALE-1",
          transactionDate: "2026-04-15T10:00:00.000Z",
          customerName: "Customer",
          taxableAmount: 100,
          taxBreakdown: [{ taxRate: 18 }],
          cgstAmount: 9,
          sgstAmount: 9,
          igstAmount: 0,
          taxTotal: 18,
          finalAmount: 118
        }
      ],
      pagination: { page: 1, totalPages: 1, total: 1 }
    },
    { dateFrom: "2026-04-01", dateTo: "2026-04-30", gstRate: 18 }
  );

  assert.match(csv, /'=\s*HYPERLINK/);
  assert.match(csv, /Customer/);
  assert.match(csv, /18%/);
  assert.match(csv, /118/);
});

test("Excel exports retain exact date filters for preset and custom ranges", async () => {
  const filters = [
    { dateFrom: "2026-12-14", dateTo: "2026-12-14" },
    { dateFrom: "2026-12-07", dateTo: "2026-12-13" },
    { dateFrom: "2026-12-01", dateTo: "2026-12-31" },
    { dateFrom: "2026-04-04", dateTo: "2026-04-24" }
  ];

  for (const range of filters) {
    const data = await createGstReportWorkbook(
      { summary: {}, rateSummary: [], transactions: [], pagination: {} },
      { ...range, generatedAt: new Date("2026-12-14T08:00:00.000Z") }
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(data);
    const expectedRange = `From ${range.dateFrom.slice(8, 10)}-${range.dateFrom.slice(5, 7)}-${range.dateFrom.slice(0, 4)} To ${range.dateTo.slice(8, 10)}-${range.dateTo.slice(5, 7)}-${range.dateTo.slice(0, 4)}`;
    for (const sheetName of [
      "Summary",
      "Customer Summary",
      "Transaction Details"
    ]) {
      assert.equal(workbook.getWorksheet(sheetName).getCell("B2").value, expectedRange);
    }
  }
});
