import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import {
  ChevronDown,
  KeyRound,
  LogOut,
  Menu,
  ShoppingBag,
  User
} from "lucide-react";
import { ADMIN_NAV_ITEMS } from "../../constants/navigation";
import { useAuthStore } from "../../store/useAuthStore";
import { Dropdown } from "../common/Dropdown";
import { Badge } from "../common/Badge";
import { NotificationBell } from "../common/NotificationBell";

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
    <motion.header
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
      className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-outline bg-surface/95 px-3 shadow-xs backdrop-blur-md sm:gap-3 sm:px-5 lg:px-6"
    >
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 md:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex min-w-0 items-center gap-2 md:hidden">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary-600 text-white shadow-xs">
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-medium leading-3 text-content-muted">
              SmartMart
            </p>
            <p className="max-w-[140px] truncate text-sm font-semibold leading-4 text-content">
              {pageTitle}
            </p>
          </div>
        </div>

        <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-2 text-sm md:flex">
          <Link
            to="/dashboard"
            className="shrink-0 font-medium text-content-muted transition-colors hover:text-primary-700 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            SmartMart
          </Link>
          <span aria-hidden="true" className="text-neutral-300">
            /
          </span>
          <motion.span
            key={pageTitle}
            initial={reducedMotion ? false : { opacity: 0, x: -4 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.16, ease: "easeOut" }}
            aria-current="page"
            className="max-w-[min(36vw,380px)] truncate rounded-control bg-primary-50 px-2.5 py-1 font-semibold text-primary-700"
          >
            {pageTitle}
          </motion.span>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <NotificationBell />

        <Dropdown
          widthClass="w-64"
          trigger={(isOpen) => (
            <button
              type="button"
              aria-label={`Account menu, ${user?.name || "Admin"}`}
              aria-haspopup="menu"
              className={`flex min-h-10 items-center gap-2 rounded-control border px-1.5 py-1 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 sm:gap-2.5 sm:pr-2.5 ${
                isOpen
                  ? "border-primary-200 bg-primary-50/60"
                  : "border-outline bg-surface hover:bg-neutral-50"
              }`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary-600 text-sm font-semibold text-white">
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
              <div className="flex items-center gap-3 rounded-control bg-neutral-50 px-3 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-primary-600 text-base font-semibold text-white">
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
                    <Badge tone="info">{user?.role || "Admin"}</Badge>
                  </div>
                </div>
              </div>

              <Link
                to="/change-password"
                onClick={closeMenu}
                className="group flex min-h-10 items-center gap-2.5 rounded-control px-3 text-sm text-neutral-700 transition-colors hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                <KeyRound className="h-4 w-4 text-neutral-400 transition-colors group-hover:text-primary-700" aria-hidden="true" />
                Change Password
              </Link>

              <button
                type="button"
                onClick={() => handleLogout(closeMenu)}
                className="flex min-h-10 w-full items-center gap-2.5 rounded-control px-3 text-left text-sm font-medium text-danger-700 transition-colors hover:bg-danger-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger-500"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign Out
              </button>
            </div>
          )}
        </Dropdown>
      </div>
    </motion.header>
  );
};
