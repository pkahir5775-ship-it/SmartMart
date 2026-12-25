import { useState } from "react";
import { Bell } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { Dropdown } from "./Dropdown";
import { useNotifications } from "../../providers/NotificationContext";
import { useAuthStore } from "../../store/useAuthStore";
import { openNotification } from "../../utils/notificationNavigation";

const formatNotificationTime = (date) => {
  if (!date) return "";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "short",
    timeStyle: "short"
  }).format(parsed);
};

export const NotificationBell = () => {
  const navigate = useNavigate();
  const role = useAuthStore((state) => state.user?.role);
  const {
    notifications,
    unreadCount,
    isLoading,
    error,
    markRead,
    markAllRead
  } = useNotifications();
  const [actionError, setActionError] = useState("");
  const latestNotifications = notifications.slice(0, 6);

  const openOne = async (item, closeMenu) => {
    setActionError("");
    try {
      const navigated = await openNotification(item, role, {
        markRead,
        navigate
      });
      if (navigated) closeMenu();
      else setActionError("This notification has no available destination.");
    } catch (requestError) {
      setActionError(requestError.message || "Unable to open notification.");
    }
  };

  const readAll = async () => {
    setActionError("");
    try {
      await markAllRead();
    } catch (requestError) {
      setActionError(requestError.message || "Unable to update notifications.");
    }
  };

  return (
    <Dropdown
      widthClass="w-[min(90vw,24rem)]"
      className="shrink-0"
      trigger={(isOpen) => (
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
          className={`relative inline-flex h-10 w-10 items-center justify-center rounded-control border text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
            isOpen ? "border-primary-200 bg-primary-50/60 text-primary-700" : "border-outline bg-surface"
          }`}
        >
          <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
          {unreadCount > 0 && (
            <motion.span
              key={unreadCount}
              initial={{ scale: 0.7 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 520, damping: 24 }}
              className="absolute -top-1.5 -right-1.5 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-b from-primary-500 to-primary-700 px-1 text-[10px] font-bold text-white shadow-xs ring-2 ring-surface tabular-nums"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </motion.span>
          )}
        </motion.button>
      )}
    >
      {(closeMenu) => (
        <div>
          <div className="flex items-center justify-between gap-2 px-2.5 py-2.5">
            <div>
              <p className="text-sm font-semibold text-content">Notifications</p>
              <p className="text-xs text-content-muted">
                {unreadCount} unread
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={readAll}
                className="rounded-control px-2.5 py-1 text-xs font-semibold text-primary-700 transition-colors hover:bg-primary-50"
              >
                Mark all read
              </button>
            )}
          </div>
          {(error || actionError) && (
            <p role="alert" className="px-2.5 pb-2 text-xs text-danger-700">
              {actionError || error}
            </p>
          )}
          <div className="no-scrollbar max-h-80 space-y-1 overflow-y-auto overscroll-contain">
            {isLoading && notifications.length === 0 ? (
              <p className="px-2.5 py-5 text-center text-xs text-content-muted">
                Loading notifications…
              </p>
            ) : latestNotifications.length === 0 ? (
              <p className="px-2.5 py-5 text-center text-xs text-content-muted">
                You’re all caught up.
              </p>
            ) : (
              latestNotifications.map((item) => (
                <button
                  type="button"
                  key={item._id}
                  onClick={() => openOne(item, closeMenu)}
                  className={`block w-full rounded-control px-2.5 py-2.5 text-left transition-colors ${
                    item.isRead ? "hover:bg-neutral-50" : "bg-primary-50/70 hover:bg-primary-50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-content">
                      {item.title}
                    </span>
                    {!item.isRead && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary-600" />
                    )}
                  </div>
                  <span className="mt-1 block text-xs leading-relaxed text-neutral-600">
                    {item.message}
                  </span>
                  <span className="mt-1.5 block text-[11px] text-neutral-400">
                    {formatNotificationTime(item.createdAt)}
                  </span>
                </button>
              ))
            )}
          </div>
          <div className="mt-1 border-t border-neutral-100 pt-1.5">
            <Link
              to="/notifications"
              onClick={closeMenu}
              className="block rounded-control px-2.5 py-2 text-center text-xs font-semibold text-primary-700 transition-colors hover:bg-primary-50"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </Dropdown>
  );
};
