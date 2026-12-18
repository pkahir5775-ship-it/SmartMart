import { NavLink } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { PanelLeftClose, PanelLeftOpen, ShoppingBag } from "lucide-react";
import { ADMIN_NAV_ITEMS } from "../../constants/navigation";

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
  const reducedMotion = useReducedMotion();

  return (
    <nav aria-label="Admin navigation" className="space-y-4">
      {GROUPED_NAV_ITEMS.map((group, groupIndex) => (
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
            {group.items.map(({ path, label, icon: Icon }) => (
              <li key={path}>
                <NavLink
                  to={path}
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
                          layoutId={reducedMotion ? undefined : "admin-nav-indicator"}
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          aria-hidden="true"
                          className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r-full bg-primary-600"
                        />
                      )}
                      <Icon
                        aria-hidden="true"
                        className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                          isActive ? "text-primary-700" : "text-neutral-500 group-hover:text-primary-700"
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

export const AdminSidebar = ({ collapsed, onToggleCollapse }) => {
  const reducedMotion = useReducedMotion();
  const sidebarWidth = collapsed ? 76 : 252;

  return (
    <motion.aside
      initial={false}
      animate={{ width: sidebarWidth }}
      transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
      aria-label="Admin sidebar"
      className="sticky top-0 hidden h-dvh shrink-0 flex-col self-start overflow-hidden border-r border-outline bg-surface md:flex"
    >
      <div
        className={`flex h-16 shrink-0 items-center border-b border-outline ${
          collapsed ? "justify-center gap-0 px-1" : "justify-between px-4"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={`flex shrink-0 items-center justify-center rounded-control bg-primary-600 text-white ${collapsed ? "h-8 w-8" : "h-9 w-9"}`}>
            <ShoppingBag className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-content">
                SmartMart
              </p>
              <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.1em] text-content-muted">
                Admin suite
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          className={`inline-flex shrink-0 items-center justify-center rounded-control text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${collapsed ? "h-8 w-8" : "h-9 w-9"}`}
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

      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2.5 py-4">
        <SidebarNavList collapsed={collapsed} />
      </div>

      <div className="shrink-0 border-t border-outline p-3">
        <div
          className={`flex min-h-10 items-center rounded-control border border-outline bg-neutral-50 px-3 text-xs font-medium text-neutral-600 ${
            collapsed ? "justify-center px-1" : "gap-2"
          }`}
          title={collapsed ? "SmartMart Retail v1.0" : undefined}
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-success-600" aria-hidden="true" />
          <span className={collapsed ? "sr-only" : "truncate"}>
            {collapsed ? "v1" : "SmartMart Retail v1.0"}
          </span>
        </div>
      </div>
    </motion.aside>
  );
};
