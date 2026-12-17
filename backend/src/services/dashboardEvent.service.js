import { DASHBOARD_EVENT_ROLES } from "../constants/dashboardEvents.js";
import { getIO } from "../config/socket.js";

export const emitDashboardEvent = (eventName, recordId) => {
  const roles = DASHBOARD_EVENT_ROLES[eventName];
  if (!roles) {
    throw new Error(`Unsupported dashboard event: ${eventName}`);
  }
  if (recordId === null || recordId === undefined || String(recordId) === "") {
    throw new TypeError("A dashboard event record ID is required.");
  }

  const io = getIO();
  if (!io) return;

  io.to(roles.map((role) => `role:${role}`)).emit(eventName, {
    recordId: String(recordId)
  });
};
