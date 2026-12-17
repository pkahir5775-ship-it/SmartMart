import mongoose from "mongoose";
import { env } from "../config/env.js";
import { isMongoConfigured } from "../config/db.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const DB_STATES = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting"
};

export const getHealthStatus = asyncHandler(async (_req, res) => {
  const dbState = DB_STATES[mongoose.connection.readyState] || "unknown";
  const databaseConfigured = isMongoConfigured();
  const isReady =
    env.nodeEnv !== "production" ||
    (databaseConfigured && dbState === "connected");

  res.status(isReady ? 200 : 503).json(
    new ApiResponse(
      isReady ? 200 : 503,
      {
        service: "smartmart-backend",
        status: isReady ? "ok" : "not_ready",
        environment: env.nodeEnv,
        uptimeSeconds: Math.floor(process.uptime()),
        database: dbState,
        databaseConfigured,
        timestamp: new Date().toISOString()
      },
      "SmartMart API is running"
    )
  );
});
