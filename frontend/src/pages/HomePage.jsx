import { ROLES } from "../constants/roles";
import { useRoleAccess } from "../hooks/useRoleAccess";
import { StoreManagerDashboardPage } from "./dashboard/StoreManagerDashboardPage";
import { CashierDashboardPage } from "./dashboard/CashierDashboardPage";
import { AdminDashboardPage } from "./admin/AdminDashboardPage";

export const HomePage = () => {
  const { role } = useRoleAccess();

  if (role === ROLES.STORE_MANAGER) {
    return <StoreManagerDashboardPage />;
  }

  if (role === ROLES.CASHIER) {
    return <CashierDashboardPage />;
  }

  return <AdminDashboardPage />;
};
