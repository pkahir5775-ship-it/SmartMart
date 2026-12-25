import { Bell, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ROLES } from "../../constants/roles";
import { getNotifications } from "../../api/notifications.api";
import { useNotifications } from "../../providers/NotificationContext";
import { useAuthStore } from "../../store/useAuthStore";
import { openNotification } from "../../utils/notificationNavigation";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PageBanner } from "../../components/common/PageHeader";
import { PageTransition } from "../../components/motion/PageTransition";
import { Pagination } from "../../components/common/Pagination";

const formatDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
};

export const NotificationsPage = () => {
  const navigate = useNavigate();
  const token = useAuthStore((state) => state.token);
  const role = useAuthStore((state) => state.user?.role);
  const isAuthInitialized = useAuthStore((state) => state.isAuthInitialized);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [pageItems, setPageItems] = useState([]);
  const [loadedPage, setLoadedPage] = useState(0);
  const [pagination, setPagination] = useState(null);
  const [pageError, setPageError] = useState("");
  const [actionError, setActionError] = useState("");
  const {
    notifications,
    unreadCount,
    pagination: firstPagePagination,
    isLoading,
    error,
    loadNotifications,
    markRead,
    markAllRead
  } = useNotifications();
  const canLoadNotifications =
    isAuthInitialized &&
    Boolean(token) &&
    [ROLES.ADMIN, ROLES.STORE_MANAGER].includes(role);
  const pageLoading = canLoadNotifications && page > 1 && loadedPage !== page;

  useEffect(() => {
    if (!canLoadNotifications) return undefined;
    if (page === 1) {
      return undefined;
    }

    let active = true;
    getNotifications({ page, limit: 20 })
      .then((response) => {
        if (!active) return;
        setPageItems(response.data.notifications || []);
        setPagination(response.data.pagination || null);
        setLoadedPage(page);
        setPageError("");
      })
      .catch((requestError) => {
        if (active) {
          setPageError(requestError.message || "Unable to load notifications.");
        }
      });
    return () => {
      active = false;
    };
  }, [canLoadNotifications, isAuthInitialized, page, refreshKey, role, token]);

  const refresh = () => {
    if (page > 1) setRefreshKey((key) => key + 1);
    void loadNotifications();
  };
  const displayedNotifications =
    page === 1 ? notifications : canLoadNotifications ? pageItems : [];
  const displayedPagination = page === 1 ? firstPagePagination : pagination;
  const handleRead = async (item) => {
    setActionError("");
    try {
      const updated = await markRead(item._id, !item.isRead);
      if (updated && page > 1) {
        setPageItems((items) =>
          items.map((current) => (current._id === item._id ? updated : current))
        );
      }
    } catch (requestError) {
      setActionError(requestError.message || "Unable to update notification.");
    }
  };
  const handleOpen = async (item) => {
    setActionError("");
    try {
      const navigated = await openNotification(item, role, {
        markRead,
        navigate
      });
      if (!item.isRead && page > 1) {
        setPageItems((items) =>
          items.map((current) =>
            current._id === item._id
              ? { ...current, isRead: true, readAt: new Date().toISOString() }
              : current
          )
        );
      }
      if (!navigated) {
        setActionError("This notification has no available destination.");
      }
    } catch (requestError) {
      setActionError(requestError.message || "Unable to open notification.");
    }
  };
  const handleMarkAllRead = async () => {
    setActionError("");
    try {
      await markAllRead();
      setPageItems((items) =>
        items.map((item) => ({
          ...item,
          isRead: true,
          readAt: item.readAt || new Date().toISOString()
        }))
      );
    } catch (requestError) {
      setActionError(requestError.message || "Unable to update notifications.");
    }
  };

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-7xl space-y-5 sm:space-y-6">
        <PageBanner
          title="Notifications"
          subtitle="Low-stock, expiry, sales, purchasing, and supplier payment updates."
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={refresh} disabled={isLoading}>
                <RefreshCw className={`h-4 w-4 ${isLoading || pageLoading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              <Button
                onClick={handleMarkAllRead}
                disabled={unreadCount === 0}
              >
                Mark all read
              </Button>
            </div>
          }
        />
        {(error || pageError) && (
          <ErrorState message={pageError || error} onRetry={refresh} />
        )}
        {actionError && (
          <p role="alert" className="text-sm font-medium text-danger-700">{actionError}</p>
        )}
        {displayedNotifications.length === 0 && !isLoading && !pageLoading ? (
          <EmptyState
            icon={Bell}
            title="No notifications yet"
            description="Important store updates will appear here."
          />
        ) : (
          <section
            aria-label="Notification list"
            className="space-y-3"
            data-pagination-content="notifications"
          >
            {displayedNotifications.map((item) => (
              <article
                key={item._id}
                className={`rounded-card border p-4 shadow-card transition-colors sm:p-5 ${
                  item.isRead
                    ? "border-outline bg-surface"
                    : "border-primary-200 bg-primary-50/45"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {!item.isRead && (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-primary-600" />
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpen(item)}
                        className="text-left text-sm font-semibold text-content hover:text-primary-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                      >
                        {item.title}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpen(item)}
                      className="mt-1 block w-full text-left text-sm leading-6 text-neutral-600 hover:text-content"
                    >
                      {item.message}
                      <span className="mt-2 block text-xs text-content-muted">
                        {formatDate(item.createdAt)}
                      </span>
                    </button>
                  </div>
                  {!item.isRead && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="shrink-0 self-start"
                      onClick={() => handleRead(item)}
                    >
                      Mark as read
                    </Button>
                  )}
                </div>
              </article>
            ))}
          </section>
        )}
        {displayedPagination?.totalPages > 1 && (
          <Pagination
            page={page}
            totalPages={displayedPagination.totalPages}
            total={displayedPagination.total}
            onPageChange={setPage}
            disabled={pageLoading}
            scopeId="notifications"
          />
        )}
      </div>
    </PageTransition>
  );
};
