import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from "../api/notifications.api";
import { useSocket } from "../hooks/useSocket";
import { ROLES } from "../constants/roles";
import { useAuthStore } from "../store/useAuthStore";
import {
  MAX_NOTIFICATIONS,
  mergeNotificationList
} from "../utils/notifications.utils";
import { NotificationContext } from "./NotificationContext";

export const NotificationProvider = ({ children }) => {
  const token = useAuthStore((state) => state.token);
  const role = useAuthStore((state) => state.user?.role);
  const isAuthInitialized = useAuthStore((state) => state.isAuthInitialized);
  const enabled =
    isAuthInitialized &&
    Boolean(token) &&
    [ROLES.ADMIN, ROLES.STORE_MANAGER].includes(role);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pagination, setPagination] = useState(null);
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState("");
  const notificationIdsRef = useRef(new Set());
  const readInFlightRef = useRef(new Set());
  const markAllInFlightRef = useRef(false);

  const loadNotifications = useCallback(async () => {
    if (!enabled) return;
    const requestToken = token;
    setIsLoading(true);
    try {
      const response = await getNotifications({ page: 1, limit: MAX_NOTIFICATIONS });
      if (useAuthStore.getState().token !== requestToken) return;
      const loaded = response.data.notifications || [];
      notificationIdsRef.current = new Set(loaded.map((item) => item._id));
      setNotifications(loaded);
      setUnreadCount(response.data.unreadCount || 0);
      setPagination(response.data.pagination || null);
      setError("");
    } catch (requestError) {
      if (useAuthStore.getState().token !== requestToken) return;
      setError(requestError.message || "Unable to load notifications.");
    } finally {
      if (useAuthStore.getState().token === requestToken) {
        setIsLoading(false);
      }
    }
  }, [enabled, token]);

  const handleIncomingNotification = useCallback((notification) => {
    if (!notification?._id || notificationIdsRef.current.has(notification._id)) return;
    notificationIdsRef.current.add(notification._id);
    setNotifications((current) => mergeNotificationList(current, notification));
    if (!notification.isRead) setUnreadCount((current) => current + 1);
    setError("");
  }, []);
  const notificationsRef = useRef(notifications);
  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);
  const { connected, reconnectCount } = useSocket(
    enabled,
    handleIncomingNotification
  );

  useEffect(() => {
    if (!enabled) {
      notificationIdsRef.current.clear();
      return;
    }
    const timer = setTimeout(() => void loadNotifications(), 0);
    return () => clearTimeout(timer);
  }, [enabled, loadNotifications]);

  useEffect(() => {
    if (!connected || reconnectCount === 0) return undefined;
    const timer = setTimeout(() => void loadNotifications(), 0);
    return () => clearTimeout(timer);
  }, [connected, loadNotifications, reconnectCount]);

  const markRead = useCallback(
    async (notificationId, knownUnread = false) => {
      if (readInFlightRef.current.has(notificationId)) return;
      readInFlightRef.current.add(notificationId);
      const current = notificationsRef.current.find(
        (item) => item._id === notificationId
      );
      if ((!current && !knownUnread) || current?.isRead) {
        readInFlightRef.current.delete(notificationId);
        return;
      }
      const wasUnread = current ? !current.isRead : knownUnread;
      setError("");
      try {
        const response = await markNotificationRead(notificationId);
        setNotifications((items) =>
          items.map((item) =>
            item._id === notificationId ? response.data.notification : item
          )
        );
        if (wasUnread) setUnreadCount((count) => Math.max(0, count - 1));
        return response.data.notification;
      } catch (requestError) {
        setError(requestError.message || "Unable to update notification.");
        throw requestError;
      } finally {
        readInFlightRef.current.delete(notificationId);
      }
    },
    []
  );

  const markAllRead = useCallback(async () => {
    if (markAllInFlightRef.current) return;
    markAllInFlightRef.current = true;
    setError("");
    try {
      await markAllNotificationsRead();
      setNotifications((items) =>
        items.map((item) => ({
          ...item,
          isRead: true,
          readAt: item.readAt || new Date().toISOString()
        }))
      );
      setUnreadCount(0);
    } catch (requestError) {
      setError(requestError.message || "Unable to update notifications.");
      throw requestError;
    } finally {
      markAllInFlightRef.current = false;
    }
  }, []);

  const value = useMemo(
    () => ({
      notifications: enabled ? notifications : [],
      unreadCount: enabled ? unreadCount : 0,
      pagination: enabled ? pagination : null,
      isLoading: enabled && isLoading,
      error: enabled ? error : "",
      connected,
      loadNotifications,
      markRead,
      markAllRead
    }),
    [
      enabled,
      notifications,
      unreadCount,
      pagination,
      isLoading,
      error,
      connected,
      loadNotifications,
      markRead,
      markAllRead
    ]
  );
  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};
