import { ROLES } from "../constants/roles";
import { useAuthStore } from "../store/useAuthStore";

export const useRoleAccess = () => {
  const user = useAuthStore((state) => state.user);
  const role = user?.role || null;

  return {
    role,
    isAdmin: role === ROLES.ADMIN,
    isStoreManager: role === ROLES.STORE_MANAGER,
    isCashier: role === ROLES.CASHIER,
    hasRole: (...allowedRoles) => Boolean(role && allowedRoles.includes(role))
  };
};
