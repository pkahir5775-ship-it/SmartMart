import { ROLES } from "../constants/roles.js";
import { ApiError } from "../utils/ApiError.js";

/**
 * Reusable role-based access control middleware.
 * Usage: router.get("/path", verifyJWT, authorizeRoles(ROLES.ADMIN, ROLES.STORE_MANAGER), handler)
 */
export const authorizeRoles = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, "Authentication required."));
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new ApiError(403, `Access denied. Insufficient permissions for role '${req.user.role}'.`)
    );
  }

  return next();
};

export const requireAdmin = authorizeRoles(ROLES.ADMIN);
export const requireStoreManagement = authorizeRoles(ROLES.ADMIN, ROLES.STORE_MANAGER);
export const requirePosAccess = authorizeRoles(
  ROLES.ADMIN,
  ROLES.STORE_MANAGER,
  ROLES.CASHIER
);
