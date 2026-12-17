import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import { withRealtimeTestProvider } from "./helpers/realtimeTestProvider.js";

let dom;
let vite;
let React;
let act;
let createRoot;
let SupplierPaymentsPage;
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
  ({ SupplierPaymentsPage } = await vite.ssrLoadModule(
    "/src/pages/suppliers/SupplierPaymentsPage.jsx"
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

test("supplier payments records a partial payment and sends an idempotency key", async () => {
  const supplierId = "000000000000000000000001";
  const purchaseOrderId = "000000000000000000000002";
  let submittedPayload;
  let submittedKey;
  axiosClient.defaults.adapter = async (config) => {
    const path = new URL(config.url, config.baseURL).pathname;
    if (path.endsWith("/suppliers")) {
      return response(config, {
        suppliers: [
          { _id: supplierId, name: "Fresh Produce Ltd", isActive: true }
        ]
      });
    }
    if (path.endsWith("/supplier-payments/overview")) {
      return response(config, {
        supplierSummaries: [
          {
            supplierId,
            supplierName: "Fresh Produce Ltd",
            totalPurchaseAmount: 100,
            totalPaidAmount: 25,
            outstandingBalance: 75
          }
        ],
        bills: [
          {
            _id: purchaseOrderId,
            poNumber: "PO-20261201-0001",
            supplierId: { _id: supplierId, name: "Fresh Produce Ltd" },
            orderDate: "2026-12-01T00:00:00.000Z",
            totalAmount: 100,
            paidAmount: 25,
            outstandingBalance: 75,
            paymentStatus: "partial"
          }
        ],
        pagination: { page: 1, limit: 12, total: 1, totalPages: 1 }
      });
    }
    if (path.endsWith("/supplier-payments/history")) {
      return response(config, {
        payments: [],
        pagination: { page: 1, limit: 12, total: 0, totalPages: 1 }
      });
    }
    if (path.endsWith("/supplier-payments") && config.method === "post") {
      submittedPayload = JSON.parse(config.data);
      submittedKey =
        config.headers.get?.("Idempotency-Key") ||
        config.headers["Idempotency-Key"];
      return response(config, {
        payment: {
          _id: "000000000000000000000003",
          amount: submittedPayload.amount
        },
        idempotentReplay: false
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
        React.createElement(
          MemoryRouter,
          null,
          React.createElement(SupplierPaymentsPage)
        )
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 40));
  });

  assert.match(container.textContent, /Fresh Produce Ltd/);
  assert.match(container.textContent, /Outstanding purchase bills/);
  const openButton = [...container.querySelectorAll("button")].find((button) =>
    button.textContent.includes("Record payment")
  );
  assert.ok(openButton);
  await act(async () => openButton.click());

  const amountInput = container.querySelector('input[aria-label="Payment amount"]');
  assert.ok(amountInput);
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    ).set.call(amountInput, "75.01");
    amountInput.dispatchEvent(new window.Event("input", { bubbles: true }));
  });

  const submitButton = [...container.querySelectorAll("form button")].find(
    (button) => button.textContent.includes("Record payment")
  );
  assert.ok(submitButton);
  await act(async () => {
    submitButton.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  assert.equal(submittedPayload, undefined);
  assert.equal(amountInput.validity.rangeOverflow, true);

  await act(async () => {
    Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    ).set.call(amountInput, "25.50");
    amountInput.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  assert.equal(amountInput.value, "25.50");
  await act(async () => {
    submitButton.click();
    await new Promise((resolve) => setTimeout(resolve, 40));
  });

  assert.deepEqual(submittedPayload, {
    purchaseOrderId,
    amount: 25.5,
    paymentDate: submittedPayload.paymentDate,
    reference: "",
    notes: ""
  });
  assert.match(submittedPayload.paymentDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(submittedKey, /^[A-Za-z0-9._:-]{8,128}$/);
  assert.match(container.textContent, /payment recorded for PO-20261201-0001/i);
});
