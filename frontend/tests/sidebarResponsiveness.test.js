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
let Route;
let Routes;
let useLocation;
let AppLayout;
let AdminLayout;
let RealtimeProvider;
let NotificationProvider;
let useAuthStore;
let useUiStore;
let root;
let container;
let originalNavigatorDescriptor;

const wait = (milliseconds = 20) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

before(async () => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost/",
    pretendToBeVisual: true
  });
  dom.window.matchMedia = (media) => ({
    matches: false,
    media,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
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
  ({ MemoryRouter, Route, Routes, useLocation } = await import("react-router-dom"));
  ({ AppLayout } = await vite.ssrLoadModule("/src/layouts/AppLayout.jsx"));
  ({ AdminLayout } = await vite.ssrLoadModule("/src/layouts/AdminLayout.jsx"));
  ({ RealtimeProvider } = await vite.ssrLoadModule(
    "/src/providers/RealtimeProvider.jsx"
  ));
  ({ NotificationProvider } = await vite.ssrLoadModule(
    "/src/providers/NotificationProvider.jsx"
  ));
  ({ useAuthStore } = await vite.ssrLoadModule("/src/store/useAuthStore.js"));
  ({ useUiStore } = await vite.ssrLoadModule("/src/store/useUiStore.js"));
});

after(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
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

const mountLayout = async (role) => {
  useAuthStore.setState({
    token: null,
    user: { id: "ui-test-user", name: "UI Test", role },
    isAuthInitialized: true
  });
  useUiStore.setState({ mobileNavOpen: false, sidebarCollapsed: false });

  let pageRenders = 0;
  const paths = [];
  const RouteProbe = () => {
    pageRenders += 1;
    paths.push(useLocation().pathname);
    return React.createElement("div", null, "Route content");
  };
  const Layout = role === "Admin" ? AdminLayout : AppLayout;

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      React.createElement(
        RealtimeProvider,
        null,
        React.createElement(
          NotificationProvider,
          null,
          React.createElement(
            MemoryRouter,
            null,
            React.createElement(
              Routes,
              null,
              React.createElement(
                Route,
                { element: React.createElement(Layout) },
                React.createElement(Route, {
                  path: "*",
                  element: React.createElement(RouteProbe)
                })
              )
            )
          )
        )
      )
    );
    await wait();
  });

  return { paths, getPageRenders: () => pageRenders };
};

const unmountLayout = async () => {
  if (root) await act(async () => root.unmount());
  root = null;
  container?.remove();
  container = null;
};

test("sidebar toggles stay isolated from routed pages for every staff layout", async () => {
  for (const role of ["Admin", "StoreManager", "Cashier"]) {
    const { paths, getPageRenders } = await mountLayout(role);
    const initialPageRenders = getPageRenders();

    for (let index = 0; index < 6; index += 1) {
      const control = container.querySelector(
        'button[aria-label="Collapse sidebar"], button[aria-label="Expand sidebar"]'
      );
      assert.ok(control, `${role} sidebar toggle should be present`);
      await act(async () => control.click());
      assert.equal(
        useUiStore.getState().sidebarCollapsed,
        index % 2 === 0,
        `${role} sidebar should toggle on each click`
      );
      assert.equal(
        getPageRenders(),
        initialPageRenders,
        `${role} sidebar toggle should not rerender routed content`
      );
    }

    const collapseControl = container.querySelector(
      'button[aria-label="Collapse sidebar"]'
    );
    await act(async () => collapseControl.click());
    const posLink = container.querySelector(
      'aside[aria-label$="sidebar"] a[href="/pos"]'
    );
    const visualLabel = [...posLink.querySelectorAll("span")].find(
      (element) =>
        element.textContent.trim() === "POS" &&
        element.hasAttribute("aria-hidden")
    );
    assert.equal(visualLabel.getAttribute("aria-hidden"), "true");
    assert.ok(posLink.querySelector("span.sr-only"));

    const expandControl = container.querySelector(
      'button[aria-label="Expand sidebar"]'
    );
    await act(async () => expandControl.click());
    assert.equal(visualLabel.getAttribute("aria-hidden"), "false");
    assert.equal(posLink.querySelector("span.sr-only"), null);

    const openButton = container.querySelector(
      'button[aria-label="Open navigation menu"]'
    );
    assert.ok(openButton, `${role} mobile navigation button should be present`);

    for (let index = 0; index < 6; index += 1) {
      await act(async () => openButton.click());
      assert.equal(useUiStore.getState().mobileNavOpen, true);
      assert.ok(container.querySelector('[role="dialog"]'));
      assert.equal(getPageRenders(), initialPageRenders);

      if (index % 2 === 0) {
        const backdrop = [...container.querySelectorAll('[aria-hidden="true"]')]
          .find((element) =>
            element.classList.contains("fixed") &&
            element.classList.contains("inset-0")
          );
        assert.ok(backdrop, `${role} drawer backdrop should be present`);
        await act(async () => backdrop.click());
      } else {
        const closeButton = container.querySelector(
          '[role="dialog"] button[aria-label="Close drawer"]'
        );
        assert.ok(closeButton, `${role} drawer close control should be present`);
        await act(async () => closeButton.click());
      }
      assert.equal(useUiStore.getState().mobileNavOpen, false);
    }

    await wait(180);
    await act(async () => openButton.click());
    assert.ok(container.querySelector('[role="dialog"]'));
    assert.equal(getPageRenders(), initialPageRenders);

    const mobilePosLink = container.querySelector(
      '[role="dialog"] a[href="/pos"]'
    );
    assert.ok(mobilePosLink, `${role} mobile POS link should be present`);
    await act(async () => mobilePosLink.click());
    assert.equal(useUiStore.getState().mobileNavOpen, false);
    assert.equal(paths.at(-1), "/pos");
    await wait(180);
    await unmountLayout();
  }
});
