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

  // Log slow queries in development
  if (env.nodeEnv !== "production") {
    mongoose.set("debug", (collectionName, method, query, doc) => {
      console.log(`[MongoDB] ${collectionName}.${method}`, JSON.stringify(query), doc);
    });
  }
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

  // Calculate pool size based on environment
  // Render free tier has limited connections, use smaller pool
  const maxPoolSize = env.nodeEnv === "production"
    ? Math.max(4, Math.min(20, parseInt(process.env.MONGODB_MAX_POOL_SIZE || "20", 10)))
    : 10;

  const minPoolSize = Math.max(1, Math.floor(maxPoolSize * 0.25));

  try {
    await mongoose.connect(env.mongodbUri, {
      maxPoolSize,
      minPoolSize,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      maxIdleTimeMS: 30000,
      family: 4, // Use IPv4, skip trying IPv6
      retryWrites: true,
      w: "majority",
    });
    console.log(`[MongoDB] Connection pool configured: min=${minPoolSize}, max=${maxPoolSize}`);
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
