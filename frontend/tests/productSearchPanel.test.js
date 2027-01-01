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
let Modal;
let ProductSearchPanel;
let axiosClient;
let getProducts;
let root;
let container;
let originalGlobals;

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
  ({ Modal } = await vite.ssrLoadModule("/src/components/common/Modal.jsx"));
  ({ ProductSearchPanel } = await vite.ssrLoadModule(
    "/src/components/pos/ProductSearchPanel.jsx"
  ));
  ({ getProducts } = await vite.ssrLoadModule("/src/api/product.api.js"));
  ({ axiosClient } = await vite.ssrLoadModule("/src/api/axiosClient.js"));

  container = document.createElement("div");
  document.body.append(container);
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

test("product list API forwards abort signals and retains query params", async () => {
  const originalGet = axiosClient.get;
  const controller = new AbortController();
  let request;
  axiosClient.get = (...args) => {
    request = args;
    return Promise.resolve({ products: [] });
  };

  try {
    await getProducts(
      { search: "milk", page: 2, view: "pos" },
      { signal: controller.signal },
    );

    assert.equal(request[0], "/products");
    assert.deepEqual(request[1].params, {
      search: "milk",
      page: 2,
      view: "pos",
    });
    assert.equal(request[1].signal, controller.signal);
  } finally {
    axiosClient.get = originalGet;
  }
});

test("product search keeps equal card sizing and preserves search/add interactions", async () => {
  const products = [
    {
      _id: "000000000000000000000001",
      name: "Tea",
      sku: "TEA-01",
      barcode: "123456789",
      imageUrl: "/tea.png",
      sellingPrice: 12.5,
      gstRate: 5,
      availableStock: 8,
      unit: "pcs"
    },
    {
      _id: "000000000000000000000002",
      name: "A very long product name that should remain constrained to a fixed two-line title area in the product card",
      sku: "LONG-NAME-02",
      barcode: "",
      imageUrl: "/product.png",
      sellingPrice: 49,
      gstRate: 12,
      availableStock: 0,
      unit: "box"
    }
  ];
  const addedProducts = [];
  function SearchHarness() {
    const [search, setSearch] = React.useState("");
    return React.createElement(
      "div",
      { "data-pagination-scope": "product-search-test" },
      React.createElement(
        Modal,
        {
          isOpen: true,
          onClose: () => {},
          title: "Find Products",
          maxWidth: "max-w-6xl",
          centered: true,
          dialogClassName: "flex flex-col"
        },
        React.createElement(ProductSearchPanel, {
          className: "h-[calc(90dvh-8rem)] max-h-[46rem]",
          search,
          onSearchChange: setSearch,
          page: 1,
          pagination: { page: 1, totalPages: 1, total: products.length },
          onPageChange: () => {},
          products,
          cartItems: [],
          loading: false,
          error: "",
          onRetry: () => {},
          onAdd: (product) => addedProducts.push(product),
          categories: [],
          categoryFilter: "",
          onCategoryChange: () => {}
        })
      )
    );
  }

  await act(async () => root.render(React.createElement(SearchHarness)));

  const dialog = container.querySelector('[role="dialog"]');
  assert.ok(dialog.className.includes("overflow-hidden"));
  assert.ok(dialog.className.includes("min-w-0"));
  assert.ok(dialog.className.includes("flex-col"));
  assert.ok(dialog.parentElement.className.includes("items-center"));
  const results = container.querySelector('[data-pagination-content="pos-products"]');
  assert.ok(results.className.includes("flex-1"));
  assert.ok(results.className.includes("touch-pan-y"));
  assert.ok(results.className.includes("overflow-y-auto"));
  assert.ok(results.className.includes("[-webkit-overflow-scrolling:touch]"));
  assert.ok(!results.className.includes("scroll-smooth"));

  const cards = [...container.querySelectorAll("article")];
  assert.equal(cards.length, 2);
  for (const card of cards) {
    assert.ok(card.className.includes("h-56"));
    const name = card.querySelector("h3");
    assert.ok(name.className.includes("h-10"));
    assert.ok(name.className.includes("line-clamp-2"));
    const image = card.querySelector("img");
    assert.ok(image.className.includes("h-13"));
    assert.ok(image.className.includes("w-13"));
    assert.ok(image.className.includes("object-contain"));
  }
  assert.match(cards[1].querySelector("h3").textContent, /very long product name/);
  assert.equal(cards[1].querySelector("button").disabled, true);

  const searchInput = container.querySelector("#posProductSearch");
  const valueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value"
  ).set;
  for (const search of ["tea", "teabags"]) {
    await act(async () => {
      valueSetter.call(searchInput, search);
      searchInput.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
    assert.equal(searchInput.value, search);
  }

  await act(async () => cards[0].querySelector("button").click());
  assert.deepEqual(addedProducts, [products[0]]);
});

test("loading and empty results stay within the fixed scroll area", async () => {
  await act(async () => root.unmount());
  root = createRoot(container);
  const props = {
    search: "missing",
    onSearchChange: () => {},
    page: 1,
    pagination: null,
    onPageChange: () => {},
    products: [],
    cartItems: [],
    error: "",
    onRetry: () => {},
    onAdd: () => {},
    categories: [],
    categoryFilter: "",
    onCategoryChange: () => {}
  };

  await act(async () =>
    root.render(
      React.createElement(ProductSearchPanel, { ...props, loading: true })
    )
  );
  let results = container.querySelector('[data-pagination-content="pos-products"]');
  assert.ok(results.className.includes("flex-1"));
  assert.ok(results.className.includes("overflow-y-auto"));
  assert.match(container.textContent, /Loading products/);

  await act(async () => root.unmount());
  root = createRoot(container);
  await act(async () =>
    root.render(
      React.createElement(ProductSearchPanel, { ...props, loading: false })
    )
  );
  results = container.querySelector('[data-pagination-content="pos-products"]');
  assert.ok(results.className.includes("flex-1"));
  assert.ok(results.className.includes("overflow-y-auto"));
  assert.match(container.textContent, /No matching products/);
});
