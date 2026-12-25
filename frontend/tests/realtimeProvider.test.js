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
let RealtimeProvider;
let useDashboardSync;
let useSocket;
let DASHBOARD_EVENTS;
let DASHBOARD_EVENT_ROLES;
let ROLES;
let useAuthStore;
let root;
let container;
let originalNavigatorDescriptor;

const makeSocket = () => {
  const handlers = new Map();
  const onCounts = new Map();
  return {
    handlers,
    onCounts,
    connectCalls: 0,
    disconnectCalls: 0,
    on(eventName, handler) {
      const eventHandlers = handlers.get(eventName) || new Set();
      eventHandlers.add(handler);
      handlers.set(eventName, eventHandlers);
      onCounts.set(eventName, (onCounts.get(eventName) || 0) + 1);
      return this;
    },
    off(eventName, handler) {
      const eventHandlers = handlers.get(eventName);
      eventHandlers?.delete(handler);
      if (eventHandlers?.size === 0) handlers.delete(eventName);
      return this;
    },
    connect() {
      this.connectCalls += 1;
    },
    disconnect() {
      this.disconnectCalls += 1;
      this.trigger("disconnect", "io client disconnect");
    },
    trigger(eventName, payload) {
      for (const handler of handlers.get(eventName) || []) {
        handler(payload);
      }
    }
  };
};

const mount = async ({ role, socket, eventNames, refresh, notificationHandler }) => {
  useAuthStore.setState({
    token: `token-${role}`,
    user: { id: `user-${role}`, role },
    isAuthInitialized: true
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);

  const Harness = () => {
    const { connected } = useDashboardSync(eventNames, refresh);
    useSocket(Boolean(notificationHandler), notificationHandler);
    return React.createElement(
      "span",
      { "data-connected": String(connected) },
      "Realtime status"
    );
  };
  const socketFactory = (...args) => {
    socket.factoryArgs = args;
    return socket;
  };

  await act(async () => {
    root.render(
      React.createElement(
        RealtimeProvider,
        { socketFactory },
        React.createElement(Harness)
      )
    );
  });
  await flush();
};

const unmount = async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  root = null;
  container = null;
};

const flush = async () => {
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
};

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
  ({ RealtimeProvider } = await vite.ssrLoadModule(
    "/src/providers/RealtimeProvider.jsx"
  ));
  ({ useDashboardSync } = await vite.ssrLoadModule(
    "/src/providers/RealtimeContext.js"
  ));
  ({ useSocket } = await vite.ssrLoadModule("/src/hooks/useSocket.js"));
  ({ DASHBOARD_EVENTS, DASHBOARD_EVENT_ROLES } = await vite.ssrLoadModule(
    "/src/constants/dashboardEvents.js"
  ));
  ({ ROLES } = await vite.ssrLoadModule("/src/constants/roles.js"));
  ({ useAuthStore } = await vite.ssrLoadModule("/src/store/useAuthStore.js"));
});

after(async () => {
  await unmount();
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
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

test("Admin and Store Manager receive management events and notifications", async () => {
  for (const role of [ROLES.ADMIN, ROLES.STORE_MANAGER]) {
    const socket = makeSocket();
    const refreshCalls = [];
    const notifications = [];
    const refresh = () => refreshCalls.push("refresh");
    const notificationHandler = (notification) => notifications.push(notification);
    const eventNames = [
      DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED,
      DASHBOARD_EVENTS.INVENTORY_CHANGED
    ];
    let socketFactoryCalls = 0;
    const socketFactory = (...args) => {
      socketFactoryCalls += 1;
      socket.factoryArgs = args;
      return socket;
    };

    useAuthStore.setState({
      token: `token-${role}`,
      user: { id: `user-${role}`, role },
      isAuthInitialized: true
    });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    const Harness = () => {
      useDashboardSync(eventNames, refresh);
      useSocket(true, notificationHandler);
      return null;
    };
    await act(async () => {
      root.render(
        React.createElement(
          RealtimeProvider,
          { socketFactory },
          React.createElement(Harness)
        )
      );
    });
    await flush();

    assert.equal(socketFactoryCalls, 1);
    assert.equal(socket.factoryArgs[1].auth.token, `token-${role}`);
    assert.equal(socket.connectCalls, 1);
    assert.equal(socket.onCounts.get(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED), 1);
    assert.equal(socket.onCounts.get("notifications:new"), 1);

    await act(async () => {
      socket.trigger("connect");
      socket.trigger(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED, {
        recordId: "purchase-id"
      });
      socket.trigger("notifications:new", { _id: "notice-1" });
      await Promise.resolve();
    });
    assert.deepEqual(refreshCalls, ["refresh"]);
    assert.deepEqual(notifications, [{ _id: "notice-1" }]);

    await unmount();
    assert.equal(socket.disconnectCalls, 1);
    assert.equal(socket.handlers.size, 0);
  }
});

test("Cashier connects once and cannot subscribe to management-only events", async () => {
  const socket = makeSocket();
  const refreshCalls = [];
  let socketFactoryCalls = 0;
  const refresh = () => refreshCalls.push("refresh");
  const eventNames = [
    DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED,
    DASHBOARD_EVENTS.INVENTORY_CHANGED
  ];
  const socketFactory = (...args) => {
    socketFactoryCalls += 1;
    socket.factoryArgs = args;
    return socket;
  };

  useAuthStore.setState({
    token: "cashier-auth-token",
    user: { id: "cashier-user", role: ROLES.CASHIER },
    isAuthInitialized: true
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  const Harness = () => {
    useDashboardSync(eventNames, refresh);
    return null;
  };
  await act(async () => {
    root.render(
      React.createElement(
        RealtimeProvider,
        { socketFactory },
        React.createElement(Harness)
      )
    );
  });
  await flush();

  assert.equal(socketFactoryCalls, 1);
  assert.equal(socket.factoryArgs[1].auth.token, "cashier-auth-token");
  assert.equal(socket.connectCalls, 1);
  assert.equal(socket.handlers.has(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED), false);
  assert.equal(socket.handlers.has("notifications:new"), false);
  assert.equal(socket.onCounts.get(DASHBOARD_EVENTS.INVENTORY_CHANGED), 1);

  await act(async () => {
    socket.trigger("connect");
    socket.trigger(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED);
    socket.trigger(DASHBOARD_EVENTS.INVENTORY_CHANGED);
    await Promise.resolve();
  });
  assert.deepEqual(refreshCalls, ["refresh"]);
  await unmount();
  assert.equal(socket.handlers.size, 0);
});

test("events deduplicate in-flight refetches and reconnect refreshes subscriptions", async () => {
  const socket = makeSocket();
  let resolveRefresh;
  let refreshCalls = 0;
  const refresh = () => {
    refreshCalls += 1;
    return new Promise((resolve) => {
      resolveRefresh = resolve;
    });
  };
  const eventNames = [
    DASHBOARD_EVENTS.INVENTORY_CHANGED,
    DASHBOARD_EVENTS.PRODUCTS_CHANGED
  ];
  await mount({
    role: ROLES.ADMIN,
    socket,
    eventNames,
    refresh
  });

  assert.equal(socket.onCounts.get(DASHBOARD_EVENTS.INVENTORY_CHANGED), 1);
  assert.equal(socket.onCounts.get(DASHBOARD_EVENTS.PRODUCTS_CHANGED), 1);
  await act(async () => {
    socket.trigger("connect");
    socket.trigger(DASHBOARD_EVENTS.INVENTORY_CHANGED);
    socket.trigger(DASHBOARD_EVENTS.INVENTORY_CHANGED);
    await Promise.resolve();
  });
  assert.equal(refreshCalls, 1);

  resolveRefresh();
  await flush();
  await act(async () => {
    socket.trigger("disconnect");
    socket.trigger("connect");
    await Promise.resolve();
  });
  assert.equal(refreshCalls, 2);
  resolveRefresh();
  await flush();

  await unmount();
  const callsAfterUnmount = refreshCalls;
  socket.trigger(DASHBOARD_EVENTS.INVENTORY_CHANGED);
  await flush();
  assert.equal(refreshCalls, callsAfterUnmount);
  assert.equal(socket.handlers.size, 0);
  assert.equal(socket.disconnectCalls, 1);
});

test("dashboard subscriptions only dispatch events authorized for each role", async () => {
  for (const role of [ROLES.ADMIN, ROLES.STORE_MANAGER, ROLES.CASHIER]) {
    const socket = makeSocket();
    let refreshCount = 0;
    await mount({
      role,
      socket,
      eventNames: Object.values(DASHBOARD_EVENTS),
      refresh: () => {
        refreshCount += 1;
      }
    });

    for (const eventName of Object.values(DASHBOARD_EVENTS)) {
      const before = refreshCount;
      socket.trigger(eventName);
      await flush();
      const allowed = DASHBOARD_EVENT_ROLES[eventName].includes(role);
      assert.equal(
        refreshCount === before + 1,
        allowed,
        `${role} ${allowed ? "receives" : "does not receive"} ${eventName}`
      );
      assert.equal(socket.onCounts.get(eventName) || 0, allowed ? 1 : 0);
    }

    await unmount();
    assert.equal(socket.handlers.size, 0);
  }
});

test("StrictMode effect replay reuses one socket client and connects once", async () => {
  const socket = makeSocket();
  socket.disconnect = () => {
    socket.disconnectCalls += 1;
  };
  let socketFactoryCalls = 0;
  const socketFactory = () => {
    socketFactoryCalls += 1;
    return socket;
  };
  useAuthStore.setState({
    token: "admin-auth-token",
    user: { id: "admin-user", role: ROLES.ADMIN },
    isAuthInitialized: true
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);

  await act(async () => {
    root.render(
      React.createElement(
        React.StrictMode,
        null,
        React.createElement(RealtimeProvider, { socketFactory })
      )
    );
  });
  await flush();

  assert.equal(socketFactoryCalls, 1);
  assert.equal(socket.connectCalls, 1);
  assert.equal(socket.handlers.get("connect")?.size, 1);

  await unmount();
  assert.equal(socket.handlers.size, 0);
});

test("socket waits for auth initialization and reconnects once with the latest login token", async () => {
  const socket = makeSocket();
  let socketFactoryCalls = 0;
  const socketFactory = (...args) => {
    socketFactoryCalls += 1;
    socket.factoryArgs = args;
    return socket;
  };
  const refresh = () => {};
  const Harness = () => {
    useDashboardSync([DASHBOARD_EVENTS.INVENTORY_CHANGED], refresh);
    return null;
  };

  useAuthStore.setState({
    token: "previous-admin-token",
    user: { id: "admin-user", role: ROLES.ADMIN },
    isAuthInitialized: false
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      React.createElement(
        RealtimeProvider,
        { socketFactory },
        React.createElement(Harness)
      )
    );
  });
  await flush();
  assert.equal(socketFactoryCalls, 0);

  await act(async () => {
    useAuthStore.setState({ isAuthInitialized: true });
  });
  await flush();
  assert.equal(socketFactoryCalls, 1);
  assert.equal(socket.factoryArgs[1].auth.token, "previous-admin-token");
  assert.equal(socket.factoryArgs[1].reconnection, true);
  assert.equal(socket.factoryArgs[1].reconnectionAttempts, Infinity);
  assert.equal(socket.connectCalls, 1);
  assert.equal(socket.handlers.get(DASHBOARD_EVENTS.INVENTORY_CHANGED)?.size, 1);

  await act(async () => {
    useAuthStore.getState().clearAuth();
  });
  assert.equal(socket.disconnectCalls, 1);
  assert.equal(socket.handlers.size, 0);

  await act(async () => {
    useAuthStore.getState().setAuth({
      token: "new-store-manager-token",
      user: { id: "manager-user", role: ROLES.STORE_MANAGER }
    });
  });
  await flush();

  assert.equal(socketFactoryCalls, 1);
  assert.equal(socket.auth.token, "new-store-manager-token");
  assert.equal(socket.connectCalls, 2);
  assert.equal(socket.handlers.get(DASHBOARD_EVENTS.INVENTORY_CHANGED)?.size, 1);
  assert.equal(socket.handlers.get(DASHBOARD_EVENTS.PURCHASE_ORDERS_CHANGED)?.size, 1);

  await unmount();
  assert.equal(socket.disconnectCalls, 2);
  assert.equal(socket.handlers.size, 0);
});
