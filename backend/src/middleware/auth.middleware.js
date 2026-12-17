import mongoose from "mongoose";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { USER_STATUSES } from "../constants/roles.js";
import { getEffectiveUserStatus } from "../utils/userStatus.js";

/**
 * Verifies the Bearer JWT from the Authorization header,
 * confirms the user exists in MongoDB and is active, and attaches req.user.
 */
export const verifyJWT = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;

  if (!token) {
    throw new ApiError(401, "Authentication required. Missing access token.");
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error.name === "TokenExpiredError") {
      throw new ApiError(401, "Session expired. Please log in again.");
    }
    throw new ApiError(401, "Invalid access token.");
  }

  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new ApiError(401, "User account no longer exists.");
  }

  if (
    !user.isActive ||
    getEffectiveUserStatus(user) !== USER_STATUSES.ACTIVE
  ) {
    throw new ApiError(
      403,
      "Your account has been disabled. Please contact Admin."
    );
  }

  req.user = user;
  next();
});
