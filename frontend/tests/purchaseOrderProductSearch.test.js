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
let PurchaseOrderFormModal;
let axiosClient;
let root;
let container;
let originalGlobals;

const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const setInputValue = async (input, value) => {
  const view = input.ownerDocument.defaultView;
  const setter = Object.getOwnPropertyDescriptor(
    view.HTMLInputElement.prototype,
    "value"
  ).set;

  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new view.Event("input", { bubbles: true }));
    input.dispatchEvent(new view.Event("change", { bubbles: true }));
  });
};

const waitForDebouncedSearch = () =>
  act(async () => {
    await wait(340);
  });

const waitForSearchExit = () =>
  act(async () => {
    await wait(450);
  });

const getCurrentSearchInput = () =>
  [...container.querySelectorAll("#poProductSearch")].at(-1) || null;

const getCurrentSearchResults = () =>
  [...container.querySelectorAll('[aria-label="Product search results"]')].at(
    -1
  ) || null;

const isProductSearchClosed = () =>
  ![...container.querySelectorAll("button")].some((button) =>
    button.textContent.includes("Close Product Search")
  );

const renderPurchaseOrderForm = async (
  onSubmit = async () => {},
  { products = [], initialPo = null } = {}
) => {
  await act(async () => {
    root.render(
      React.createElement(PurchaseOrderFormModal, {
        isOpen: true,
        onClose: () => {},
        onSubmit,
        suppliers: [
          {
            _id: "supplier-1",
            name: "Test Supplier",
            companyName: "Test Supplies",
            isActive: true
          }
        ],
        products,
        initialPo
      })
    );
  });
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost/",
    pretendToBeVisual: true
  });
  dom.window.matchMedia = (media) => ({
    matches: media === "(prefers-reduced-motion: reduce)",
    media,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false;
    }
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
  ({ PurchaseOrderFormModal } = await vite.ssrLoadModule(
    "/src/components/purchases/PurchaseOrderFormModal.jsx"
  ));
  ({ axiosClient } = await vite.ssrLoadModule("/src/api/axiosClient.js"));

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

test("purchase-order search starts with no items and preserves lines through repeated product adds", async () => {
  const originalGet = axiosClient.get;
  const products = [
    {
      _id: "product-milk",
      name: "Organic Milk 1L",
      sku: "MILK-001",
      barcode: "SM000001",
      totalStock: 24,
      costPrice: 21.5,
      gstRate: 5
    },
    {
      _id: "product-rice",
      name: "Basmati Rice 5kg",
      sku: "RICE-002",
      barcode: "SM000002",
      totalStock: 18,
      costPrice: 88,
      gstRate: 5
    },
    {
      _id: "product-tea",
      name: "Black Tea 250g",
      sku: "TEA-003",
      barcode: "SM000003",
      totalStock: 9,
      costPrice: 42,
      gstRate: 12
    }
  ];
  const requests = [];
  const submitted = [];
  axiosClient.get = async (url, config) => {
    requests.push({ url, ...config });
    const query = config.params.search.toLowerCase();
    return {
      data: {
        products: products.filter((product) =>
          [product.name, product.sku, product.barcode]
            .join(" ")
            .toLowerCase()
            .includes(query)
        )
      }
    };
  };

  try {
    await renderPurchaseOrderForm(async (payload) => submitted.push(payload), {
      products
    });
    let searchInput = container.querySelector("#poProductSearch");
    assert.ok(searchInput);
    assert.doesNotMatch(container.textContent, /Order Items \(/);
    assert.equal(
      container.querySelectorAll('input[type="number"][min="1"]').length,
      0
    );

    await setInputValue(searchInput, "milk");
    await wait(100);
    await setInputValue(searchInput, "organic milk");
    await wait(180);
    assert.equal(requests.length, 0);
    await waitForDebouncedSearch();

    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, "/products");
    assert.deepEqual(requests[0].params, {
      search: "organic milk",
      isActive: "true",
      page: 1,
      limit: 8,
      sortBy: "name",
      sortOrder: "asc"
    });
    assert.ok(requests[0].signal instanceof AbortSignal);

    const resultList = getCurrentSearchResults();
    assert.match(resultList.textContent, /Organic Milk 1L/);
    assert.match(resultList.textContent, /MILK-001/);
    assert.match(resultList.textContent, /SM000001/);
    assert.match(resultList.textContent, /Current stock: 24/);
    assert.match(resultList.textContent, /Purchase price:/);

    const milkResult = [...resultList.querySelectorAll("button")].find(
      (button) => button.textContent.includes("Organic Milk 1L")
    );
    await act(async () => milkResult.click());
    await waitForSearchExit();
    assert.equal(container.querySelectorAll('input[type="number"][min="1"]').length, 1);
    assert.equal(isProductSearchClosed(), true);
    assert.match(container.textContent, /Order Items \(1\)/);
    assert.ok(
      [...container.querySelectorAll("button")].some((button) =>
        button.textContent.includes("Add Another Product")
      )
    );
    assert.equal(
      container.querySelector('input[type="number"][step="0.01"]').value,
      "21.5"
    );
    assert.equal(
      container.querySelector("#poLineGstRate-0").value,
      ""
    );

    const firstQuantity = container.querySelector(
      'input[type="number"][min="1"]'
    );
    const firstGst = container.querySelector("#poLineGstRate-0");
    await setInputValue(firstQuantity, "3");
    await setInputValue(firstGst, "5");

    const addAnotherButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent.includes("Add Another Product")
    );
    await act(async () => addAnotherButton.click());
    searchInput = getCurrentSearchInput();
    assert.ok(searchInput);
    assert.equal(searchInput.value, "");

    await setInputValue(searchInput, "milk");
    await waitForDebouncedSearch();
    assert.equal(requests[1].params.search, "milk");
    const duplicateMilkResult = [
      ...getCurrentSearchResults().querySelectorAll("button")
    ].find(
      (button) => button.textContent.includes("Organic Milk 1L")
    );
    await act(async () => duplicateMilkResult.click());
    assert.equal(container.querySelectorAll('input[type="number"][min="1"]').length, 1);
    assert.match(container.textContent, /already in this purchase order/i);
    assert.equal(
      document.activeElement,
      container.querySelector('input[type="number"][min="1"]')
    );

    await setInputValue(searchInput, "rice-002");
    await waitForDebouncedSearch();
    assert.equal(requests[2].params.search, "rice-002");
    const riceResult = [
      ...getCurrentSearchResults().querySelectorAll("button")
    ].find((button) => button.textContent.includes("RICE-002"));
    await act(async () => riceResult.click());
    await waitForSearchExit();
    assert.equal(isProductSearchClosed(), true);
    assert.equal(
      container.querySelector('input[type="number"][min="1"]').value,
      "3"
    );
    assert.equal(
      container.querySelector('input[type="number"][step="0.01"]').value,
      "21.5"
    );
    assert.equal(container.querySelector("#poLineGstRate-0").value, "5");

    const secondQuantity = container.querySelectorAll(
      'input[type="number"][min="1"]'
    )[1];
    await setInputValue(secondQuantity, "1");
    const addAnotherAgain = [...container.querySelectorAll("button")].find(
      (button) => button.textContent.includes("Add Another Product")
    );
    await act(async () => addAnotherAgain.click());
    searchInput = getCurrentSearchInput();
    await setInputValue(searchInput, "sm000003");
    await waitForDebouncedSearch();
    assert.equal(requests[3].params.search, "sm000003");
    const teaResult = [
      ...getCurrentSearchResults().querySelectorAll("button")
    ].find((button) => button.textContent.includes("TEA-003"));
    await act(async () => teaResult.click());
    await waitForSearchExit();

    assert.equal(isProductSearchClosed(), true);
    assert.match(container.textContent, /Order Items \(3\)/);
    assert.equal(container.querySelectorAll('input[type="number"][min="1"]').length, 3);
    const gstInputs = [...container.querySelectorAll('input[id^="poLineGstRate-"]')];
    assert.equal(gstInputs.length, 3);
    assert.deepEqual(gstInputs.map((input) => input.value), ["5", "", ""]);
    const gstErrorSlot = gstInputs[2].parentElement.parentElement.querySelector(
      ".min-h-12"
    );
    assert.ok(gstErrorSlot);
    assert.equal(gstErrorSlot.querySelector('[role="alert"]'), null);
    await setInputValue(gstInputs[1], "5");

    const createAndApproveButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent.includes("Create & Approve")
    );
    await act(async () => {
      createAndApproveButton.click();
      await wait(0);
    });
    assert.equal(submitted.length, 0);
    assert.match(container.textContent, /GST rate must be 0, 5, 12, 18, or 28/);
    assert.ok(gstErrorSlot.querySelector('[role="alert"]'));
    assert.equal(container.querySelectorAll('[role="alert"]').length, 1);
    assert.ok(gstInputs[2].getAttribute("aria-describedby")?.includes(
      `${gstInputs[2].id}-error`
    ));

    await setInputValue(gstInputs[2], "11");
    await act(async () => createAndApproveButton.click());
    assert.equal(submitted.length, 0);
    assert.match(container.textContent, /GST rate must be 0, 5, 12, 18, or 28/);
    assert.equal(
      gstInputs[2].parentElement.parentElement.querySelector(".min-h-12"),
      gstErrorSlot
    );
    assert.equal(container.querySelectorAll('[role="alert"]').length, 1);

    await setInputValue(gstInputs[1], "5");
    await setInputValue(gstInputs[2], "12");
    assert.ok(container.textContent.includes("₹194.50"));
    assert.ok(container.textContent.includes("₹12.67"));
    assert.ok(container.textContent.includes("₹207.17"));
    await act(async () => {
      createAndApproveButton.click();
      await wait(0);
    });

    assert.equal(submitted.length, 1);
    assert.equal(submitted[0].status, "approved");
    assert.deepEqual(submitted[0].items, [
      {
        productId: "product-milk",
        quantityOrdered: 3,
        unitCost: 21.5,
        taxRate: 5
      },
      {
        productId: "product-rice",
        quantityOrdered: 1,
        unitCost: 88,
        taxRate: 5
      },
      {
        productId: "product-tea",
        quantityOrdered: 1,
        unitCost: 42,
        taxRate: 12
      }
    ]);
  } finally {
    axiosClient.get = originalGet;
  }
});

test("removing the last create-order product hides items and restores the search state", async () => {
  const originalGet = axiosClient.get;
  const product = {
    _id: "product-remove",
    name: "Remove Me",
    sku: "REMOVE-001",
    barcode: "SM-REMOVE-001",
    totalStock: 4,
    costPrice: 12
  };
  axiosClient.get = async () => ({ data: { products: [product] } });

  try {
    await renderPurchaseOrderForm(async () => {}, { products: [product] });
    assert.ok(container.querySelector("#poProductSearch"));
    assert.doesNotMatch(container.textContent, /Order Items \(/);
    assert.doesNotMatch(container.textContent, /Grand Total/);

    const searchInput = getCurrentSearchInput();
    await setInputValue(searchInput, "REMOVE-001");
    await waitForDebouncedSearch();
    const result = container.querySelector(
      '[aria-label="Product search results"] button'
    );
    await act(async () => result.click());
    await waitForSearchExit();

    assert.match(container.textContent, /Order Items \(1\)/);
    const gstInput = container.querySelector("#poLineGstRate-0");
    assert.equal(gstInput.value, "");
    assert.equal(gstInput.placeholder, "Enter GST (%)");

    await act(async () => {
      container.querySelector('button[title="Remove item"]').click();
    });

    assert.doesNotMatch(container.textContent, /Order Items \(/);
    assert.doesNotMatch(container.textContent, /Grand Total/);
    assert.ok(container.querySelector("#poProductSearch"));
    assert.equal(container.querySelector("#poProductSearch").value, "");
    assert.equal(container.querySelector("#poLineGstRate-0"), null);
  } finally {
    axiosClient.get = originalGet;
  }
});

test("search results overlay the form and adding another product preserves edited lines", async () => {
  const originalGet = axiosClient.get;
  const products = [
    {
      _id: "product-milk",
      name: "Organic Milk 1L",
      sku: "MILK-001",
      barcode: "SM000001",
      totalStock: 24,
      costPrice: 21.5
    },
    {
      _id: "product-rice",
      name: "Basmati Rice 5kg",
      sku: "RICE-002",
      barcode: "SM000002",
      totalStock: 18,
      costPrice: 88
    }
  ];
  axiosClient.get = async (_url, config) => ({
    data: {
      products: products.filter((product) =>
        [product.name, product.sku, product.barcode]
          .join(" ")
          .toLowerCase()
          .includes(config.params.search.toLowerCase())
      )
    }
  });

  try {
    await renderPurchaseOrderForm(async () => {}, { products });
    let searchInput = getCurrentSearchInput();
    await setInputValue(searchInput, "milk");
    await waitForDebouncedSearch();
    await act(async () => {
      getCurrentSearchResults().querySelector("button").click();
    });
    await waitForSearchExit();

    const quantity = container.querySelector('input[type="number"][min="1"]');
    await setInputValue(quantity, "6");
    const addAnotherButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent.includes("Add Another Product")
    );
    await act(async () => addAnotherButton.click());

    searchInput = getCurrentSearchInput();
    await setInputValue(searchInput, "rice");
    await waitForDebouncedSearch();

    const results = getCurrentSearchResults();
    assert.ok(results.className.includes("absolute"));
    assert.ok(results.className.includes("inset-x-0"));
    assert.ok(results.className.includes("top-full"));
    assert.ok(results.className.includes("max-h-[min(16rem,40dvh)]"));
    assert.ok(results.parentElement.className.includes("relative z-30"));
    assert.ok(
      container
        .querySelector('[aria-label="Product search results"]')
        .closest("section")
        .className.includes("overflow-visible")
    );
    assert.equal(quantity.value, "6");
    assert.match(container.textContent, /Order Items \(1\)/);

    await act(async () => {
      results.querySelector("button").click();
    });
    await waitForSearchExit();

    assert.equal(
      container.querySelectorAll('input[type="number"][min="1"]')[0].value,
      "6"
    );
    assert.equal(
      container.querySelectorAll('input[type="number"][min="1"]').length,
      2
    );
    assert.match(container.textContent, /Order Items \(2\)/);
  } finally {
    axiosClient.get = originalGet;
  }
});

test("a failed product add keeps the search open with its query", async () => {
  const originalGet = axiosClient.get;
  axiosClient.get = async () => ({
    data: {
      products: [
        {
          _id: "",
          name: "Invalid Product",
          sku: "INVALID-001",
          barcode: "INVALID-001",
          costPrice: 1
        }
      ]
    }
  });

  try {
    await renderPurchaseOrderForm();
    const searchInput = container.querySelector("#poProductSearch");
    await setInputValue(searchInput, "invalid");
    await waitForDebouncedSearch();
    const result = container.querySelector(
      '[aria-label="Product search results"] button'
    );
    await act(async () => result.click());

    assert.equal(container.querySelector("#poProductSearch").value, "invalid");
    assert.match(container.textContent, /Unable to add this product/);
    assert.doesNotMatch(container.textContent, /Order Items \(/);
  } finally {
    axiosClient.get = originalGet;
  }
});

test("purchase-order editing preserves the saved GST rate and the mobile dialog stays constrained", async () => {
  const product = {
    _id: "product-edit",
    name: "Editing Product",
    sku: "EDIT-001",
    barcode: "SM-EDIT-001",
    costPrice: 20,
    gstRate: 18
  };
  await renderPurchaseOrderForm(async () => {}, {
    products: [product],
    initialPo: {
      _id: "po-edit",
      poNumber: "PO-EDIT",
      supplierId: "supplier-1",
      items: [
        {
          productId: "product-edit",
          quantityOrdered: 2,
          unitCost: 20,
          taxRate: 12
        }
      ]
    }
  });

  assert.equal(container.querySelector("#poLineGstRate-0").value, "12");
  const dialog = container.querySelector('[role="dialog"]');
  assert.ok(dialog.className.includes("overflow-x-hidden"));
  assert.ok(dialog.className.includes("max-sm:[&_input]:text-base!"));
  assert.ok(dialog.className.includes("max-w-[calc(100vw-1rem)]"));
  const actionBar = [...container.querySelectorAll("button")].find(
    (button) => button.textContent.includes("Save Draft")
  ).parentElement;
  assert.ok(dialog.className.includes("flex flex-col overflow-hidden"));
  assert.ok(actionBar.className.includes("shrink-0"));
  assert.ok(actionBar.parentElement.className.includes("flex min-h-0 flex-1 flex-col"));
  assert.ok(actionBar.previousElementSibling.className.includes("overflow-y-auto"));
});

test("purchase-order search reports API errors and no matches, clears, and ignores stale results", async () => {
  const originalGet = axiosClient.get;
  let resolveFirstRequest;
  let firstSignal;
  axiosClient.get = (url, config) => {
    if (config.params.search === "broken") {
      return Promise.reject(new Error("Search service unavailable."));
    }
    if (config.params.search === "stale") {
      firstSignal = config.signal;
      return new Promise((resolve) => {
        resolveFirstRequest = resolve;
      });
    }
    return Promise.resolve({ data: { products: [] } });
  };

  try {
    await renderPurchaseOrderForm();
    const searchInput = container.querySelector("#poProductSearch");
    await setInputValue(searchInput, "missing");
    await waitForDebouncedSearch();
    assert.match(container.textContent, /No products match “missing”/);

    await setInputValue(searchInput, "broken");
    await waitForDebouncedSearch();
    assert.equal(searchInput.value, "broken");
    assert.match(container.textContent, /Search service unavailable/);

    await setInputValue(searchInput, "stale");
    await waitForDebouncedSearch();
    assert.ok(firstSignal);
    assert.match(container.textContent, /Searching products/);

    await setInputValue(searchInput, "new query");
    assert.equal(firstSignal.aborted, true);
    resolveFirstRequest({
      data: {
        products: [
          {
            _id: "stale-product",
            name: "Stale result",
            sku: "STALE-1",
            barcode: "STALE-1",
            totalStock: 1,
            costPrice: 1,
            gstRate: 0
          }
        ]
      }
    });
    await waitForDebouncedSearch();
    assert.doesNotMatch(container.textContent, /Stale result/);
    assert.match(container.textContent, /No products match “new query”/);

    const clearButton = container.querySelector(
      'button[aria-label="Clear product search"]'
    );
    await act(async () => clearButton.click());
    assert.equal(searchInput.value, "");
    assert.match(container.textContent, /Search across product names, SKUs, and barcodes/);
  } finally {
    axiosClient.get = originalGet;
  }
});
