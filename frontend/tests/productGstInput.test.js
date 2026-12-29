import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

let dom;
let vite;
let React;
let act;
let createRoot;
let ProductFormModal;
let root;
let container;
let originalGlobals;

const setInputValue = async (input, value) => {
  const view = input.ownerDocument.defaultView;
  const setter = Object.getOwnPropertyDescriptor(
    view.HTMLInputElement.prototype,
    "value"
  ).set;

  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new view.Event("input", { bubbles: true }));
    input.dispatchEvent(new view.Event("change", { bubbles: true }));
  });
};

const renderProductForm = async (onSubmit, initialProduct = null) => {
  await act(async () => {
    root.render(
      React.createElement(ProductFormModal, {
        isOpen: true,
        onClose: () => {},
        onSubmit,
        categories: [{ _id: "category-1", name: "Dairy", isActive: true }],
        initialProduct
      })
    );
  });
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost/",
    pretendToBeVisual: true
  });
  originalGlobals = {
    window: globalThis.window,
    document: globalThis.document,
    navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
    HTMLElement: globalThis.HTMLElement,
    Element: globalThis.Element,
    SVGElement: globalThis.SVGElement,
    MutationObserver: globalThis.MutationObserver,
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
  ({ ProductFormModal } = await vite.ssrLoadModule(
    "/src/components/products/ProductFormModal.jsx"
  ));

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  container.replaceChildren();
  root = createRoot(container);
});

after(async () => {
  if (root) await act(async () => root.unmount());
  if (vite) await vite.close();
  dom?.window.close();

  for (const key of [
    "window",
    "document",
    "HTMLElement",
    "Element",
    "SVGElement",
    "MutationObserver",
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

test("product GST input starts blank and blocks empty or unsupported rates", async () => {
  const submitted = [];
  await renderProductForm(async (payload) => submitted.push(payload));

  const gstInput = container.querySelector("#productGstRate");
  assert.equal(gstInput.type, "number");
  assert.equal(gstInput.placeholder, "Enter GST (%)");
  assert.equal(gstInput.value, "");

  await setInputValue(container.querySelector("#productName"), "Test Milk");
  await setInputValue(container.querySelector("#productSku"), "TEST-001");
  await setInputValue(container.querySelector("#productCostPrice"), "5");
  await setInputValue(container.querySelector("#productSellingPrice"), "8");
  const submitButton = container.querySelector('button[type="submit"]');

  await act(async () => submitButton.click());
  assert.equal(submitted.length, 0);
  assert.equal(gstInput.getAttribute("aria-invalid"), "true");

  await setInputValue(gstInput, "7");
  await act(async () => submitButton.click());
  assert.equal(submitted.length, 0);
  assert.match(container.textContent, /GST rate must be 0, 5, 12, 18, or 28/);

  await setInputValue(gstInput, "18");
  await act(async () => submitButton.click());
  assert.equal(submitted.length, 1);
  assert.equal(submitted[0].gstRate, 18);
});

test("editing a product shows its saved GST rate", async () => {
  await renderProductForm(async () => {}, {
    _id: "product-1",
    name: "Saved Product",
    sku: "SAVED-001",
    categoryId: "category-1",
    costPrice: 10,
    sellingPrice: 15,
    gstRate: 12,
    minStockLevel: 4
  });

  assert.equal(container.querySelector("#productGstRate").value, "12");
});
