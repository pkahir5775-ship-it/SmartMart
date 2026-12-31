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
  ChevronRight,
  CreditCard,
  FileSpreadsheet,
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
  ShoppingBag,
  ShoppingCart,
  Truck,
  User,
  Warehouse,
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
        icon: ShoppingBag,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
      },
      {
        to: "/supplier-payments",
        label: "Supplier Payments",
        icon: CreditCard,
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
        icon: FileSpreadsheet,
        roles: [ROLES.ADMIN, ROLES.STORE_MANAGER],
      },
      {
        to: "/stock-valuation",
        label: "Stock Valuation",
        icon: Warehouse,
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

const SIDEBAR_EASING = "ease-[cubic-bezier(0.22,1,0.36,1)]";

const todayLabel = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
}).format(new Date());

const SidebarNavLinks = ({ collapsed = false, onNavigate, role }) => {
  const visibleGroups = APP_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.roles || item.roles.includes(role)),
  })).filter((group) => group.items.length > 0);

  return (
    <nav aria-label="Primary navigation" className="space-y-4">
      {visibleGroups.map((group, groupIndex) => (
        <section key={group.label}>
          <div className="relative mb-1.5 h-[15px] px-3">
            <h2
              aria-hidden={collapsed}
              className={`absolute inset-x-3 top-0 m-0 text-[10px] font-bold uppercase leading-[15px] tracking-[0.12em] text-neutral-400 transition-[opacity,transform] duration-[280ms] ${SIDEBAR_EASING} motion-reduce:transition-none ${
                collapsed
                  ? "pointer-events-none -translate-y-1 opacity-0"
                  : "translate-y-0 opacity-100"
              }`}
            >
              {group.label}
            </h2>
            {groupIndex > 0 && (
              <div
                aria-hidden="true"
                className={`absolute left-1/2 top-1/2 h-px w-8 -translate-x-1/2 -translate-y-1/2 bg-outline transition-opacity duration-[280ms] ${SIDEBAR_EASING} motion-reduce:transition-none ${
                  collapsed ? "opacity-100" : "opacity-0"
                }`}
              />
            )}
          </div>

          <ul className="space-y-0.5">
            {group.items.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === "/"}
                  onClick={onNavigate}
                  title={collapsed ? label : undefined}
                  className={({ isActive }) =>
                    `group relative flex min-h-9.5 items-center gap-3 rounded-xl px-3 text-[13.5px] font-medium transition-colors duration-[280ms] ${SIDEBAR_EASING} motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
                      isActive
                        ? "bg-primary-50/90 text-primary-700 font-semibold ring-1 ring-inset ring-primary-200/70 shadow-[0_1px_2px_rgb(79_70_229_/_0.06)]"
                        : "text-neutral-600 hover:bg-neutral-100/80 hover:text-content"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-primary-500 to-primary-700 opacity-0 transition-opacity duration-[280ms] ${SIDEBAR_EASING} motion-reduce:transition-none ${
                          isActive && !collapsed ? "opacity-100" : ""
                        }`}
                      />
                      <Icon
                        aria-hidden="true"
                        className={`h-[17px] w-[17px] shrink-0 transition-[color,transform] duration-[280ms] ${SIDEBAR_EASING} motion-reduce:transition-none ${
                          collapsed ? "translate-x-[7px]" : "translate-x-0"
                        } ${
                          isActive ? "text-primary-700" : "text-neutral-400 group-hover:text-primary-600"
                        }`}
                      />
                      {collapsed && <span className="sr-only">{label}</span>}
                      <span
                        aria-hidden={collapsed}
                        className={`truncate transition-[opacity,transform] duration-[280ms] ${SIDEBAR_EASING} motion-reduce:transition-none ${
                          collapsed
                            ? "pointer-events-none absolute left-10 translate-x-1 opacity-0"
                            : "translate-x-0 opacity-100"
                        }`}
                      >
                        {label}
                      </span>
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

const AppMobileNavigation = ({ user, onLogout }) => {
  const mobileNavOpen = useUiStore((state) => state.mobileNavOpen);
  const setMobileNavOpen = useUiStore((state) => state.setMobileNavOpen);

  return (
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
            onClick={onLogout}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </Button>
        </div>
      </div>
    </Drawer>
  );
};

const AppDesktopSidebar = ({ role }) => {
  const sidebarCollapsed = useUiStore((state) => state.sidebarCollapsed);
  const toggleSidebarCollapsed = useUiStore(
    (state) => state.toggleSidebarCollapsed,
  );

  return (
    <aside
      aria-label="Application sidebar"
      className={`sticky top-0 hidden h-dvh shrink-0 flex-col self-start overflow-hidden border-r border-outline bg-surface shadow-[1px_0_0_rgb(15_23_42_/_0.02)] transition-[width] duration-[280ms] ${SIDEBAR_EASING} motion-reduce:transition-none lg:flex ${
        sidebarCollapsed ? "w-[76px]" : "w-64"
      }`}
    >
      <div
        className={`flex h-16 shrink-0 items-center border-b border-outline ${
          sidebarCollapsed ? "justify-center gap-1 px-1.5" : "justify-between px-4"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 text-white shadow-[0_2px_8px_-2px_rgb(79_70_229_/_0.45)] ring-1 ring-inset ring-white/20 ${
              sidebarCollapsed ? "h-8 w-8" : "h-9 w-9"
            }`}
          >
            <ShoppingBag className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold tracking-[-0.02em] text-content">
                SmartMart
              </p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-primary-600">
                {ROLE_SUBTITLES[role] || "Retail suite"}
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          className={`inline-flex shrink-0 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
            sidebarCollapsed ? "h-7 w-7" : "h-8 w-8"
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

      <div className="no-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2.5 py-4">
        <SidebarNavLinks collapsed={sidebarCollapsed} role={role} />
      </div>

      <div className="shrink-0 border-t border-outline p-3">
        <div
          className={`flex min-h-10 items-center rounded-xl border border-outline/80 bg-surface-muted/80 px-3 text-xs font-medium text-neutral-600 ${
            sidebarCollapsed ? "justify-center px-1" : "justify-between gap-2"
          }`}
          title={sidebarCollapsed ? "SmartMart Retail v1.0 — Online" : undefined}
        >
          <span className={`inline-flex items-center ${sidebarCollapsed ? "" : "gap-2 min-w-0"}`}>
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success-600 opacity-50 motion-reduce:hidden" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-success-600" />
            </span>
            <span className={sidebarCollapsed ? "sr-only" : "truncate font-semibold text-neutral-700"}>
              {sidebarCollapsed ? "v1" : "System Online"}
            </span>
          </span>
          {!sidebarCollapsed && (
            <span className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neutral-500 ring-1 ring-inset ring-outline">
              v1.0
            </span>
          )}
        </div>
      </div>
    </aside>
  );
};

export const AppLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const reducedMotion = useReducedMotion();
  const setMobileNavOpen = useUiStore((state) => state.setMobileNavOpen);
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

  return (
    <div className="relative isolate flex min-h-dvh overflow-x-clip bg-canvas text-content">
      {/* Mobile Drawer */}
      <AppMobileNavigation user={user} onLogout={handleLogout} />

      {/* Desktop Sidebar — matched to AdminSidebar; tablets use clean slide-over drawer */}
      <AppDesktopSidebar role={user?.role} />

      {/* Main Content Area */}
      <div
        className={`flex min-w-0 flex-1 flex-col ${
          isPosWorkspace ? "min-h-dvh" : ""
        }`}
      >
        {!isPosWorkspace && (
          <header
            data-mobile-fixed-navbar
            className="fixed inset-x-0 top-0 z-30 flex min-h-16 shrink-0 items-center justify-between gap-1.5 border-b border-outline/90 bg-surface/90 pt-[env(safe-area-inset-top)] pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))] shadow-[0_1px_2px_rgb(15_23_42_/_0.03)] backdrop-blur-xl sm:gap-3 sm:px-5 lg:sticky lg:inset-x-auto lg:top-0 lg:px-6"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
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
                  to="/"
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
                  className="max-w-[min(40vw,320px)] min-w-[120px] truncate rounded-lg bg-primary-50/90 px-2.5 py-1 text-[13px] font-semibold text-primary-700 ring-1 ring-inset ring-primary-200/60"
                >
                  {pageTitle}
                </motion.span>
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <span className="hidden items-center gap-1.5 rounded-lg border border-outline/80 bg-surface-muted/80 px-2.5 py-1.5 text-xs font-medium text-neutral-600 lg:inline-flex">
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

              {user?.role === ROLES.STORE_MANAGER && <NotificationBell />}
              <Dropdown
                widthClass="w-64"
                trigger={(isOpen) => (
                  <button
                    type="button"
                    aria-label={`Account menu, ${user?.name || "Staff"}`}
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
                          {user?.name}
                        </p>
                        <p className="truncate text-xs text-content-muted">
                          {user?.email}
                        </p>
                        <div className="mt-1.5">
                          <Badge tone={ROLE_TONES[user?.role] || "neutral"} dot>
                            {ROLE_DISPLAY[user?.role] || user?.role || "Staff"}
                          </Badge>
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
                      onClick={() => {
                        closeMenu?.();
                        handleLogout();
                      }}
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
        )}

        <main
          data-route-scroll-container
          className={
            isPosWorkspace
              ? "min-h-dvh w-full flex-1 p-0"
              : "mx-auto w-full max-w-[1600px] flex-1 p-3 pt-[calc(4.875rem+env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5 sm:pt-[calc(5.25rem+env(safe-area-inset-top))] lg:p-6"
          }
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
};
