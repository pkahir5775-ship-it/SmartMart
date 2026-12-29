import http from "node:http";
import mongoose from "mongoose";
import app from "./app.js";
import { env, validateEnv } from "./config/env.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { initSocket } from "./config/socket.js";
import { SERVER_LISTEN_HOST } from "./config/network.js";
import { startNotificationSweepJob } from "./jobs/notificationSweep.job.js";
import {
  startPaymentReconciliationJob,
  stopPaymentReconciliationJob
} from "./jobs/paymentReconciliation.job.js";
import {
  startPurchaseOrderEmailDeliveryJob,
  stopPurchaseOrderEmailDeliveryJob
} from "./jobs/purchaseOrderEmailDelivery.job.js";
import { Notification } from "./models/Notification.js";

const startServer = async () => {
  try {
    const envStatus = validateEnv();
    if (!envStatus.isValid) {
      if (env.nodeEnv === "production") {
        const error = new Error(
          `Required production configuration is missing or invalid: ${envStatus.unconfigured.join(", ")}`,
        );
        error.code = "INVALID_ENV";
        throw error;
      }
      console.warn(
        `[Env] Unconfigured variables (${envStatus.unconfigured.join(", ")}). Update backend/.env before using database or auth features.`,
      );
    }

    await connectDB();

    const httpServer = http.createServer(app);
    initSocket(httpServer);
    if (mongoose.connection.readyState === 1) {
      await Notification.init();
      startNotificationSweepJob();
      startPaymentReconciliationJob();
      startPurchaseOrderEmailDeliveryJob();
    }

    httpServer.on("error", (error) => {
      console.error(
        "[Server] HTTP server error:",
        error.code || error.name || "Error",
      );
      process.exit(1);
    });

    httpServer.listen(env.port, SERVER_LISTEN_HOST, () => {
      console.log(
        `[Server] SmartMart backend listening on port ${env.port} (${env.nodeEnv})`,
      );
    });

    const shutdown = async (signal) => {
      console.log(`[Server] ${signal} received. Shutting down gracefully...`);
      httpServer.close(async () => {
        await stopPurchaseOrderEmailDeliveryJob();
        await stopPaymentReconciliationJob();
        await disconnectDB();
        process.exit(0);
      });
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    const details =
      error.code === "INVALID_ENV"
        ? error.message
        : error.name || "Unexpected error";
    console.error("[Server] Failed to start:", details);
    process.exit(1);
  }
};

process.on("unhandledRejection", (reason) => {
  console.error(
    "[Process] Unhandled rejection:",
    reason instanceof Error ? reason.name : typeof reason,
  );
  process.exit(1);
});

process.on("uncaughtException", (error) => {
  console.error("[Process] Uncaught exception:", error.name || "Error");
  process.exit(1);
});

startServer();
