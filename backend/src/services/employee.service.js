import mongoose from "mongoose";
import { EMPLOYEE_ROLES, USER_STATUSES } from "../constants/roles.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { getEffectiveUserStatus } from "../utils/userStatus.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";

const assertDatabaseConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const employeeProjection =
  "name mobile email role isActive status statusHistory createdAt";

const toEmployeeSummary = (employee) => ({
  id: employee._id,
  name: employee.name,
  mobile: employee.mobile || "",
  email: employee.email,
  role: employee.role,
  status: getEffectiveUserStatus(employee),
  isActive: employee.isActive,
  statusHistory: employee.statusHistory || [],
  createdAt: employee.createdAt
});

export const getEmployees = async ({
  search = "",
  role = "all",
  status = "all",
  page = 1,
  limit = 20
}) => {
  assertDatabaseConnected();

  const conditions = [{ role: { $in: EMPLOYEE_ROLES } }];
  if (role !== "all") conditions.push({ role });

  if (status === USER_STATUSES.ACTIVE) {
    conditions.push({
      $or: [
        { status: USER_STATUSES.ACTIVE, isActive: true },
        { status: { $exists: false }, isActive: true }
      ]
    });
  } else if (status === USER_STATUSES.DISABLED) {
    conditions.push({
      $or: [
        { status: USER_STATUSES.DISABLED },
        { status: { $exists: false }, isActive: false },
        { status: USER_STATUSES.ACTIVE, isActive: false }
      ]
    });
  } else if (status !== "all") {
    conditions.push({ status });
  }

  if (search) {
    const searchRegex = new RegExp(escapeRegex(search), "i");
    conditions.push({
      $or: [
        { name: searchRegex },
        { email: searchRegex },
        { mobile: searchRegex }
      ]
    });
  }

  const filter = { $and: conditions };
  const skip = (page - 1) * limit;
  const [employees, total] = await Promise.all([
    User.find(filter)
      .select(employeeProjection)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter)
  ]);

  return {
    employees: employees.map(toEmployeeSummary),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

const getEmployeeForAction = async (employeeId, adminId) => {
  if (!mongoose.isValidObjectId(employeeId)) {
    throw new ApiError(400, "Invalid employee ID.");
  }

  const employee = await User.findById(employeeId);
  if (!employee) {
    throw new ApiError(404, "Employee not found.");
  }
  if (String(employee._id) === String(adminId)) {
    throw new ApiError(403, "You cannot change your own Admin account.");
  }
  if (!EMPLOYEE_ROLES.includes(employee.role)) {
    throw new ApiError(403, "Only Cashier and Store Manager accounts can be managed here.");
  }

  return employee;
};

const statusCondition = (status) => {
  if (status === USER_STATUSES.ACTIVE) {
    return {
      $or: [
        { status: USER_STATUSES.ACTIVE, isActive: true },
        { status: { $exists: false }, isActive: true }
      ]
    };
  }
  if (status === USER_STATUSES.DISABLED) {
    return {
      $or: [
        { status: USER_STATUSES.DISABLED },
        { status: { $exists: false }, isActive: false },
        { status: USER_STATUSES.ACTIVE, isActive: false }
      ]
    };
  }
  return { status };
};

const transitionEmployeeStatus = async ({
  employeeId,
  adminId,
  fromStatus,
  toStatus
}) => {
  assertDatabaseConnected();
  const employee = await getEmployeeForAction(employeeId, adminId);
  const currentStatus = getEffectiveUserStatus(employee);

  if (currentStatus !== fromStatus) {
    throw new ApiError(
      409,
      `This employee is ${currentStatus.toLowerCase()} and cannot be changed to ${toStatus.toLowerCase()}.`
    );
  }

  const updatedEmployee = await User.findOneAndUpdate(
    {
      _id: employee._id,
      role: { $in: EMPLOYEE_ROLES },
      ...statusCondition(fromStatus)
    },
    {
      $set: {
        status: toStatus,
        isActive: toStatus === USER_STATUSES.ACTIVE
      },
      $push: {
        statusHistory: {
          status: toStatus,
          changedAt: new Date(),
          changedBy: adminId
        }
      }
    },
    { new: true, runValidators: true }
  );

  if (!updatedEmployee) {
    throw new ApiError(409, "Employee status changed concurrently. Refresh and try again.");
  }

  emitDashboardEvent(DASHBOARD_EVENTS.EMPLOYEES_CHANGED, updatedEmployee._id);
  return toEmployeeSummary(updatedEmployee);
};

export const approveEmployee = ({ employeeId, adminId }) =>
  transitionEmployeeStatus({
    employeeId,
    adminId,
    fromStatus: USER_STATUSES.PENDING,
    toStatus: USER_STATUSES.ACTIVE
  });

export const rejectEmployee = ({ employeeId, adminId }) =>
  transitionEmployeeStatus({
    employeeId,
    adminId,
    fromStatus: USER_STATUSES.PENDING,
    toStatus: USER_STATUSES.REJECTED
  });

export const disableEmployee = ({ employeeId, adminId }) =>
  transitionEmployeeStatus({
    employeeId,
    adminId,
    fromStatus: USER_STATUSES.ACTIVE,
    toStatus: USER_STATUSES.DISABLED
  });

export const enableEmployee = ({ employeeId, adminId }) =>
  transitionEmployeeStatus({
    employeeId,
    adminId,
    fromStatus: USER_STATUSES.DISABLED,
    toStatus: USER_STATUSES.ACTIVE
  });
