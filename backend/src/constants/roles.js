export const ROLES = Object.freeze({
  ADMIN: "Admin",
  STORE_MANAGER: "StoreManager",
  CASHIER: "Cashier"
});

export const ALL_ROLES = Object.values(ROLES);

export const EMPLOYEE_ROLES = Object.freeze([
  ROLES.STORE_MANAGER,
  ROLES.CASHIER
]);

export const USER_STATUSES = Object.freeze({
  PENDING: "Pending",
  ACTIVE: "Active",
  DISABLED: "Disabled",
  REJECTED: "Rejected"
});

export const ALL_USER_STATUSES = Object.freeze(Object.values(USER_STATUSES));
