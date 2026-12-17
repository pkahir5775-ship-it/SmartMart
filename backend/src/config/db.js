import mongoose from "mongoose";
import { env, isConfiguredValue } from "./env.js";

let listenersRegistered = false;

/**
 * Returns true only when MONGODB_URI is provided and is not a placeholder string.
 */
export const isMongoConfigured = () => {
  if (!isConfiguredValue(env.mongodbUri)) {
    return false;
  }

  return (
    env.mongodbUri.startsWith("mongodb://") ||
    env.mongodbUri.startsWith("mongodb+srv://")
  );
};

const registerConnectionListeners = () => {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on("connected", () => {
    console.log("[MongoDB] Connected");
  });

  mongoose.connection.on("error", (error) => {
    console.error("[MongoDB] Connection error:", error.name || "Error");
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("[MongoDB] Disconnected");
  });
};

/**
 * Connects to MongoDB only when a valid MONGODB_URI is configured.
 * Never logs connection credentials.
 */
export const connectDB = async () => {
  if (!isMongoConfigured()) {
    console.warn(
      "[MongoDB] Skipped connection: MONGODB_URI is not configured yet. Create backend/.env from backend/.env.example to connect."
    );
    return { connected: false, reason: "not_configured" };
  }

  registerConnectionListeners();

  try {
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 10000
    });
    return { connected: true };
  } catch (error) {
    console.error("[MongoDB] Failed to connect:", error.name || "Error");
    throw error;
  }
};

/**
 * Gracefully closes an active Mongoose connection during server shutdown.
 */
export const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};
