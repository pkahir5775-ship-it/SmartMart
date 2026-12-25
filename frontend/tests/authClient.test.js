import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

let dom;
let vite;
let axiosClient;
let useAuthStore;
let originalAdapter;
let originalNavigatorDescriptor;

const response = (config, data) => ({
  data: { statusCode: 200, success: true, data, message: "OK" },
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
  globalThis.localStorage = dom.window.localStorage;
  originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "navigator"
  );
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: dom.window.navigator
  });

  vite = await createServer({
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    appType: "custom",
    logLevel: "error",
    server: { middlewareMode: true, ws: false }
  });
  ({ axiosClient } = await vite.ssrLoadModule("/src/api/axiosClient.js"));
  ({ useAuthStore } = await vite.ssrLoadModule("/src/store/useAuthStore.js"));
  originalAdapter = axiosClient.defaults.adapter;
});

after(async () => {
  if (useAuthStore) useAuthStore.getState().clearAuth();
  if (axiosClient) axiosClient.defaults.adapter = originalAdapter;
  if (vite) await vite.close();
  dom?.window.close();
  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.localStorage;
  if (originalNavigatorDescriptor) {
    Object.defineProperty(globalThis, "navigator", originalNavigatorDescriptor);
  } else {
    delete globalThis.navigator;
  }
});

test("login tokens authorize protected requests for every application role", async () => {
  const roles = [
    { role: "Admin", id: "000000000000000000000001" },
    { role: "StoreManager", id: "000000000000000000000002" },
    { role: "Cashier", id: "000000000000000000000003" }
  ];
  const protectedPaths = [
    "/sales",
    "/sales-returns",
    "/inventory/overview",
    "/held-bills",
    "/auth/me"
  ];
  const requests = [];
  let currentFixture;

  axiosClient.defaults.adapter = async (config) => {
    if (config.url === "/auth/login") {
      return response(config, currentFixture);
    }
    requests.push({
      path: config.url,
      authorization: config.headers.Authorization
    });
    return response(config, {});
  };

  for (const { role, id } of roles) {
    await useAuthStore.getState().clearAuth();
    const token = `test-token-${role}`;
    const user = { id, role };
    currentFixture = { token, user };

    await useAuthStore.getState().login({
      email: `${role.toLowerCase()}@smartmart.test`,
      password: "password123"
    });
    for (const path of protectedPaths) {
      await axiosClient.get(path);
    }

    assert.equal(useAuthStore.getState().token, token);
    assert.equal(useAuthStore.getState().user.role, role);
    assert.equal(
      JSON.parse(localStorage.getItem("smartmart-auth")).state.token,
      token
    );
  }

  assert.deepEqual(
    requests.map(({ path, authorization }) => [path, authorization]),
    roles.flatMap(({ role }) =>
      protectedPaths.map((path) => [path, `Bearer test-token-${role}`])
    )
  );
});

test("a stale bootstrap 401 cannot clear a newer login session", async () => {
  const previousToken = "stale-bootstrap-token";
  const currentToken = "new-login-token";
  const currentUser = {
    id: "000000000000000000000004",
    role: "Cashier"
  };
  let rejectStaleRequest;

  axiosClient.defaults.adapter = (config) => {
    if (config.url === "/auth/me") {
      return new Promise((_resolve, reject) => {
        rejectStaleRequest = () => {
          const error = new Error("Session expired.");
          error.config = config;
          error.response = {
            status: 401,
            data: { message: "Session expired." },
            config
          };
          reject(error);
        };
      });
    }
    if (config.url === "/auth/login") {
      return Promise.resolve(
        response(config, { token: currentToken, user: currentUser })
      );
    }
    throw new Error(`Unexpected request: ${config.url}`);
  };

  useAuthStore.setState({
    token: previousToken,
    user: { id: "000000000000000000000005", role: "Admin" },
    isBootstrapping: false,
    isVerifyingSession: false
  });
  const bootstrap = useAuthStore.getState().bootstrapAuth();
  for (let attempt = 0; attempt < 10 && !rejectStaleRequest; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  assert.equal(typeof rejectStaleRequest, "function");

  await useAuthStore.getState().login({
    email: "cashier@smartmart.test",
    password: "password123"
  });
  rejectStaleRequest();
  await bootstrap;

  assert.equal(useAuthStore.getState().token, currentToken);
  assert.equal(useAuthStore.getState().user.role, "Cashier");
  assert.equal(useAuthStore.getState().isVerifyingSession, false);
});

test("concurrent auth bootstrap calls share one session verification request", async () => {
  const user = {
    id: "000000000000000000000006",
    role: "StoreManager"
  };
  let requestCount = 0;
  axiosClient.defaults.adapter = async (config) => {
    assert.equal(config.url, "/auth/me");
    requestCount += 1;
    return response(config, { user });
  };

  useAuthStore.setState({
    token: "persisted-session-token",
    user,
    isBootstrapping: false,
    isVerifyingSession: false,
    isAuthInitialized: false
  });

  await Promise.all([
    useAuthStore.getState().bootstrapAuth(),
    useAuthStore.getState().bootstrapAuth()
  ]);

  assert.equal(requestCount, 1);
  assert.equal(useAuthStore.getState().user.role, "StoreManager");
  assert.equal(useAuthStore.getState().isAuthInitialized, true);
});

test("an expired persisted token is cleared after session verification fails", async () => {
  axiosClient.defaults.adapter = async (config) => {
    const error = new Error("Session expired.");
    error.config = config;
    error.response = {
      status: 401,
      data: { message: "Session expired." },
      config
    };
    throw error;
  };
  useAuthStore.setState({
    token: "expired-session-token",
    user: { id: "000000000000000000000007", role: "Admin" },
    isBootstrapping: false,
    isVerifyingSession: false,
    isAuthInitialized: false
  });

  await useAuthStore.getState().bootstrapAuth();

  assert.equal(useAuthStore.getState().token, null);
  assert.equal(useAuthStore.getState().user, null);
  assert.equal(useAuthStore.getState().isAuthInitialized, true);
});

test("logout disconnects local auth immediately but sends the captured token to the API", async () => {
  const token = "logout-session-token";
  useAuthStore.setState({
    token,
    user: { id: "000000000000000000000008", role: "Admin" },
    isBootstrapping: false,
    isVerifyingSession: false,
    isAuthInitialized: true
  });
  let resolveLogout;
  let logoutAuthorization;
  axiosClient.defaults.adapter = (config) => {
    assert.equal(config.url, "/auth/logout");
    logoutAuthorization = config.headers.Authorization;
    return new Promise((resolve) => {
      resolveLogout = () => resolve(response(config, { loggedOut: true }));
    });
  };

  const logoutRequest = useAuthStore.getState().logout();
  assert.equal(useAuthStore.getState().token, null);
  assert.equal(useAuthStore.getState().user, null);
  for (let attempt = 0; attempt < 10 && !resolveLogout; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  assert.equal(logoutAuthorization, `Bearer ${token}`);
  resolveLogout();
  await logoutRequest;
  assert.equal(useAuthStore.getState().token, null);
});
