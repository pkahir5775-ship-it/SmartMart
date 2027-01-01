import mongoose from "mongoose";
import { User } from "../models/User.js";
import {
  EMPLOYEE_ROLES,
  ROLES,
  USER_STATUSES
} from "../constants/roles.js";
import { ApiError } from "../utils/ApiError.js";
import { signAccessToken } from "../utils/jwt.js";
import { getEffectiveUserStatus } from "../utils/userStatus.js";
import { DASHBOARD_EVENTS } from "../constants/dashboardEvents.js";
import { emitDashboardEvent } from "./dashboardEvent.service.js";
import { createAndEmitNotificationEvent } from "./notification.service.js";

const assertDatabaseConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(
      503,
      "Database is not connected. Configure MONGODB_URI in backend/.env and restart the server."
    );
  }
};

const formatUserProfile = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  mobile: user.mobile || "",
  role: user.role,
  isActive: user.isActive,
  status: getEffectiveUserStatus(user),
  createdAt: user.createdAt,
  updatedAt: user.updatedAt
});

export const signupUser = async ({ name, mobile, email, password, role }) => {
  assertDatabaseConnected();

  if (!EMPLOYEE_ROLES.includes(role)) {
    throw new ApiError(400, "Public signup is only available for Cashier and Store Manager roles.");
  }
  if (typeof mobile !== "string" || !/^[0-9]{10}$/.test(mobile)) {
    throw new ApiError(
      400,
      "Mobile number must be exactly 10 digits (0-9), with no spaces or country code."
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  const duplicate = await User.findOne({
    $or: [{ email: normalizedEmail }, { mobile }]
  })
    .select("email mobile")
    .lean();
  if (duplicate) {
    throw new ApiError(409, "An account with this email or mobile number already exists.");
  }

  try {
    const user = await User.create({
      name,
      mobile,
      email: normalizedEmail,
      password,
      role,
      status: USER_STATUSES.PENDING,
      isActive: false,
      statusHistory: [{ status: USER_STATUSES.PENDING }]
    });
    emitDashboardEvent(DASHBOARD_EVENTS.EMPLOYEES_CHANGED, user._id);

    // Send notification to admins for pending approval
    const roleLabel = role === "StoreManager" ? "Store Manager" : role;
    await createAndEmitNotificationEvent({
      eventKey: `employee:signup:${user._id}`,
      type: "employee_signup",
      title: "New employee signup pending approval",
      message: `${user.name} signed up as ${roleLabel} and requires Admin approval.`,
      recordType: "User",
      recordId: user._id,
      recordReference: user.email
    });

    return {
      user: {
        id: user._id,
        name: user.name,
        mobile: user.mobile,
        email: user.email,
        role: user.role,
        status: USER_STATUSES.PENDING,
        createdAt: user.createdAt
      }
    };
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError(409, "An account with this email or mobile number already exists.");
    }
    throw error;
  }
};

export const getSetupStatus = async () => {
  assertDatabaseConnected();
  const adminCount = await User.countDocuments({ role: ROLES.ADMIN });
  return { adminExists: adminCount > 0 };
};

export const setupInitialAdmin = async ({ name, email, password }) => {
  assertDatabaseConnected();

  const existingAdmin = await User.exists({ role: ROLES.ADMIN });
  if (existingAdmin) {
    throw new ApiError(
      403,
      "Initial Admin account already exists. Public Admin registration is disabled."
    );
  }

  const existingEmail = await User.exists({ email });
  if (existingEmail) {
    throw new ApiError(409, "An account with this email already exists.");
  }

  const adminUser = await User.create({
    name,
    email,
    password,
    role: ROLES.ADMIN,
    isActive: true
  });

  const token = signAccessToken(adminUser);

  return {
    token,
    user: formatUserProfile(adminUser)
  };
};

export const loginUser = async ({ email, password }) => {
  assertDatabaseConnected();

  const user = await User.findOne({ email }).select("+password");
  if (!user) {
    throw new ApiError(401, "Invalid email or password.");
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new ApiError(401, "Invalid email or password.");
  }

  const status = getEffectiveUserStatus(user);
  if (status === USER_STATUSES.PENDING) {
    throw new ApiError(403, "Your account is waiting for Admin approval.");
  }
  if (status === USER_STATUSES.REJECTED) {
    throw new ApiError(403, "Your registration request was rejected. Please contact Admin.");
  }
  if (!user.isActive || status !== USER_STATUSES.ACTIVE) {
    throw new ApiError(
      403,
      "Your account has been disabled. Please contact Admin."
    );
  }

  const token = signAccessToken(user);

  return {
    token,
    user: formatUserProfile(user)
  };
};

export const getCurrentUserProfile = async (userId) => {
  assertDatabaseConnected();

  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, "User account not found.");
  }

  return formatUserProfile(user);
};

export const changeUserPassword = async ({
  userId,
  currentPassword,
  newPassword
}) => {
  assertDatabaseConnected();

  const user = await User.findById(userId).select("+password");
  if (!user) {
    throw new ApiError(404, "User account not found.");
  }

  const isCurrentValid = await user.comparePassword(currentPassword);
  if (!isCurrentValid) {
    throw new ApiError(401, "Current password is incorrect.");
  }

  user.password = newPassword;
  await user.save();

  return { updated: true };
};
