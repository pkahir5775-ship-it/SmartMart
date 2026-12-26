import { NavLink } from "react-router-dom";
import { PanelLeftClose, PanelLeftOpen, ShoppingBag } from "lucide-react";
import { ADMIN_NAV_ITEMS } from "../../constants/navigation";
import { useUiStore } from "../../store/useUiStore";

const SIDEBAR_EASING = "ease-[cubic-bezier(0.22,1,0.36,1)]";

const NAV_GROUPS = [
  { label: "Overview", paths: ["/dashboard"] },
  { label: "Sales & operations", paths: ["/pos", "/sales", "/returns"] },
  { label: "Catalog & inventory", paths: ["/products", "/categories", "/inventory"] },
  { label: "Purchasing", paths: ["/suppliers", "/purchases", "/supplier-payments"] },
  {
    label: "Reports",
    paths: [
      "/analytics",
      "/cashier-report",
      "/reports",
      "/gst-report",
      "/stock-valuation",
      "/profit-loss"
    ]
  },
  {
    label: "Customers & promotions",
    paths: ["/customers", "/coupons", "/coupon-redemptions", "/loyalty"]
  },
  {
    label: "Administration",
    paths: ["/employees", "/audit-logs", "/notifications", "/settings"]
  }
];

const implementedItems = ADMIN_NAV_ITEMS.filter((item) => item.implemented);
const navItemsByPath = new Map(implementedItems.map((item) => [item.path, item]));
const groupedPaths = new Set(NAV_GROUPS.flatMap((group) => group.paths));
const GROUPED_NAV_ITEMS = [
  ...NAV_GROUPS.map((group) => ({
    ...group,
    items: group.paths.map((path) => navItemsByPath.get(path)).filter(Boolean)
  })),
  {
    label: "More",
    paths: [],
    items: implementedItems.filter((item) => !groupedPaths.has(item.path))
  }
].filter((group) => group.items.length > 0);

export const SidebarNavList = ({ collapsed = false, onNavigate }) => {
  return (
    <nav aria-label="Admin navigation" className="space-y-4">
      {GROUPED_NAV_ITEMS.map((group, groupIndex) => (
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
            {group.items.map(({ path, label, icon: Icon }) => (
              <li key={path}>
                <NavLink
                  to={path}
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
                          isActive
                            ? "text-primary-700"
                            : "text-neutral-400 group-hover:text-primary-600"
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

export const AdminSidebar = () => {
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const onToggleCollapse = useUiStore(
    (state) => state.toggleSidebarCollapsed,
  );

  return (
    <aside
      aria-label="Admin sidebar"
      className={`sticky top-0 hidden h-dvh shrink-0 flex-col self-start overflow-hidden border-r border-outline bg-surface shadow-[1px_0_0_rgb(15_23_42_/_0.02)] transition-[width] duration-[280ms] ${SIDEBAR_EASING} motion-reduce:transition-none lg:flex ${
        collapsed ? "w-[76px]" : "w-64"
      }`}
    >
      <div
        className={`flex h-16 shrink-0 items-center border-b border-outline ${
          collapsed ? "justify-center gap-1 px-1.5" : "justify-between px-4"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 text-white shadow-[0_2px_8px_-2px_rgb(79_70_229_/_0.45)] ring-1 ring-inset ring-white/20 ${
              collapsed ? "h-8 w-8" : "h-9 w-9"
            }`}
          >
            <ShoppingBag className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold tracking-[-0.02em] text-content">
                SmartMart
              </p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-primary-600">
                Admin Suite
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          className={`inline-flex shrink-0 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
            collapsed ? "h-7 w-7" : "h-8 w-8"
          }`}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="no-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2.5 py-4">
        <SidebarNavList collapsed={collapsed} />
      </div>

      <div className="shrink-0 border-t border-outline p-3">
        <div
          className={`flex min-h-10 items-center rounded-xl border border-outline/80 bg-surface-muted/80 px-3 text-xs font-medium text-neutral-600 ${
            collapsed ? "justify-center px-1" : "justify-between gap-2"
          }`}
          title={collapsed ? "SmartMart Retail v1.0 — Online" : undefined}
        >
          <span className={`inline-flex items-center ${collapsed ? "" : "gap-2 min-w-0"}`}>
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success-600 opacity-50 motion-reduce:hidden" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-success-600" />
            </span>
            <span className={collapsed ? "sr-only" : "truncate font-semibold text-neutral-700"}>
              {collapsed ? "v1" : "System Online"}
            </span>
          </span>
          {!collapsed && (
            <span className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neutral-500 ring-1 ring-inset ring-outline">
              v1.0
            </span>
          )}
        </div>
      </div>
    </aside>
  );
};
