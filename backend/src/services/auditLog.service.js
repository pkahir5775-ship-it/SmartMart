import mongoose from "mongoose";
import {
  AUDIT_ACTIONS,
  AUDIT_MODULES,
  AUDIT_SAFE_CHANGE_FIELDS,
  AuditLog
} from "../models/AuditLog.js";
import { ALL_ROLES } from "../constants/roles.js";
import { ApiError } from "../utils/ApiError.js";
import { User } from "../models/User.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const toAuditValue = (value) => {
  if (value === undefined) return null;
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return typeof value === "string" ? value.slice(0, 160) : value;
  }
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value instanceof Date) return value.toISOString();
  if (value?._id) return String(value._id);
  if (typeof value?.toHexString === "function") return value.toHexString();
  return null;
};

export const buildAuditChanges = (module, before = {}, after = {}) => {
  const allowedFields = AUDIT_SAFE_CHANGE_FIELDS[module] || [];
  return allowedFields.flatMap((field) => {
    let beforeValue;
    let afterValue;
    if (module === "customers" && ["hasMobile", "hasEmail", "hasAddress"].includes(field)) {
      const sourceKey = {
        hasMobile: "mobile",
        hasEmail: "email",
        hasAddress: "address"
      }[field];
      beforeValue = Boolean(before?.[sourceKey]);
      afterValue = Boolean(after?.[sourceKey]);
    } else if (module === "customers" && field.endsWith("Changed")) {
      const sourceKey = field.slice(0, -"Changed".length);
      beforeValue = false;
      afterValue = Boolean(before && after && before[sourceKey] !== after[sourceKey]);
    } else {
      beforeValue = toAuditValue(before?.[field]);
      afterValue = toAuditValue(after?.[field]);
    }
    if (Object.is(beforeValue, afterValue)) return [];
    return [{ field, before: beforeValue, after: afterValue }];
  });
};

export const recordAuditLog = async ({
  actor,
  action,
  module,
  recordId,
  recordReference = "",
  summary,
  changes = [],
  session = null
}) => {
  assertDbConnected();
  if (!actor?._id || !actor?.name || !ALL_ROLES.includes(actor.role)) {
    throw new ApiError(400, "A valid audit actor is required.");
  }
  if (!AUDIT_ACTIONS.includes(action) || !AUDIT_MODULES.includes(module)) {
    throw new ApiError(400, "Invalid audit action or module.");
  }
  if (!recordId || !summary) {
    throw new ApiError(400, "Audit record reference and summary are required.");
  }

  const allowedFields = new Set(AUDIT_SAFE_CHANGE_FIELDS[module] || []);
  const safeChanges = changes
    .filter((change) => allowedFields.has(change.field))
    .map((change) => ({
      field: change.field,
      before: toAuditValue(change.before),
      after: toAuditValue(change.after)
    }));

  const options = session ? { session, ordered: true } : { ordered: true };
  const [auditLog] = await AuditLog.create(
    [
      {
        actor: {
          userId: actor._id,
          name: String(actor.name).slice(0, 80),
          role: actor.role
        },
        action,
        module,
        recordId: String(recordId).slice(0, 100),
        recordReference: String(recordReference || "").slice(0, 120),
        summary: String(summary).slice(0, 300),
        changes: safeChanges
      }
    ],
    options
  );
  if (!session) {
    emitDashboardEvent(DASHBOARD_EVENTS.AUDIT_LOGS_CHANGED, auditLog._id);
  }
  return auditLog;
};

export const getAuditLogs = async ({
  search = "",
  userId = "",
  role = "all",
  module = "all",
  action = "all",
  dateFrom = "",
  dateTo = "",
  page = 1,
  limit = 20
}) => {
  assertDbConnected();
  const filter = {};
  if (userId) filter["actor.userId"] = userId;
  if (role !== "all") filter["actor.role"] = role;
  if (module !== "all") filter.module = module;
  if (action !== "all") filter.action = action;
  if (dateFrom || dateTo) {
    filter.createdAt = {};
    if (dateFrom) filter.createdAt.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
    if (dateTo) filter.createdAt.$lt = new Date(
      new Date(`${dateTo}T00:00:00.000Z`).getTime() + 24 * 60 * 60 * 1000
    );
  }
  if (search) {
    filter.$text = { $search: search };
  }

  const skip = (page - 1) * limit;
  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(filter)
  ]);
  return {
    logs,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const getAuditLogById = async (id) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid audit log ID.");
  const log = await AuditLog.findById(id).lean();
  if (!log) throw new ApiError(404, "Audit log not found.");
  return log;
};

export const getAuditLogFilterOptions = async () => {
  assertDbConnected();
  const users = await User.find({})
    .select("_id name role")
    .sort({ name: 1 })
    .lean();
  return {
    users: users.map(({ _id, name, role }) => ({ id: _id, name, role })),
    roles: ALL_ROLES,
    modules: AUDIT_MODULES,
    actions: AUDIT_ACTIONS
  };
};
