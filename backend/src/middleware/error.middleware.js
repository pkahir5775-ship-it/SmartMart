import { env } from "../config/env.js";

/**
 * Global Express error middleware.
 * Normalizes operational ApiErrors, Mongoose errors, JWT errors, and malformed JSON bodies.
 */
export const errorHandler = (err, _req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal server error";
  let errors = err.errors || [];

  if (err.type === "entity.parse.failed" || (err instanceof SyntaxError && err.status === 400)) {
    statusCode = 400;
    message = "Invalid JSON request payload";
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid identifier format for field '${err.path}'`;
  } else if (err.code === 11000) {
    statusCode = 409;
    const duplicateField = Object.keys(err.keyPattern || {})[0] || "field";
    message = `Duplicate value for '${duplicateField}'`;
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Database validation failed";
    errors = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message
    }));
  } else if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Invalid or expired authentication token";
  }

  if (statusCode >= 500 && env.nodeEnv === "production") {
    if (statusCode === 500) {
      console.error("[API] Unhandled server error:", err.name || "Error");
    }
    message = "Internal server error";
    errors = [];
  }

  res.status(statusCode).json({
    success: false,
    statusCode,
    message,
    errors,
    ...(env.nodeEnv === "development" && { stack: err.stack })
  });
};
