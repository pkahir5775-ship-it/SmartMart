import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { withRealtimeTestProvider } from "./helpers/realtimeTestProvider.js";

const saleId = "000000000000000000000001";
const batchId = "000000000000000000000002";
const productId = "000000000000000000000003";

let dom;
let vite;
let React;
let act;
let createRoot;
let MemoryRouter;
let NewSalesReturnPage;
let RealtimeContext;
let axiosClient;
let originalAdapter;
let root;
let container;
let submittedPayload;
let originalNavigatorDescriptor;

const sale = {
  _id: saleId,
  saleNumber: "SALE-TEST-1",
  saleDate: "2026-12-10T00:00:00.000Z",
  totalAmount: 30,
  items: [
    {
      productId,
      productName: "Test Item",
      sku: "TEST-1",
      unit: "each",
      quantity: 3,
      returnedQuantity: 0,
      unitSellingPrice: 10,
      lineSubtotal: 30,
      lineDiscount: 0,
      taxableAmount: 30,
      taxRate: 0,
      taxBreakdown: {
        taxType: "unconfigured",
        cgstAmount: null,
        sgstAmount: null,
        igstAmount: null,
        totalTax: 0
      },
      lineTotal: 30,
      returnBatchOptions: [
        {
          _id: batchId,
          batchNo: "BATCH-1",
          quantity: 4,
          expiryDate: null
        }
      ],
      defaultReturnBatchId: batchId
    }
  ]
};

const response = (config, data, status = 200) => ({
  data,
  status,
  statusText: status === 201 ? "Created" : "OK",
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
  const reactModule = await import("react");
  React = reactModule.default;
  act = reactModule.act;
  ({ createRoot } = await import("react-dom/client"));
  ({ MemoryRouter } = await import("react-router-dom"));
  ({ NewSalesReturnPage } = await vite.ssrLoadModule(
    "/src/pages/sales/NewSalesReturnPage.jsx"
  ));
  ({ RealtimeContext } = await vite.ssrLoadModule(
    "/src/providers/RealtimeContext.js"
  ));
  ({ axiosClient } = await vite.ssrLoadModule("/src/api/axiosClient.js"));
  originalAdapter = axiosClient.defaults.adapter;
});

after(async () => {
  if (root) {
    await act(async () => root.unmount());
  }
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

test("typing Return Qty submits the entered quantity in the sales-return payload", async () => {
  submittedPayload = null;
  axiosClient.defaults.adapter = async (config) => {
    const url = new URL(config.url, config.baseURL).pathname;
    if (url.endsWith("/sales-returns/sale")) {
      return response(config, {
        statusCode: 200,
        data: { sale, previousReturns: [] },
        message: "Returnable sale details retrieved"
      });
    }
    if (url.endsWith("/sales-returns") && config.method === "post") {
      submittedPayload =
        typeof config.data === "string" ? JSON.parse(config.data) : config.data;
      return response(
        config,
        {
          statusCode: 201,
          data: { salesReturn: { returnNumber: "RETURN-TEST-1" } },
          message: "Sales return recorded"
        },
        201
      );
    }
    throw new Error(`Unexpected API request: ${config.method} ${url}`);
  };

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
          { initialEntries: [`/returns/new?saleId=${saleId}`] },
          React.createElement(NewSalesReturnPage)
        )
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  const quantityInput = container.querySelector(
    'input[aria-label="Return quantity for Test Item"]'
  );
  assert.ok(quantityInput, "the rendered Return Qty input should exist");
  assert.equal(quantityInput.disabled, false);
  assert.equal(quantityInput.readOnly, false);

  await act(async () => {
    quantityInput.focus();
    Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    ).set.call(quantityInput, "2");
    quantityInput.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  assert.equal(quantityInput.value, "2");

  const submitButton = [...container.querySelectorAll("button")].find((button) =>
    button.textContent.includes("Record return")
  );
  assert.ok(submitButton);
  assert.equal(submitButton.disabled, false);

  await act(async () => {
    submitButton.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  assert.deepEqual(submittedPayload, {
    saleId,
    items: [{ saleItemIndex: 0, quantity: 2, batchId }],
    reason: ""
  });
});

test("returnability from the sale response controls editable quantities and blocks invalid or duplicate submissions", async () => {
  const returnableSale = {
    ...sale,
    items: [
      {
        ...sale.items[0],
        productName: "Fully Returned Item",
        quantity: 1,
        returnedQuantity: 1,
        remainingReturnableQuantity: 0,
        returnBatchOptions: [{ ...sale.items[0].returnBatchOptions[0] }],
        defaultReturnBatchId: batchId
      },
      {
        ...sale.items[0],
        productName: "Never Returned Item",
        quantity: 1,
        returnedQuantity: 0,
        remainingReturnableQuantity: 1,
        returnBatchOptions: [{ ...sale.items[0].returnBatchOptions[0], _id: "000000000000000000000004" }],
        defaultReturnBatchId: "000000000000000000000004"
      },
      {
        ...sale.items[0],
        productName: "Partially Returned Item",
        quantity: 3,
        returnedQuantity: 1,
        remainingReturnableQuantity: 2,
        returnBatchOptions: [{ ...sale.items[0].returnBatchOptions[0], _id: "000000000000000000000005" }],
        defaultReturnBatchId: "000000000000000000000005"
      }
    ]
  };
  const previousReturns = [
    {
      _id: "000000000000000000000006",
      returnNumber: "RETURN-TEST-1",
      returnDate: "2026-12-10T00:00:00.000Z",
      refundAmount: 10,
      refundStatus: "pending",
      items: [{ productName: "Fully Returned Item", quantity: 1, stockStatus: "restocked" }]
    },
    {
      _id: "000000000000000000000007",
      returnNumber: "RETURN-TEST-2",
      returnDate: "2026-12-10T00:00:00.000Z",
      refundAmount: 10,
      refundStatus: "pending",
      items: [{ productName: "Partially Returned Item", quantity: 1, stockStatus: "restocked" }]
    }
  ];
  let postCount = 0;
  let resolvePost;
  axiosClient.defaults.adapter = async (config) => {
    const url = new URL(config.url, config.baseURL).pathname;
    if (url.endsWith("/sales-returns/sale")) {
      return response(config, { statusCode: 200, data: { sale: returnableSale, previousReturns } });
    }
    if (url.endsWith("/sales-returns") && config.method === "post") {
      postCount += 1;
      submittedPayload =
        typeof config.data === "string" ? JSON.parse(config.data) : config.data;
      return new Promise((resolve) => {
        resolvePost = () =>
          resolve(response(
            config,
            { statusCode: 201, data: { salesReturn: { returnNumber: "RETURN-TEST-3" } } },
            201
          ));
      });
    }
    throw new Error(`Unexpected API request: ${config.method} ${url}`);
  };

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
          { initialEntries: [`/returns/new?saleId=${saleId}`] },
          React.createElement(NewSalesReturnPage)
        )
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  const fullInput = container.querySelector(
    'input[aria-label="Return quantity for Fully Returned Item"]'
  );
  const neverInput = container.querySelector(
    'input[aria-label="Return quantity for Never Returned Item"]'
  );
  const partialInput = container.querySelector(
    'input[aria-label="Return quantity for Partially Returned Item"]'
  );
  assert.equal(fullInput.disabled, true);
  assert.equal(fullInput.max, "0");
  assert.equal(neverInput.disabled, false);
  assert.equal(neverInput.max, "1");
  assert.equal(partialInput.disabled, false);
  assert.equal(partialInput.max, "2");
  assert.match(container.textContent, /Fully Returned Item × 1/);
  assert.match(container.textContent, /Partially Returned Item × 1/);

  const setInputValue = async (input, value) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value"
      ).set.call(input, value);
      input.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
    assert.equal(input.value, value);
  };
  await setInputValue(neverInput, "2");
  const submitButton = [...container.querySelectorAll("button")].find((button) =>
    button.textContent.includes("Record return")
  );
  assert.equal(submitButton.disabled, true, "over-remaining quantity must block submission");
  assert.equal(postCount, 0);

  await setInputValue(neverInput, "1");
  await setInputValue(partialInput, "2");
  assert.equal(submitButton.disabled, false);
  await act(async () => {
    submitButton.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  assert.equal(submitButton.disabled, true, "submission must disable the button while pending");
  await act(async () => {
    submitButton.click();
  });
  assert.equal(postCount, 1, "a second click must not send another request");
  assert.deepEqual(submittedPayload, {
    saleId,
    items: [
      { saleItemIndex: 1, quantity: 1, batchId: "000000000000000000000004" },
      { saleItemIndex: 2, quantity: 2, batchId: "000000000000000000000005" }
    ],
    reason: ""
  });

  await act(async () => {
    resolvePost();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});
