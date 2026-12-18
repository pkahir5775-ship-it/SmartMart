import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import {
  Boxes,
  BarChart3,
  Bell,
  ChartNoAxesCombined,
  ChevronDown,
  FolderTree,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  RotateCcw,
  Scale,
  ShoppingBag,
  ShoppingCart,
  Truck,
  User,
  Wallet,
} from "lucide-react";
import { ROLES } from "../constants/roles";
import { useUiStore } from "../store/useUiStore";
import { useAuthStore } from "../store/useAuthStore";
import { Drawer } from "../components/common/Drawer";
import { Dropdown } from "../components/common/Dropdown";
import { Badge } from "../components/common/Badge";
import { Button } from "../components/common/Button";
import { NotificationBell } from "../components/common/NotificationBell";

const APP_NAV_GROUPS = [
  {
    label: "Overview",
    items: [{ to: "/", label: "Dashboard", icon: LayoutDashboard, roles: null }],
  },
  {
    label: "Sales & operations",
    items: [
      {
        to: "/pos",
        label: "POS",
        icon: ShoppingCart,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER, ROLES.CASHIER],
      },
      {
        to: "/sales",
        label: "Sales",
        icon: Receipt,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER, ROLES.CASHIER],
      },
      {
        to: "/returns",
        label: "Sales Returns",
        icon: RotateCcw,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER, ROLES.CASHIER],
      },
    ],
  },
  {
    label: "Catalog & inventory",
    items: [
      {
        to: "/products",
        label: "Products",
        icon: Package,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
      },
      {
        to: "/categories",
        label: "Categories",
        icon: FolderTree,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
      },
      {
        to: "/inventory",
        label: "Inventory",
        icon: Boxes,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
      },
    ],
  },
  {
    label: "Purchasing",
    items: [
      {
        to: "/suppliers",
        label: "Suppliers",
        icon: Truck,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
      },
      {
        to: "/purchases",
        label: "Purchases",
        icon: Wallet,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
      },
      {
        to: "/supplier-payments",
        label: "Supplier Payments",
        icon: Wallet,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
      },
    ],
  },
  {
    label: "Reports",
    items: [
      {
        to: "/analytics",
        label: "Sales Analytics",
        icon: ChartNoAxesCombined,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
      },
      {
        to: "/reports",
        label: "Reports",
        icon: BarChart3,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
      },
      {
        to: "/gst-report",
        label: "Detailed GST Report",
        icon: Scale,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
      },
      {
        to: "/stock-valuation",
        label: "Stock Valuation",
        icon: Scale,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
      },
    ],
  },
  {
    label: "Alerts",
    items: [
      {
        to: "/notifications",
        label: "Notifications",
        icon: Bell,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
      },
    ],
  },
];

const ALL_APP_NAV_ITEMS = APP_NAV_GROUPS.flatMap((group) => group.items);

const ROLE_TONES = {
  Admin: "info",
  StoreManager: "success",
  Cashier: "warning",
};

const ROLE_SUBTITLES = {
  StoreManager: "Manager suite",
  Cashier: "POS counter",
};

const ROLE_DISPLAY = {
  StoreManager: "Store Manager",
  Cashier: "Cashier",
  Admin: "Admin",
};

const SidebarNavLinks = ({ collapsed = false, onNavigate, role }) => {
  const reducedMotion = useReducedMotion();
  const visibleGroups = APP_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.roles || item.roles.includes(role)),
  })).filter((group) => group.items.length > 0);

  return (
    <nav aria-label="Primary navigation" className="space-y-4">
      {visibleGroups.map((group, groupIndex) => (
        <section key={group.label}>
          {collapsed ? (
            groupIndex > 0 && (
              <div aria-hidden="true" className="mx-auto mb-2 h-px w-8 bg-outline" />
            )
          ) : (
            <h2 className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
              {group.label}
            </h2>
          )}

          <ul className="space-y-0.5">
            {group.items.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === "/"}
                  onClick={onNavigate}
                  title={collapsed ? label : undefined}
                  className={({ isActive }) =>
                    `group relative flex min-h-10 items-center gap-3 rounded-control px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
                      collapsed ? "justify-center px-0" : ""
                    } ${
                      isActive
                        ? "bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-100"
                        : "text-neutral-600 hover:bg-neutral-100/70 hover:text-content"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {!collapsed && isActive && (
                        <motion.span
                          layoutId={reducedMotion ? undefined : "app-nav-indicator"}
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          aria-hidden="true"
                          className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r-full bg-primary-600"
                        />
                      )}
                      <Icon
                        aria-hidden="true"
                        className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                          isActive
                            ? "text-primary-700"
                            : "text-neutral-500 group-hover:text-primary-700"
                        }`}
                      />
                      {collapsed ? (
                        <span className="sr-only">{label}</span>
                      ) : (
                        <span className="truncate">{label}</span>
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );
};

export const AppLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const reducedMotion = useReducedMotion();
  const {
    mobileNavOpen,
    setMobileNavOpen,
    sidebarCollapsed,
    toggleSidebarCollapsed,
  } = useUiStore();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const isPosWorkspace = location.pathname === "/pos";

  const activeNav = ALL_APP_NAV_ITEMS.find(
    (item) => item.to === location.pathname,
  );
  const pageTitle =
    activeNav?.label ||
    (location.pathname === "/change-password"
      ? "Change Password"
      : location.pathname.startsWith("/sales/")
        ? "Sale Details"
        : location.pathname === "/returns/new"
          ? "New Sales Return"
          : "Dashboard");

  const handleLogout = async () => {
    await logout();
    setMobileNavOpen(false);
    navigate("/login", { replace: true });
  };

  const sidebarWidth = sidebarCollapsed ? 76 : 252;

  return (
    <div className="relative isolate flex min-h-dvh overflow-x-clip bg-canvas text-content">
      {/* Mobile Drawer */}
      <Drawer
        isOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        title="SmartMart"
      >
        <div className="flex h-full flex-col justify-between gap-4">
          <SidebarNavLinks
            onNavigate={() => setMobileNavOpen(false)}
            role={user?.role}
          />
          <div className="border-t border-outline pt-3">
            <div className="mb-3 flex items-center gap-3 rounded-control border border-outline bg-surface-muted p-2.5">
              <div
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary-600 text-sm font-semibold text-white"
              >
                {user?.name?.charAt(0)?.toUpperCase() || "U"}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-content">
                  {user?.name}
                </p>
                <p className="truncate text-xs text-content-muted">{user?.email}</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={handleLogout}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign Out
            </Button>
          </div>
        </div>
      </Drawer>

      {/* Tablet & Desktop Sidebar — matched to AdminSidebar */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarWidth }}
        transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
        aria-label="Application sidebar"
        className="sticky top-0 hidden h-dvh shrink-0 flex-col self-start overflow-hidden border-r border-outline bg-surface md:flex"
      >
        <div
          className={`flex h-16 shrink-0 items-center border-b border-outline ${
            sidebarCollapsed ? "justify-center gap-0 px-1" : "justify-between px-4"
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`flex shrink-0 items-center justify-center rounded-control bg-primary-600 text-white ${
                sidebarCollapsed ? "h-8 w-8" : "h-9 w-9"
              }`}
            >
              <ShoppingBag className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight text-content">
                  SmartMart
                </p>
                <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.1em] text-content-muted">
                  {ROLE_SUBTITLES[user?.role] || "Retail suite"}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            className={`inline-flex shrink-0 items-center justify-center rounded-control text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
              sidebarCollapsed ? "h-8 w-8" : "h-9 w-9"
            }`}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2.5 py-4">
          <SidebarNavLinks collapsed={sidebarCollapsed} role={user?.role} />
        </div>

        <div className="shrink-0 border-t border-outline p-3">
          <div
            className={`flex min-h-10 items-center rounded-control border border-outline bg-neutral-50 px-3 text-xs font-medium text-neutral-600 ${
              sidebarCollapsed ? "justify-center px-1" : "gap-2"
            }`}
            title={sidebarCollapsed ? "SmartMart Retail v1.0" : undefined}
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-success-600" aria-hidden="true" />
            <span className={sidebarCollapsed ? "sr-only" : "truncate"}>
              {sidebarCollapsed ? "v1" : "SmartMart Retail v1.0"}
            </span>
          </div>
        </div>
      </motion.aside>

      {/* Main Content Area */}
      <div
        className={`flex min-w-0 flex-1 flex-col ${
          isPosWorkspace ? "min-h-dvh" : ""
        }`}
      >
        {!isPosWorkspace && (
          <motion.header
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
            className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-outline bg-surface/95 px-3 shadow-xs backdrop-blur-md sm:gap-3 sm:px-5 lg:px-6"
          >
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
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
                  to="/"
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
              {user?.role === ROLES.STORE_MANAGER && <NotificationBell />}
              <Dropdown
                widthClass="w-64"
                trigger={(isOpen) => (
                  <button
                    type="button"
                    aria-label={`Account menu, ${user?.name || "Staff"}`}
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
                        {user?.name || "Staff"}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-content-muted">
                        {ROLE_DISPLAY[user?.role] || user?.role || "Staff"}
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
                          {user?.name}
                        </p>
                        <p className="truncate text-xs text-content-muted">
                          {user?.email}
                        </p>
                        <div className="mt-1.5">
                          <Badge tone={ROLE_TONES[user?.role] || "neutral"}>
                            {ROLE_DISPLAY[user?.role] || user?.role || "Staff"}
                          </Badge>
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
                      onClick={() => {
                        closeMenu?.();
                        handleLogout();
                      }}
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
        )}

        <main
          className={
            isPosWorkspace
              ? "min-h-dvh w-full flex-1 p-0"
              : "mx-auto w-full max-w-[1600px] flex-1 p-3.5 sm:p-5 lg:p-6"
          }
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
};
