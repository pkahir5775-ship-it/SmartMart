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
let Dropdown;
let Input;
let Select;
let Pagination;
let RouteScrollReset;
let MemoryRouter;
let Link;
let useLocation;
let useNavigate;
let root;
let container;
let originalGlobals;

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
  ({ Modal } = await vite.ssrLoadModule("/src/components/common/Modal.jsx"));
  ({ Dropdown } = await vite.ssrLoadModule("/src/components/common/Dropdown.jsx"));
  ({ Input } = await vite.ssrLoadModule("/src/components/common/Input.jsx"));
  ({ Select } = await vite.ssrLoadModule("/src/components/common/Select.jsx"));
  ({ Pagination } = await vite.ssrLoadModule(
    "/src/components/common/Pagination.jsx"
  ));
  ({ RouteScrollReset } = await vite.ssrLoadModule(
    "/src/components/common/RouteScrollReset.jsx"
  ));
  ({ Link, MemoryRouter, useLocation, useNavigate } = await import(
    "react-router-dom"
  ));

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

test("Modal traps focus, dismisses with Escape, and restores prior focus", async () => {
  const opener = document.createElement("button");
  opener.textContent = "Open dialog";
  document.body.prepend(opener);
  opener.focus();

  let closeCount = 0;
  const onClose = () => {
    closeCount += 1;
  };
  const action = React.createElement("button", { id: "last-dialog-action" }, "Continue");

  await act(async () => {
    root.render(
      React.createElement(Modal, {
        isOpen: true,
        onClose,
        title: "Dialog title",
        children: action
      })
    );
  });

  const closeButton = container.querySelector('[aria-label="Close modal"]');
  const lastAction = container.querySelector("#last-dialog-action");
  assert.equal(container.querySelector('[role="dialog"]')?.getAttribute("aria-modal"), "true");
  assert.equal(document.activeElement, closeButton);

  await act(async () => {
    lastAction.focus();
    lastAction.dispatchEvent(
      new window.KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })
    );
  });
  assert.equal(document.activeElement, closeButton);

  await act(async () => {
    closeButton.dispatchEvent(
      new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
    );
  });
  assert.equal(closeCount, 1);

  await act(async () => {
    root.render(
      React.createElement(Modal, {
        isOpen: false,
        onClose,
        title: "Dialog title",
        children: action
      })
    );
  });
  assert.equal(document.activeElement, opener);
  opener.remove();
});

test("Dropdown exposes expanded state and closes on Escape with focus restored", async () => {
  const trigger = React.createElement("button", { type: "button" }, "Profile");
  await act(async () => {
    root.render(
      React.createElement(Dropdown, {
        trigger,
        children: React.createElement("button", { id: "dropdown-action" }, "Action")
      })
    );
  });

  const triggerButton = container.querySelector("button");
  assert.equal(triggerButton.getAttribute("aria-haspopup"), "true");
  assert.equal(triggerButton.getAttribute("aria-expanded"), "false");

  await act(async () => triggerButton.click());
  const action = container.querySelector("#dropdown-action");
  assert.ok(action);
  assert.equal(triggerButton.getAttribute("aria-expanded"), "true");

  await act(async () => {
    action.focus();
    action.dispatchEvent(
      new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
    );
  });
  assert.equal(triggerButton.getAttribute("aria-expanded"), "false");
  assert.equal(document.activeElement, triggerButton);
});

test("Input and Select connect labels and validation messages accessibly", async () => {
  await act(async () => {
    root.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(Input, {
          label: "Customer name",
          error: "Name is required",
          "aria-describedby": "customer-help"
        }),
        React.createElement(Select, {
          label: "Stock status",
          error: "Choose a stock status",
          options: [{ value: "all", label: "All statuses" }]
        })
      )
    );
  });

  const input = container.querySelector("input");
  const select = container.querySelector("select");
  assert.equal(container.querySelector('label[for="' + input.id + '"]')?.textContent, "Customer name");
  assert.equal(input.getAttribute("aria-invalid"), "true");
  assert.match(input.getAttribute("aria-describedby"), /customer-help/);
  assert.equal(select.getAttribute("aria-invalid"), "true");
  assert.equal(select.getAttribute("aria-describedby"), `${select.id}-error`);
});

test("Pagination resets its list scroll for page and filter changes only", async () => {
  function PaginationHarness() {
    const [page, setPage] = React.useState(1);
    const [filterKey, setFilterKey] = React.useState("initial");
    const [unrelated, setUnrelated] = React.useState(false);

    return React.createElement(
      "div",
      { "data-pagination-scope": "test" },
      React.createElement(
        "div",
        {
          "data-pagination-content": "test",
          style: { overflowY: "auto" }
        },
        "Product rows"
      ),
      React.createElement(Pagination, {
        page,
        totalPages: 8,
        total: 80,
        scopeId: "test",
        scrollKey: filterKey,
        onPageChange: setPage
      }),
      React.createElement(
        "button",
        {
          id: "change-filter",
          onClick: () => {
            setFilterKey("filtered");
            setPage(1);
          }
        },
        "Apply filter"
      ),
      React.createElement(
        "button",
        { id: "unrelated-update", onClick: () => setUnrelated(!unrelated) },
        unrelated ? "Updated" : "Unrelated"
      )
    );
  }

  const windowScrollCalls = [];
  const originalScrollTo = window.scrollTo;
  window.scrollTo = (...args) => {
    windowScrollCalls.push(args);
  };
  await act(async () => root.render(React.createElement(PaginationHarness)));
  assert.equal(windowScrollCalls.length, 0);
  const content = container.querySelector('[data-pagination-content="test"]');
  Object.defineProperties(content, {
    scrollHeight: { configurable: true, value: 1000 },
    clientHeight: { configurable: true, value: 300 }
  });
  content.getBoundingClientRect = () => ({ top: 100, bottom: 400 });
  content.scrollTop = 500;
  await act(async () =>
    container.querySelector('[aria-label="Next page"]').click()
  );
  assert.equal(content.scrollTop, 0);

  content.scrollTop = 500;
  await act(async () =>
    container.querySelector('[aria-label="Go to page 8"]').click()
  );
  assert.equal(content.scrollTop, 0);

  content.scrollTop = 500;
  await act(async () =>
    container.querySelector('[aria-label="Previous page"]').click()
  );
  assert.equal(content.scrollTop, 0);

  content.scrollTop = 500;
  await act(async () =>
    container.querySelector("#change-filter").click()
  );
  assert.equal(content.scrollTop, 0);
  assert.equal(
    container.querySelector('[aria-current="page"]').getAttribute("aria-label"),
    "Go to page 1"
  );

  content.scrollTop = 500;
  await act(async () =>
    container.querySelector("#unrelated-update").click()
  );
  assert.equal(content.scrollTop, 500);
  assert.equal(windowScrollCalls.length, 0);

  content.style.overflowY = "visible";
  Object.defineProperties(content, {
    scrollHeight: { configurable: true, value: 300 },
    clientHeight: { configurable: true, value: 300 }
  });
  await act(async () =>
    container.querySelector('[aria-label="Go to page 2"]').click()
  );
  assert.equal(windowScrollCalls.length, 1);
  assert.equal(windowScrollCalls[0][0], 0);
  assert.equal(windowScrollCalls[0][1], 100);
  window.scrollTo = originalScrollTo;
});

test("route navigation resets page scrollers instantly without resetting local scroll", async () => {
  const historyRestorationDescriptor = Object.getOwnPropertyDescriptor(
    window.history,
    "scrollRestoration"
  );
  const documentScrollerDescriptor = Object.getOwnPropertyDescriptor(
    document,
    "scrollingElement"
  );
  Object.defineProperty(window.history, "scrollRestoration", {
    configurable: true,
    writable: true,
    value: "auto"
  });
  Object.defineProperty(document, "scrollingElement", {
    configurable: true,
    value: document.documentElement
  });

  const RouteHarness = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const [refreshCount, setRefreshCount] = React.useState(0);

    return React.createElement(
      React.Fragment,
      null,
      React.createElement(RouteScrollReset),
      React.createElement(Link, { id: "route-suppliers", to: "/suppliers" }, "Suppliers"),
      React.createElement(Link, {
        id: "route-filter",
        to: "/products?status=active"
      }, "Active products"),
      React.createElement(Link, {
        id: "route-modal",
        to: "/pos/checkout",
        state: { backgroundLocation: location }
      }, "Open checkout"),
      React.createElement(
        "button",
        { id: "route-back", onClick: () => navigate(-1) },
        "Back"
      ),
      React.createElement(
        "button",
        { id: "route-forward", onClick: () => navigate(1) },
        "Forward"
      ),
      React.createElement(
        "button",
        { id: "route-refresh", onClick: () => setRefreshCount((count) => count + 1) },
        `Refresh ${refreshCount}`
      ),
      React.createElement(
        "main",
        { id: "route-content", "data-route-scroll-container": true },
        React.createElement("div", { id: "nested-scroll" })
      )
    );
  };

  try {
    await act(async () =>
      root.render(
        React.createElement(
          MemoryRouter,
          { initialEntries: ["/products"] },
          React.createElement(RouteHarness)
        )
      )
    );
    assert.equal(window.history.scrollRestoration, "manual");

    const pageScroller = document.scrollingElement;
    const routeContainer = container.querySelector("#route-content");
    const nestedScroller = container.querySelector("#nested-scroll");
    const setScrollPositions = () => {
      pageScroller.scrollTop = 320;
      pageScroller.scrollLeft = 24;
      routeContainer.scrollTop = 460;
      routeContainer.scrollLeft = 18;
      nestedScroller.scrollTop = 90;
    };
    const assertPageScrollReset = () => {
      assert.equal(pageScroller.scrollTop, 0);
      assert.equal(pageScroller.scrollLeft, 0);
      assert.equal(routeContainer.scrollTop, 0);
      assert.equal(routeContainer.scrollLeft, 0);
      assert.equal(nestedScroller.scrollTop, 90);
    };

    setScrollPositions();
    await act(async () => container.querySelector("#route-suppliers").click());
    assertPageScrollReset();

    setScrollPositions();
    await act(async () => container.querySelector("#route-back").click());
    assertPageScrollReset();

    setScrollPositions();
    await act(async () => container.querySelector("#route-forward").click());
    assertPageScrollReset();

    setScrollPositions();
    await act(async () => container.querySelector("#route-back").click());
    assertPageScrollReset();

    setScrollPositions();
    await act(async () => container.querySelector("#route-filter").click());
    assert.equal(pageScroller.scrollTop, 320);
    assert.equal(routeContainer.scrollTop, 460);
    assert.equal(nestedScroller.scrollTop, 90);

    await act(async () => container.querySelector("#route-modal").click());
    assert.equal(pageScroller.scrollTop, 320);
    assert.equal(routeContainer.scrollTop, 460);
    assert.equal(nestedScroller.scrollTop, 90);

    await act(async () => container.querySelector("#route-refresh").click());
    assert.equal(pageScroller.scrollTop, 320);
    assert.equal(routeContainer.scrollTop, 460);
    assert.equal(nestedScroller.scrollTop, 90);
  } finally {
    await act(async () => root.unmount());
    root = null;
    if (historyRestorationDescriptor) {
      Object.defineProperty(
        window.history,
        "scrollRestoration",
        historyRestorationDescriptor
      );
    } else {
      delete window.history.scrollRestoration;
    }
    if (documentScrollerDescriptor) {
      Object.defineProperty(
        document,
        "scrollingElement",
        documentScrollerDescriptor
      );
    } else {
      delete document.scrollingElement;
    }
  }
});
