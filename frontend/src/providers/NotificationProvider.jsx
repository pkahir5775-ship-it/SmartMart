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
  const enabled =
    Boolean(token) && [ROLES.ADMIN, ROLES.STORE_MANAGER].includes(role);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState("");
  const notificationIdsRef = useRef(new Set());
  const readInFlightRef = useRef(new Set());
  const markAllInFlightRef = useRef(false);

  const loadNotifications = useCallback(async () => {
    if (!enabled) return;
    try {
      const response = await getNotifications({ page: 1, limit: MAX_NOTIFICATIONS });
      const loaded = response.data.notifications || [];
      notificationIdsRef.current = new Set(loaded.map((item) => item._id));
      setNotifications(loaded);
      setUnreadCount(response.data.unreadCount || 0);
      setError("");
    } catch (requestError) {
      setError(requestError.message || "Unable to load notifications.");
    } finally {
      setIsLoading(false);
    }
  }, [enabled]);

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
      isLoading,
      error,
      connected,
      loadNotifications,
      markRead,
      markAllRead
    }),
    [
      enabled,
      notifications,
      unreadCount,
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
