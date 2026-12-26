import { useEffect, useLayoutEffect } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { MotionConfig } from "motion/react";
import { ALL_ROLES, ROLES } from "./constants/roles";
import { ADMIN_NAV_ITEMS } from "./constants/navigation";
import { useAuthStore } from "./store/useAuthStore";
import { AppLayout } from "./layouts/AppLayout";
import { AdminLayout } from "./layouts/AdminLayout";
import { AuthLayout } from "./layouts/AuthLayout";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { PublicOnlyRoute } from "./components/auth/PublicOnlyRoute";
import { RoleProtectedRoute } from "./components/auth/RoleProtectedRoute";
import { LoginPage } from "./pages/auth/LoginPage";
import { SignupPage } from "./pages/auth/SignupPage";
import { ChangePasswordPage } from "./pages/auth/ChangePasswordPage";
import { UnauthorizedPage } from "./pages/auth/UnauthorizedPage";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { EmployeesPage } from "./pages/admin/EmployeesPage";
import { AuditLogsPage } from "./pages/admin/AuditLogsPage";
import { CouponsPage } from "./pages/admin/CouponsPage";
import { CouponRedemptionsPage } from "./pages/admin/CouponRedemptionsPage";
import { LoyaltySettingsPage } from "./pages/admin/LoyaltySettingsPage";
import { CustomersPage } from "./pages/customers/CustomersPage";
import { CategoriesPage } from "./pages/categories/CategoriesPage";
import { ProductsPage } from "./pages/products/ProductsPage";
import { InventoryPage } from "./pages/inventory/InventoryPage";
import { SuppliersPage } from "./pages/suppliers/SuppliersPage";
import { SupplierPaymentsPage } from "./pages/suppliers/SupplierPaymentsPage";
import { PurchasesPage } from "./pages/purchases/PurchasesPage";
import { POSPage } from "./pages/pos/POSPage";
import { CheckoutPage } from "./pages/pos/CheckoutPage";
import { SalesHistoryPage } from "./pages/sales/SalesHistoryPage";
import { SaleDetailsPage } from "./pages/sales/SaleDetailsPage";
import { SalesAnalyticsPage } from "./pages/sales/SalesAnalyticsPage";
import { GstReportPage } from "./pages/sales/GstReportPage";
import { StockValuationPage } from "./pages/inventory/StockValuationPage";
import { ProfitLossPage } from "./pages/admin/ProfitLossPage";
import { CashierSalesReportPage } from "./pages/sales/CashierSalesReportPage";
import { SalesReturnsPage } from "./pages/sales/SalesReturnsPage";
import { NewSalesReturnPage } from "./pages/sales/NewSalesReturnPage";
import { ModulePlaceholderPage } from "./pages/common/ModulePlaceholderPage";
import { HomePage } from "./pages/HomePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { NotificationsPage } from "./pages/notifications/NotificationsPage";
import { NotificationProvider } from "./providers/NotificationProvider";
import { RealtimeProvider } from "./providers/RealtimeProvider";
import { LoadingState } from "./components/common/LoadingState";

const RoleLanding = () => {
  const user = useAuthStore((state) => state.user);
  if (user?.role === ROLES.ADMIN) {
    return <Navigate to="/dashboard" replace />;
  }
  return <HomePage />;
};

const RoleShellLayout = () => {
  const user = useAuthStore((state) => state.user);
  return (
    <NotificationProvider>
      {user?.role === ROLES.ADMIN ? <AdminLayout /> : <AppLayout />}
    </NotificationProvider>
  );
};

const PLACEHOLDER_MODULES = ADMIN_NAV_ITEMS.filter((item) => !item.implemented);

const AppRoutes = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const backgroundLocation = location.state?.backgroundLocation;
  const contentLocation = backgroundLocation || location;
  const contentPath = contentLocation.pathname;

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    document
      .querySelectorAll("[data-route-scroll-container]")
      .forEach((container) => {
        container.scrollTop = 0;
        container.scrollLeft = 0;
      });
  }, [contentPath]);

  return (
    <>
      <Routes location={backgroundLocation || location}>
        <Route element={<PublicOnlyRoute />}>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute />}>
          {/* Role-aware shell for shared pages */}
          <Route element={<RoleShellLayout />}>
            <Route element={<RoleProtectedRoute allowedRoles={ALL_ROLES} />}>
              <Route path="/" element={<RoleLanding />} />
              <Route path="/change-password" element={<ChangePasswordPage />} />
            </Route>

            {/* Admin-only Dashboard */}
            <Route element={<RoleProtectedRoute allowedRoles={[ROLES.ADMIN]} />}>
              <Route path="/dashboard" element={<AdminDashboardPage />} />
              <Route path="/employees" element={<EmployeesPage />} />
              <Route path="/audit-logs" element={<AuditLogsPage />} />
              <Route path="/coupons" element={<CouponsPage />} />
              <Route path="/coupon-redemptions" element={<CouponRedemptionsPage />} />
              <Route path="/loyalty" element={<LoyaltySettingsPage />} />
              <Route path="/customers" element={<CustomersPage />} />
              <Route path="/cashier-report" element={<CashierSalesReportPage />} />
              <Route path="/profit-loss" element={<ProfitLossPage />} />
            </Route>

            <Route
              element={
                <RoleProtectedRoute
                  allowedRoles={[ROLES.ADMIN, ROLES.STORE_MANAGER]}
                />
              }
            >
              <Route path="/notifications" element={<NotificationsPage />} />
            </Route>

            {/* Admin & StoreManager Catalog Management */}
            <Route
              element={
                <RoleProtectedRoute
                  allowedRoles={[ROLES.ADMIN, ROLES.STORE_MANAGER]}
                />
              }
            >
              <Route path="/categories" element={<CategoriesPage />} />
              <Route path="/products" element={<ProductsPage />} />
              <Route path="/inventory" element={<InventoryPage />} />
              <Route path="/suppliers" element={<SuppliersPage />} />
              <Route path="/supplier-payments" element={<SupplierPaymentsPage />} />
              <Route path="/purchases" element={<PurchasesPage />} />
              <Route path="/analytics" element={<SalesAnalyticsPage />} />
              <Route path="/reports" element={<SalesAnalyticsPage />} />
              <Route path="/gst-report" element={<GstReportPage />} />
              <Route path="/stock-valuation" element={<StockValuationPage />} />
            </Route>

            <Route
              element={
                <RoleProtectedRoute
                  allowedRoles={[ROLES.ADMIN, ROLES.STORE_MANAGER, ROLES.CASHIER]}
                />
              }
            >
              <Route path="/pos" element={<POSPage />} />
              <Route path="/pos/checkout" element={<CheckoutPage />} />
              <Route path="/sales" element={<SalesHistoryPage />} />
              <Route path="/sales/:saleId" element={<SaleDetailsPage />} />
              <Route path="/returns" element={<SalesReturnsPage />} />
              <Route path="/returns/new" element={<NewSalesReturnPage />} />
            </Route>

            {/* Modular navigation routes ready for future phases */}
            {PLACEHOLDER_MODULES.map((item) => (
              <Route
                key={item.path}
                element={<RoleProtectedRoute allowedRoles={item.roles} />}
              >
                <Route
                  path={item.path}
                  element={
                    <ModulePlaceholderPage
                      title={item.label}
                      description={item.description}
                      icon={item.icon}
                    />
                  }
                />
              </Route>
            ))}

            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>

      {backgroundLocation && (
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route
              element={
                <RoleProtectedRoute
                  allowedRoles={[ROLES.ADMIN, ROLES.STORE_MANAGER, ROLES.CASHIER]}
                />
              }
            >
              <Route
                path="/pos/checkout"
                element={
                  <CheckoutPage
                    isModal
                    onClose={() => navigate(backgroundLocation, { replace: true })}
                  />
                }
              />
            </Route>
          </Route>
        </Routes>
      )}
    </>
  );
};

export const App = () => {
  const bootstrapAuth = useAuthStore((state) => state.bootstrapAuth);
  const isAuthInitialized = useAuthStore((state) => state.isAuthInitialized);

  useEffect(() => {
    bootstrapAuth();
  }, [bootstrapAuth]);

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        {isAuthInitialized ? (
          <RealtimeProvider>
            <AppRoutes />
          </RealtimeProvider>
        ) : (
          <div className="flex min-h-screen items-center justify-center bg-canvas">
            <LoadingState label="Verifying your SmartMart session..." />
          </div>
        )}
      </BrowserRouter>
    </MotionConfig>
  );
};

export default App;
