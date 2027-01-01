import { ALL_ROLES, ROLES } from "../constants/roles.js";

const objectIdPattern = /^[0-9a-f]{24}$/i;
const storeManagementRoles = [ROLES.ADMIN, ROLES.STORE_MANAGER];

export const getNotificationDestination = (notification, role) => {
  const recordId = String(notification?.recordId || "");
  if (!objectIdPattern.test(recordId)) return null;

  if (notification.type === "sale" && notification.recordType === "Sale") {
    return ALL_ROLES.includes(role) ? { path: `/sales/${recordId}` } : null;
  }

  if (!storeManagementRoles.includes(role)) return null;

  const state = {
    notificationTarget: {
      type: notification.type,
      recordId
    }
  };

  if (
    notification.type === "low_stock" &&
    notification.recordType === "Product"
  ) {
    return { path: "/inventory", state };
  }

  if (
    notification.type === "expiry" &&
    notification.recordType === "InventoryBatch"
  ) {
    return { path: "/inventory", state };
  }

  if (
    notification.type === "purchase_order" &&
    notification.recordType === "PurchaseOrder"
  ) {
    return { path: "/purchases", state };
  }

  if (
    notification.type === "goods_receipt" &&
    notification.recordType === "GoodsReceipt"
  ) {
    return { path: "/purchases", state };
  }

  if (
    notification.type === "supplier_payment" &&
    notification.recordType === "SupplierPayment"
  ) {
    return { path: "/supplier-payments", state };
  }

  if (
    notification.type === "employee_signup" &&
    notification.recordType === "User"
  ) {
    return { path: "/admin/employees", state };
  }

  return null;
};

export const openNotification = async (
  notification,
  role,
  { markRead, navigate }
) => {
  if (!notification?.isRead) {
    await markRead(notification._id, true);
  }

  const destination = getNotificationDestination(notification, role);
  if (!destination) return false;

  if (destination.state) {
    navigate(destination.path, { state: destination.state });
  } else {
    navigate(destination.path);
  }
  return true;
};
