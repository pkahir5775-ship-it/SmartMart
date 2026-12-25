import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { io } from "socket.io-client";
import {
  DASHBOARD_EVENT_NAMES,
  DASHBOARD_EVENT_ROLES
} from "../constants/dashboardEvents";
import { ALL_ROLES, ROLES } from "../constants/roles";
import { useAuthStore } from "../store/useAuthStore";
import { RealtimeContext } from "./RealtimeContext";

const NOTIFICATION_EVENT = "notifications:new";
const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (import.meta.env.DEV
    ? "http://localhost:9925"
    : "https://smartmart-yg1b.onrender.com");
export const RealtimeProvider = ({ children, socketFactory = io }) => {
  const token = useAuthStore((state) => state.token);
  const role = useAuthStore((state) => state.user?.role);
  const isAuthInitialized = useAuthStore((state) => state.isAuthInitialized);
  const enabled =
    isAuthInitialized && Boolean(token) && ALL_ROLES.includes(role);
  const [connected, setConnected] = useState(false);
  const [reconnectCount, setReconnectCount] = useState(0);
  const socketHandlersRef = useRef(new Map());
  const dashboardSubscriptionsRef = useRef(new Map());
  const inFlightRefreshesRef = useRef(new Map());
  const socketRef = useRef(null);
  const socketFactoryRef = useRef(socketFactory);

  const subscribeSocketEvent = useCallback((eventName, handler) => {
    let handlers = socketHandlersRef.current.get(eventName);
    if (!handlers) {
      handlers = new Map();
      socketHandlersRef.current.set(eventName, handlers);
    }
    handlers.set(handler, (handlers.get(handler) || 0) + 1);

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      const currentHandlers = socketHandlersRef.current.get(eventName);
      if (!currentHandlers) return;
      const count = currentHandlers.get(handler) || 0;
      if (count > 1) {
        currentHandlers.set(handler, count - 1);
      } else {
        currentHandlers.delete(handler);
      }
      if (currentHandlers.size === 0) {
        socketHandlersRef.current.delete(eventName);
      }
    };
  }, []);

  const requestDashboardRefresh = useCallback((refresh) => {
    const activeRequest = inFlightRefreshesRef.current.get(refresh);
    if (activeRequest) return activeRequest;

    const request = Promise.resolve().then(refresh);
    inFlightRefreshesRef.current.set(refresh, request);
    const clearRequest = () => {
      if (inFlightRefreshesRef.current.get(refresh) === request) {
        inFlightRefreshesRef.current.delete(refresh);
      }
    };
    request.then(clearRequest, clearRequest);
    return request;
  }, []);

  const subscribeDashboardEvents = useCallback(
    (eventNames, refresh) => {
      if (typeof refresh !== "function") {
        throw new TypeError("A dashboard refresh callback is required.");
      }
      const unknownEvents = eventNames.filter(
        (eventName) => !Object.hasOwn(DASHBOARD_EVENT_ROLES, eventName)
      );
      if (unknownEvents.length > 0) {
        throw new Error(
          `Unsupported dashboard event subscription: ${unknownEvents.join(", ")}`
        );
      }
      const allowedEvents = [...new Set(eventNames)].filter(
        (eventName) =>
          DASHBOARD_EVENT_ROLES[eventName]?.includes(role)
      );
      let subscription = dashboardSubscriptionsRef.current.get(refresh);
      if (!subscription) {
        subscription = {
          eventCounts: new Map(),
          removeHandlers: new Map(),
          registrations: 0,
          handler: () => {
            void requestDashboardRefresh(refresh);
          }
        };
        dashboardSubscriptionsRef.current.set(refresh, subscription);
      }

      subscription.registrations += 1;
      allowedEvents.forEach((eventName) => {
        const eventCount = subscription.eventCounts.get(eventName) || 0;
        if (eventCount === 0) {
          subscription.removeHandlers.set(
            eventName,
            subscribeSocketEvent(eventName, subscription.handler)
          );
        }
        subscription.eventCounts.set(eventName, eventCount + 1);
      });

      let active = true;
      return () => {
        if (!active) return;
        active = false;
        subscription.registrations -= 1;
        allowedEvents.forEach((eventName) => {
          const eventCount = subscription.eventCounts.get(eventName) || 0;
          if (eventCount > 1) {
            subscription.eventCounts.set(eventName, eventCount - 1);
            return;
          }
          subscription.eventCounts.delete(eventName);
          subscription.removeHandlers.get(eventName)?.();
          subscription.removeHandlers.delete(eventName);
        });
        if (subscription.registrations === 0) {
          dashboardSubscriptionsRef.current.delete(refresh);
        }
      };
    },
    [requestDashboardRefresh, role, subscribeSocketEvent]
  );

  useEffect(() => {
    if (!enabled) return undefined;

    if (!socketRef.current || socketFactoryRef.current !== socketFactory) {
      socketRef.current = socketFactory(SOCKET_URL, {
        withCredentials: true,
        autoConnect: false,
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 500,
        reconnectionDelayMax: 5000,
        timeout: 10000,
        auth: { token }
      });
      socketFactoryRef.current = socketFactory;
    }
    const socket = socketRef.current;
    socket.auth = { token };
    const eventNames = DASHBOARD_EVENT_NAMES.filter((eventName) =>
      DASHBOARD_EVENT_ROLES[eventName]?.includes(role)
    );
    if ([ROLES.ADMIN, ROLES.STORE_MANAGER].includes(role)) {
      eventNames.push(NOTIFICATION_EVENT);
    }

    const dispatch = (eventName) => (payload) => {
      const handlers = socketHandlersRef.current.get(eventName);
      if (!handlers) return;
      for (const handler of handlers.keys()) {
        handler(payload);
      }
    };
    const socketEventHandlers = new Map(
      eventNames.map((eventName) => [eventName, dispatch(eventName)])
    );
    let hasConnected = false;
    const handleConnect = () => {
      setConnected(true);
      if (hasConnected) {
        setReconnectCount((count) => count + 1);
        for (const refresh of dashboardSubscriptionsRef.current.keys()) {
          void requestDashboardRefresh(refresh);
        }
      }
      hasConnected = true;
    };
    const handleDisconnect = () => setConnected(false);

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socketEventHandlers.forEach((handler, eventName) => {
      socket.on(eventName, handler);
    });
    let active = true;
    // Let StrictMode's setup-cleanup replay cancel the obsolete initial connection.
    const connectTimer = setTimeout(() => {
      if (active) socket.connect();
    }, 0);

    return () => {
      active = false;
      clearTimeout(connectTimer);
      socket.disconnect();
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socketEventHandlers.forEach((handler, eventName) => {
        socket.off(eventName, handler);
      });
      setConnected(false);
    };
  }, [enabled, requestDashboardRefresh, role, socketFactory, token]);

  const value = useMemo(
    () => ({
      connected: enabled && connected,
      reconnectCount,
      subscribeSocketEvent,
      subscribeDashboardEvents
    }),
    [
      connected,
      enabled,
      reconnectCount,
      subscribeDashboardEvents,
      subscribeSocketEvent
    ]
  );

  return (
    <RealtimeContext.Provider value={value}>
      {children}
    </RealtimeContext.Provider>
  );
};
