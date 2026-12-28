import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { useUiStore } from "../store/useUiStore";
import { useAuthStore } from "../store/useAuthStore";
import { Drawer } from "../components/common/Drawer";
import { Button } from "../components/common/Button";
import { AdminSidebar, SidebarNavList } from "../components/admin/AdminSidebar";
import { AdminNavbar } from "../components/admin/AdminNavbar";

const AdminMobileNavigation = ({ user, onLogout }) => {
  const mobileNavOpen = useUiStore((state) => state.mobileNavOpen);
  const setMobileNavOpen = useUiStore((state) => state.setMobileNavOpen);

  return (
    <Drawer
      isOpen={mobileNavOpen}
      onClose={() => setMobileNavOpen(false)}
      title="SmartMart Admin"
    >
      <div className="flex h-full flex-col justify-between gap-4">
        <SidebarNavList onNavigate={() => setMobileNavOpen(false)} />
        <div className="border-t border-outline pt-3">
          <div className="mb-3 flex items-center gap-3 rounded-control border border-outline bg-surface-muted p-2.5">
            <div
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary-600 text-sm font-semibold text-white"
            >
              {user?.name?.charAt(0)?.toUpperCase() || "A"}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-content">
                {user?.name || "Admin"}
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

export const AdminLayout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const setMobileNavOpen = useUiStore((state) => state.setMobileNavOpen);
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const isPosWorkspace = location.pathname === "/pos";

  const handleLogout = async () => {
    await logout();
    setMobileNavOpen(false);
    navigate("/login", { replace: true });
  };

  return (
    <div className="relative isolate flex min-h-dvh overflow-x-clip bg-canvas text-content">
      {/* Mobile Navigation Drawer */}
      <AdminMobileNavigation user={user} onLogout={handleLogout} />

      {/* Tablet & Desktop Collapsible Sidebar */}
      <AdminSidebar />

      {/* Right Content Shell */}
      <div
        className={`flex min-w-0 flex-1 flex-col ${
          isPosWorkspace ? "min-h-dvh" : ""
        }`}
      >
        {!isPosWorkspace && (
          <AdminNavbar onOpenMobileNav={() => setMobileNavOpen(true)} />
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
