import { lazy, Suspense, useEffect, useLayoutEffect } from "react";
import {
  BrowserRouter,
  Navigate,
  Outlet,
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
import { NotificationProvider } from "./providers/NotificationProvider";
import { RealtimeProvider } from "./providers/RealtimeProvider";
import { LoadingState } from "./components/common/LoadingState";

const lazyPage = (loadPage, exportName) =>
  lazy(() =>
    loadPage().then((page) => ({ default: page[exportName] })),
  );

const LoginPage = lazyPage(() => import("./pages/auth/LoginPage"), "LoginPage");
const SignupPage = lazyPage(() => import("./pages/auth/SignupPage"), "SignupPage");
const ChangePasswordPage = lazyPage(
  () => import("./pages/auth/ChangePasswordPage"),
  "ChangePasswordPage",
);
const UnauthorizedPage = lazyPage(
  () => import("./pages/auth/UnauthorizedPage"),
  "UnauthorizedPage",
);
const AdminDashboardPage = lazyPage(
  () => import("./pages/admin/AdminDashboardPage"),
  "AdminDashboardPage",
);
const EmployeesPage = lazyPage(
  () => import("./pages/admin/EmployeesPage"),
  "EmployeesPage",
);
const AuditLogsPage = lazyPage(
  () => import("./pages/admin/AuditLogsPage"),
  "AuditLogsPage",
);
const CouponsPage = lazyPage(() => import("./pages/admin/CouponsPage"), "CouponsPage");
const CouponRedemptionsPage = lazyPage(
  () => import("./pages/admin/CouponRedemptionsPage"),
  "CouponRedemptionsPage",
);
const LoyaltySettingsPage = lazyPage(
  () => import("./pages/admin/LoyaltySettingsPage"),
  "LoyaltySettingsPage",
);
const CustomersPage = lazyPage(
  () => import("./pages/customers/CustomersPage"),
  "CustomersPage",
);
const CategoriesPage = lazyPage(
  () => import("./pages/categories/CategoriesPage"),
  "CategoriesPage",
);
const ProductsPage = lazyPage(
  () => import("./pages/products/ProductsPage"),
  "ProductsPage",
);
const InventoryPage = lazyPage(
  () => import("./pages/inventory/InventoryPage"),
  "InventoryPage",
);
const SuppliersPage = lazyPage(
  () => import("./pages/suppliers/SuppliersPage"),
  "SuppliersPage",
);
const SupplierPaymentsPage = lazyPage(
  () => import("./pages/suppliers/SupplierPaymentsPage"),
  "SupplierPaymentsPage",
);
const PurchasesPage = lazyPage(
  () => import("./pages/purchases/PurchasesPage"),
  "PurchasesPage",
);
const POSPage = lazyPage(() => import("./pages/pos/POSPage"), "POSPage");
const CheckoutPage = lazyPage(
  () => import("./pages/pos/CheckoutPage"),
  "CheckoutPage",
);
const SalesHistoryPage = lazyPage(
  () => import("./pages/sales/SalesHistoryPage"),
  "SalesHistoryPage",
);
const SaleDetailsPage = lazyPage(
  () => import("./pages/sales/SaleDetailsPage"),
  "SaleDetailsPage",
);
const SalesAnalyticsPage = lazyPage(
  () => import("./pages/sales/SalesAnalyticsPage"),
  "SalesAnalyticsPage",
);
const GstReportPage = lazyPage(
  () => import("./pages/sales/GstReportPage"),
  "GstReportPage",
);
const StockValuationPage = lazyPage(
  () => import("./pages/inventory/StockValuationPage"),
  "StockValuationPage",
);
const ProfitLossPage = lazyPage(
  () => import("./pages/admin/ProfitLossPage"),
  "ProfitLossPage",
);
const CashierSalesReportPage = lazyPage(
  () => import("./pages/sales/CashierSalesReportPage"),
  "CashierSalesReportPage",
);
const SalesReturnsPage = lazyPage(
  () => import("./pages/sales/SalesReturnsPage"),
  "SalesReturnsPage",
);
const NewSalesReturnPage = lazyPage(
  () => import("./pages/sales/NewSalesReturnPage"),
  "NewSalesReturnPage",
);
const ModulePlaceholderPage = lazyPage(
  () => import("./pages/common/ModulePlaceholderPage"),
  "ModulePlaceholderPage",
);
const HomePage = lazyPage(() => import("./pages/HomePage"), "HomePage");
const NotFoundPage = lazyPage(() => import("./pages/NotFoundPage"), "NotFoundPage");
const NotificationsPage = lazyPage(
  () => import("./pages/notifications/NotificationsPage"),
  "NotificationsPage",
);

const RouteContent = () => (
  <Suspense
    fallback={
      <div className="flex min-h-[40vh] items-center justify-center">
        <LoadingState label="Loading page..." />
      </div>
    }
  >
    <Outlet />
  </Suspense>
);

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
            <Route element={<RouteContent />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
            </Route>
          </Route>
        </Route>

        <Route element={<ProtectedRoute />}>
          {/* Role-aware shell for shared pages */}
          <Route element={<RoleShellLayout />}>
            <Route element={<RouteContent />}>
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
                  <Suspense fallback={null}>
                    <CheckoutPage
                      isModal
                      onClose={() => navigate(backgroundLocation, { replace: true })}
                    />
                  </Suspense>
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
