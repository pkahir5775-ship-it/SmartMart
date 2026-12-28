import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import {
  ChevronDown,
  ChevronRight,
  KeyRound,
  LogOut,
  Menu,
  ShoppingBag,
  ShoppingCart,
  User
} from "lucide-react";
import { ADMIN_NAV_ITEMS } from "../../constants/navigation";
import { useAuthStore } from "../../store/useAuthStore";
import { Dropdown } from "../common/Dropdown";
import { Badge } from "../common/Badge";
import { NotificationBell } from "../common/NotificationBell";

const todayLabel = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short"
}).format(new Date());

export const AdminNavbar = ({ onOpenMobileNav }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const reducedMotion = useReducedMotion();

  const activeNav = ADMIN_NAV_ITEMS.find(
    (item) => item.path === location.pathname
  );
  const pageTitle =
    activeNav?.label ||
    (location.pathname === "/change-password"
      ? "Change Password"
      : location.pathname.startsWith("/sales/")
        ? "Sale Details"
        : location.pathname === "/returns/new"
          ? "New Sales Return"
          : "Admin Portal");

  const handleLogout = async (closeMenu) => {
    closeMenu?.();
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <header
      data-mobile-fixed-navbar
      className="fixed inset-x-0 top-0 z-30 flex min-h-16 shrink-0 items-center justify-between gap-1.5 border-b border-outline/90 bg-surface/90 pt-[env(safe-area-inset-top)] pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))] shadow-[0_1px_2px_rgb(15_23_42_/_0.03)] backdrop-blur-xl sm:gap-3 sm:px-5 lg:sticky lg:inset-x-auto lg:top-0 lg:px-6"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-transparent text-neutral-600 transition-colors hover:border-outline hover:bg-neutral-100/80 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-2 lg:hidden">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 text-white shadow-xs">
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] leading-3 text-content-muted">
              SmartMart
            </p>
            <p className="truncate text-sm font-bold leading-4 text-content">
              {pageTitle}
            </p>
          </div>
        </div>

        <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm lg:flex">
          <Link
            to="/dashboard"
            className="shrink-0 font-medium text-content-muted transition-colors hover:text-primary-700 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            SmartMart
          </Link>
          <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-neutral-300" />
          <motion.span
            key={pageTitle}
            initial={reducedMotion ? false : { opacity: 0, x: -4 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.16, ease: "easeOut" }}
            aria-current="page"
            className="max-w-[min(36vw,380px)] truncate rounded-lg bg-primary-50/90 px-2.5 py-1 text-[13px] font-semibold text-primary-700 ring-1 ring-inset ring-primary-200/60"
          >
            {pageTitle}
          </motion.span>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
        <span className="hidden items-center gap-1.5 rounded-lg border border-outline/80 bg-surface-muted/80 px-2.5 py-1.5 text-xs font-medium text-neutral-600 xl:inline-flex">
          <span className="h-1.5 w-1.5 rounded-full bg-success-600" aria-hidden="true" />
          {todayLabel}
        </span>

        <Link
          to="/pos"
          className="hidden h-10 items-center gap-1.5 rounded-xl bg-gradient-to-b from-primary-600 to-primary-700 px-3.5 text-xs font-semibold text-white shadow-[0_1px_2px_rgb(67_56_202_/_0.25),0_4px_10px_-3px_rgb(79_70_229_/_0.4)] ring-1 ring-inset ring-white/15 transition-all hover:from-primary-500 hover:to-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 sm:inline-flex"
        >
          <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
          POS Billing
        </Link>

        <NotificationBell />

        <Dropdown
          widthClass="w-64"
          trigger={(isOpen) => (
            <button
              type="button"
              aria-label={`Account menu, ${user?.name || "Admin"}`}
              aria-haspopup="menu"
              className={`flex min-h-10 items-center gap-2 rounded-xl border px-1.5 py-1 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 sm:gap-2.5 sm:pr-2.5 ${
                isOpen
                  ? "border-primary-200 bg-primary-50/60 shadow-xs"
                  : "border-outline bg-surface hover:border-primary-200/80 hover:bg-neutral-50"
              }`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-primary-500 to-primary-700 text-sm font-bold text-white shadow-xs">
                {user?.name ? (
                  user.name.charAt(0).toUpperCase()
                ) : (
                  <User className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
              <span className="hidden max-w-[130px] sm:block">
                <span className="block truncate text-xs font-semibold text-content">
                  {user?.name || "Admin"}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-content-muted">
                  {user?.role || "Admin"}
                </span>
              </span>
              <ChevronDown
                aria-hidden="true"
                className={`hidden h-4 w-4 shrink-0 text-neutral-400 transition-transform duration-150 sm:block ${
                  isOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          )}
        >
          {(closeMenu) => (
            <div className="space-y-1 p-1.5">
              <div className="flex items-center gap-3 rounded-xl bg-surface-muted px-3 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 text-base font-bold text-white shadow-xs">
                  {user?.name ? (
                    user.name.charAt(0).toUpperCase()
                  ) : (
                    <User className="h-5 w-5" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-content">
                    {user?.name || "Admin"}
                  </p>
                  <p className="truncate text-xs text-content-muted">
                    {user?.email}
                  </p>
                  <div className="mt-1.5">
                    <Badge tone="info" dot>{user?.role || "Admin"}</Badge>
                  </div>
                </div>
              </div>

              <Link
                to="/change-password"
                onClick={closeMenu}
                className="group flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                <KeyRound className="h-4 w-4 text-neutral-400 transition-colors group-hover:text-primary-700" aria-hidden="true" />
                Change Password
              </Link>

              <button
                type="button"
                onClick={() => handleLogout(closeMenu)}
                className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-danger-700 transition-colors hover:bg-danger-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger-500"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign Out
              </button>
            </div>
          )}
        </Dropdown>
      </div>
    </header>
  );
};
