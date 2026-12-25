import { Server } from "socket.io";
import mongoose from "mongoose";
import { User } from "../models/User.js";
import { USER_STATUSES } from "../constants/roles.js";
import { getEffectiveUserStatus } from "../utils/userStatus.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { allowedClientOrigins } from "./cors.js";

let ioInstance = null;

/**
 * Authenticated clients join both their role room and their private user room.
 */
export const initSocket = (httpServer) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: allowedClientOrigins,
      credentials: true
    }
  });

  ioInstance.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error("Socket authentication required"));
    }

    try {
      const decoded = verifyAccessToken(token);
      if (mongoose.connection.readyState !== 1) {
        return next(new Error("Socket authentication unavailable"));
      }
      const user = await User.findById(decoded.sub).select("_id role isActive status");
      if (
        !user ||
        !user.isActive ||
        getEffectiveUserStatus(user) !== USER_STATUSES.ACTIVE
      ) {
        return next(new Error("Socket account is inactive"));
      }
      socket.user = { id: user._id.toString(), role: user.role };
      return next();
    } catch {
      return next(new Error("Socket authentication failed"));
    }
  });

  ioInstance.on("connection", (socket) => {
    if (socket.user?.role) {
      socket.join(`role:${socket.user.role}`);
      socket.join(`user:${socket.user.id}`);
    }

    socket.on("disconnect", () => {
    });
  });

  return ioInstance;
};

export const getIO = () => ioInstance;
