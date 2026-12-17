import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import ExcelJS from "exceljs";
import { createServer } from "vite";
import { createStockValuationWorkbook } from "../src/utils/stockValuationExcel.js";
import { withRealtimeTestProvider } from "./helpers/realtimeTestProvider.js";

const reportFixture = {
  summary: {
    totalProducts: 2,
    activeProducts: 2,
    lowStockProducts: 1,
    totalStockQuantity: 26,
    totalStockValuation: 360,
    nearExpiryStockValue: 80,
    expiredStockValue: 40,
    unvaluedStockQuantity: 3
  },
  products: [
    {
      _id: "product-1",
      name: "Rice",
      sku: "RICE-001",
      barcode: "12345678",
      categoryName: "Grocery",
      availableStockQuantity: 10,
      purchaseCostPerUnit: 20,
      totalStockValuation: 320,
      sellingPrice: 25,
      potentialSellingValue: 250,
      stockStatus: "in_stock",
      costSource: "batch_snapshots",
      unvaluedStockQuantity: 3,
      quantitySource: "inventory_batches"
    },
    {
      _id: "product-2",
      name: "Tea",
      sku: "TEA-002",
      barcode: "87654321",
      categoryName: "Beverages",
      availableStockQuantity: 8,
      purchaseCostPerUnit: 5,
      totalStockValuation: 40,
      sellingPrice: 8,
      potentialSellingValue: 64,
      stockStatus: "in_stock",
      costSource: "product_cost",
      unvaluedStockQuantity: 0,
      quantitySource: "product_total_stock"
    }
  ],
  batches: [
    {
      _id: "batch-1",
      productName: "Rice",
      sku: "RICE-001",
      barcode: "12345678",
      categoryName: "Grocery",
      batchNo: "=FORMULA",
      remainingQuantity: 4,
      purchaseCostPerUnit: 20,
      batchValue: 80,
      expiryDate: "2026-04-25T00:00:00.000Z",
      status: "near_expiry",
      costMissing: false
    },
    {
      _id: "batch-2",
      productName: "Rice",
      sku: "RICE-001",
      categoryName: "Grocery",
      batchNo: "BATCH-2",
      remainingQuantity: 3,
      purchaseCostPerUnit: null,
      batchValue: null,
      expiryDate: null,
      status: "active",
      costMissing: true
    }
  ],
  filters: {
    search: "Rice",
    categoryId: "category-1",
    categoryName: "Grocery",
    productId: "",
    stockStatus: "low_stock",
    batchStatus: "near_expiry"
  },
  expiryAlertDays: 30,
  generatedAt: "2026-04-01T12:00:00.000Z",
  pagination: {
    products: { page: 1, limit: 20, total: 21, totalPages: 2 },
    batches: { page: 1, limit: 20, total: 31, totalPages: 2 }
  }
};

let dom;
let vite;
let React;
let act;
let createRoot;
let StockValuationPage;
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
  dom.window.scrollTo = () => {};
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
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
  ({ StockValuationPage } = await vite.ssrLoadModule(
    "/src/pages/inventory/StockValuationPage.jsx"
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

test("stock valuation workbook includes filtered summary, products, batches, and missing-cost details", async () => {
  const buffer = await createStockValuationWorkbook(reportFixture);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  assert.deepEqual(workbook.worksheets.map((sheet) => sheet.name), [
    "Summary",
    "Product Valuation",
    "Batch Details",
    "Exceptions"
  ]);
  assert.equal(workbook.getWorksheet("Summary").getCell("B2").value.toISOString(), "2026-04-01T00:00:00.000Z");
  assert.equal(workbook.getWorksheet("Summary").getCell("B3").value.toISOString(), "2026-04-01T12:00:00.000Z");
  assert.equal(workbook.getWorksheet("Summary").getCell("B8").value, 360);
  assert.equal(workbook.getWorksheet("Summary").getCell("B9").value, 26);
  assert.equal(workbook.getWorksheet("Summary").getCell("B11").value, 31);
  assert.equal(workbook.getWorksheet("Summary").getCell("B14").value, 80);
  assert.equal(workbook.getWorksheet("Summary").getCell("B16").value, 3);
  assert.equal(workbook.getWorksheet("Summary").getCell("B17").value, 40);
  assert.equal(workbook.getWorksheet("Summary").getCell("B18").value, 1);
  assert.match(workbook.getWorksheet("Summary").getCell("B4").value, /Grocery/);
  assert.equal(workbook.getWorksheet("Product Valuation").getCell("G7").value, 320);
  assert.equal(workbook.getWorksheet("Product Valuation").getCell("H8").value, "Product cost fallback");
  assert.equal(workbook.getWorksheet("Product Valuation").views[0].ySplit, 6);
  assert.match(workbook.getWorksheet("Product Valuation").autoFilter, /A6:I8/);
  assert.equal(workbook.getWorksheet("Batch Details").getCell("E7").value, "'=FORMULA");
  assert.equal(workbook.getWorksheet("Batch Details").getCell("H8").value, null);
  assert.equal(workbook.getWorksheet("Batch Details").getCell("J7").value, "Near Expiry");
  assert.equal(workbook.getWorksheet("Exceptions").getCell("A7").value, "Missing / invalid purchase cost");
  assert.equal(workbook.getWorksheet("Exceptions").getCell("A8").value, "Fallback valuation");
  assert.equal(workbook.getWorksheet("Exceptions").getCell("G8").value, 40);
});

test("stock valuation workbook retains all supplied rows on product, batch, and exception sheets", async () => {
  const products = [
    ...Array.from({ length: 125 }, (_, index) => ({
    ...reportFixture.products[0],
    _id: `product-${index}`,
    name: `Product ${index}`
    })),
    reportFixture.products[1]
  ];
  const batches = Array.from({ length: 140 }, (_, index) => ({
    ...reportFixture.batches[0],
    _id: `batch-${index}`,
    batchNo: `BATCH-${index}`,
    costMissing: true,
    purchaseCostPerUnit: null,
    batchValue: null
  }));
  const report = {
    ...reportFixture,
    products,
    batches,
    pagination: {
      products: { total: products.length },
      batches: { total: batches.length }
    }
  };
  const buffer = await createStockValuationWorkbook(report);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  assert.equal(workbook.getWorksheet("Product Valuation").rowCount, products.length + 6);
  assert.equal(workbook.getWorksheet("Batch Details").rowCount, batches.length + 6);
  assert.equal(workbook.getWorksheet("Exceptions").rowCount, batches.length + 7);
});

test("stock valuation page applies filters, paginates both tables, and exports all filtered rows", async (t) => {
  const requests = [];
  const scrollCalls = [];
  const originalScrollTo = window.scrollTo;
  const originalGetBoundingClientRect =
    window.HTMLElement.prototype.getBoundingClientRect;
  window.scrollTo = (...args) => scrollCalls.push(args);
  window.HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
    const targetTops = {
      "valuation-products": 240,
      "valuation-batches": 680
    };
    const top = targetTops[this.dataset?.paginationContent];
    if (top !== undefined) {
      return {
        top,
        bottom: top + 300,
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
    if (path.endsWith("/categories")) {
      return response(config, {
        categories: [{ _id: "category-1", name: "Grocery" }]
      });
    }
    if (path.endsWith("/inventory/valuation/pdf")) {
      return {
        data: new window.Blob(["%PDF-test"], { type: "application/pdf" }),
        status: 200,
        statusText: "OK",
        headers: {},
        config
      };
    }
    if (path.endsWith("/inventory/valuation")) {
      return response(config, {
        ...reportFixture,
        pagination: {
          products: {
            ...reportFixture.pagination.products,
            page: Number(config.params.productPage || 1)
          },
          batches: {
            ...reportFixture.pagination.batches,
            page: Number(config.params.batchPage || 1)
          }
        }
      });
    }
    throw new Error(`Unexpected request: ${path}`);
  };

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      withRealtimeTestProvider(
        React,
        RealtimeContext,
        React.createElement(StockValuationPage)
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
  assert.equal(scrollCalls.length, 0);

  assert.match(container.textContent, /Stock Valuation Report/);
  assert.match(container.textContent, /Expired stock value/);
  assert.match(container.textContent, /Cost missing for 3 units/);
  assert.match(container.textContent, /BATCH-2/);

  const search = container.querySelector(
    'input[aria-label="Product, SKU, barcode, or batch search"]'
  );
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(
      search,
      "Rice"
    );
    search.dispatchEvent(new window.Event("input", { bubbles: true }));
    search.dispatchEvent(new window.Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.ok(
    requests.some(
      ({ path, params }) =>
        path.endsWith("/inventory/valuation") && params.search === "Rice"
    )
  );

  const category = container.querySelector('select[aria-label="Category"]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set.call(
      category,
      "category-1"
    );
    category.dispatchEvent(new window.Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  const batchStatus = container.querySelector('select[aria-label="Batch status"]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set.call(
      batchStatus,
      "near_expiry"
    );
    batchStatus.dispatchEvent(new window.Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.ok(
    requests.some(
      ({ path, params }) =>
        path.endsWith("/inventory/valuation") &&
        params.categoryId === "category-1" &&
        params.batchStatus === "near_expiry"
    )
  );

  const stockStatus = container.querySelector('select[aria-label="Stock status"]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set.call(
      stockStatus,
      "low_stock"
    );
    stockStatus.dispatchEvent(new window.Event("change", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.ok(
    requests.some(
      ({ path, params }) =>
        path.endsWith("/inventory/valuation") && params.stockStatus === "low_stock"
    )
  );
  assert.equal(scrollCalls.length, 0);

  const getProductSection = () => container.querySelector(
    '[data-pagination-content="valuation-products"]'
  );
  const productNext = getProductSection().querySelector(
    '[aria-label="Next page"]'
  );
  await act(async () => {
    productNext.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.ok(
    requests.some(
      ({ path, params }) =>
        path.endsWith("/inventory/valuation") && params.productPage === 2
    )
  );
  assert.equal(scrollCalls.length, 1);
  assert.deepEqual(scrollCalls[0][0], {
    top: 240,
    behavior: "smooth"
  });
  const productPrevious = getProductSection().querySelector(
    '[aria-label="Previous page"]'
  );
  await act(async () => {
    productPrevious.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.equal(scrollCalls.length, 2);
  assert.deepEqual(scrollCalls[1][0], {
    top: 240,
    behavior: "smooth"
  });
  const productPageTwo = getProductSection().querySelector(
    '[aria-label="Go to page 2"]'
  );
  await act(async () => {
    productPageTwo.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.equal(scrollCalls.length, 3);
  assert.deepEqual(scrollCalls[2][0], {
    top: 240,
    behavior: "smooth"
  });

  const getBatchSection = () => container.querySelector(
    '[data-pagination-content="valuation-batches"]'
  );
  const batchNext = getBatchSection().querySelector(
    '[aria-label="Next page"]'
  );
  await act(async () => {
    batchNext.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.ok(
    requests.some(
    ({ path, params }) =>
      path.endsWith("/inventory/valuation") && params.batchPage === 2
    )
  );
  assert.equal(scrollCalls.length, 4);
  assert.deepEqual(scrollCalls[3][0], {
    top: 680,
    behavior: "smooth"
  });
  const batchPrevious = getBatchSection().querySelector(
    '[aria-label="Previous page"]'
  );
  await act(async () => {
    batchPrevious.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.equal(scrollCalls.length, 5);
  assert.deepEqual(scrollCalls[4][0], {
    top: 680,
    behavior: "smooth"
  });
  const batchPageTwo = getBatchSection().querySelector(
    '[aria-label="Go to page 2"]'
  );
  await act(async () => {
    batchPageTwo.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
  assert.equal(scrollCalls.length, 6);
  assert.deepEqual(scrollCalls[5][0], {
    top: 680,
    behavior: "smooth"
  });

  const downloads = [];
  const originalCreateObjectURL = window.URL.createObjectURL;
  const originalRevokeObjectURL = window.URL.revokeObjectURL;
  const originalAnchorClick = window.HTMLAnchorElement.prototype.click;
  window.URL.createObjectURL = () => "blob:stock-valuation";
  window.URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function click() {
    downloads.push(this.download);
  };
  try {
    const excelButton = [...container.querySelectorAll("button")].find((button) =>
      button.textContent.includes("Excel (.xlsx)")
    );
    await act(async () => excelButton.click());
    const deadline = Date.now() + 5000;
    while (excelButton.disabled && Date.now() < deadline) {
      await act(
        async () =>
          new Promise((resolve) => setTimeout(resolve, 25))
      );
    }
    assert.equal(excelButton.disabled, false);
    assert.ok(
      requests.some(
        ({ path, params }) =>
          path.endsWith("/inventory/valuation") &&
          params.exportAll === "true" &&
          params.categoryId === "category-1" &&
          params.batchStatus === "near_expiry"
      )
    );

    const pdfButton = [...container.querySelectorAll("button")].find((button) =>
      button.textContent.includes("PDF")
    );
    await act(async () => {
      pdfButton.click();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    assert.ok(
      requests.some(({ path, params }) =>
        path.endsWith("/inventory/valuation/pdf") &&
        params.categoryId === "category-1" &&
        params.batchStatus === "near_expiry"
      )
    );
    assert.ok(downloads.some((filename) => filename.endsWith(".xlsx")));
    assert.ok(downloads.some((filename) => filename.endsWith(".pdf")));

    const clearButton = [...container.querySelectorAll("button")].find((button) =>
      button.textContent.includes("Clear filters")
    );
    await act(async () => {
      clearButton.click();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    assert.ok(
      requests.some(
        ({ path, params }) =>
          path.endsWith("/inventory/valuation") &&
          params.categoryId === "" &&
          params.batchStatus === "all" &&
          params.stockStatus === "all" &&
          params.search === ""
      )
    );
  } finally {
    if (originalCreateObjectURL) window.URL.createObjectURL = originalCreateObjectURL;
    else delete window.URL.createObjectURL;
    if (originalRevokeObjectURL) window.URL.revokeObjectURL = originalRevokeObjectURL;
    else delete window.URL.revokeObjectURL;
    window.HTMLAnchorElement.prototype.click = originalAnchorClick;
  }
});
