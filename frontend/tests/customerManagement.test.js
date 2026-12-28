import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { validateCustomerProfile } from "../src/utils/customerValidation.js";
import { withRealtimeTestProvider } from "./helpers/realtimeTestProvider.js";

let dom;
let vite;
let React;
let act;
let createRoot;
let CustomerPicker;
let CustomersPage;
let RealtimeProvider;
let RealtimeContext;
let useAuthStore;
let axiosClient;
let originalAdapter;
let root;
let container;
let originalNavigatorDescriptor;

const response = (config, data) => ({
  data,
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
  const reactModule = await import("react");
  React = reactModule.default;
  act = reactModule.act;
  ({ createRoot } = await import("react-dom/client"));
  ({ CustomerPicker } = await vite.ssrLoadModule(
    "/src/components/pos/CustomerPicker.jsx"
  ));
  ({ CustomersPage } = await vite.ssrLoadModule(
    "/src/pages/customers/CustomersPage.jsx"
  ));
  ({ RealtimeProvider } = await vite.ssrLoadModule(
    "/src/providers/RealtimeProvider.jsx"
  ));
  ({ RealtimeContext } = await vite.ssrLoadModule(
    "/src/providers/RealtimeContext.js"
  ));
  ({ useAuthStore } = await vite.ssrLoadModule("/src/store/useAuthStore.js"));
  ({ axiosClient } = await vite.ssrLoadModule("/src/api/axiosClient.js"));
  originalAdapter = axiosClient.defaults.adapter;
});

after(async () => {
  if (root) await act(async () => root.unmount());
  if (axiosClient) axiosClient.defaults.adapter = originalAdapter;
  useAuthStore?.setState({ token: null, user: null });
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

test("customer profile validation requires name and a 10-digit mobile but keeps email/address optional", () => {
  assert.deepEqual(
    validateCustomerProfile({
      name: "Asha Sharma",
      mobile: "9876543210",
      email: "",
      address: ""
    }),
    {}
  );
  assert.deepEqual(
    Object.keys(
      validateCustomerProfile({
        name: "A",
        mobile: "98765",
        email: "not-an-email",
        address: ""
      })
    ).sort(),
    ["email", "mobile", "name"]
  );
});

test("POS customer picker searches by text and passes selected profile to checkout", async () => {
  const customer = {
    _id: "000000000000000000000001",
    name: "Asha Sharma",
    mobile: "9876543210",
    email: "asha@example.com",
    loyaltyPointsBalance: 12
  };
  let selectedCustomer = null;
  let searchTerm = "";
  axiosClient.defaults.adapter = async (config) => {
    const url = new URL(config.url, config.baseURL).pathname;
    if (url.endsWith("/customers/search")) {
      searchTerm = config.params.search;
      return response(config, {
        statusCode: 200,
        data: { customers: [customer] },
        message: "Customers found"
      });
    }
    throw new Error(`Unexpected API request: ${config.method} ${url}`);
  };

  const Harness = () => {
    const [selected, setSelected] = React.useState(null);
    return React.createElement(CustomerPicker, {
      selectedCustomer: selected,
      onSelect: (value) => {
        selectedCustomer = value;
        setSelected(value);
      },
      onClear: () => setSelected(null)
    });
  };

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      withRealtimeTestProvider(
        React,
        RealtimeContext,
        React.createElement(Harness)
      )
    );
  });

  const searchInput = container.querySelector("#checkoutCustomerSearch");
  assert.ok(searchInput);
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    ).set.call(searchInput, "Asha");
    searchInput.dispatchEvent(new window.Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 300));
  });

  const option = container.querySelector(
    'button[aria-label="Select customer Asha Sharma"]'
  );
  assert.ok(option, "the matching saved customer should be selectable");
  assert.equal(searchTerm, "Asha");
  await act(async () => option.click());
  assert.equal(selectedCustomer._id, customer._id);
  assert.match(container.textContent, /9876543210/);
  assert.match(container.textContent, /12 loyalty points/);
  assert.ok(
    container.querySelector('button[aria-label="Clear selected customer"]'),
    "staff should be able to clear the saved selection and continue as walk-in"
  );
});

test("Customer List refetches when checkout creates a customer", async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  root = null;
  container = null;

  const requests = [];
  let includeNewCustomer = false;
  axiosClient.defaults.adapter = async (config) => {
    const url = new URL(config.url, config.baseURL).pathname;
    if (url.endsWith("/customers")) {
      requests.push(config);
      const customers = [
        {
          _id: "000000000000000000000001",
          name: "Existing Customer",
          mobile: "9123456780",
          isActive: true
        }
      ];
      if (includeNewCustomer) {
        customers.push({
          _id: "000000000000000000000002",
          name: "Checkout Customer",
          mobile: "9876543210",
          isActive: true
        });
      }
      return response(config, {
        statusCode: 200,
        data: {
          customers,
          pagination: { page: 1, totalPages: 1, total: customers.length }
        },
        message: "Customers retrieved"
      });
    }
    throw new Error(`Unexpected API request: ${config.method} ${url}`);
  };
  useAuthStore.setState({
    user: { _id: "admin-1", role: "Admin" },
    token: "admin-token",
    isBootstrapping: false,
    isAuthInitialized: true
  });

  const handlers = new Map();
  const socket = {
    on(eventName, handler) {
      const eventHandlers = handlers.get(eventName) || new Set();
      eventHandlers.add(handler);
      handlers.set(eventName, eventHandlers);
      return this;
    },
    off(eventName, handler) {
      handlers.get(eventName)?.delete(handler);
      return this;
    },
    connect() {},
    disconnect() {},
    trigger(eventName, payload) {
      for (const handler of handlers.get(eventName) || []) handler(payload);
    }
  };

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      React.createElement(
        RealtimeProvider,
        { socketFactory: () => socket },
        React.createElement(CustomersPage)
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  assert.match(container.textContent, /Existing Customer/);
  assert.equal(requests.length, 1);

  includeNewCustomer = true;
  await act(async () => {
    socket.trigger("dashboard:customers:changed", { recordId: "customer-2" });
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  assert.equal(requests.length, 2);
  assert.match(container.textContent, /Checkout Customer/);
});
