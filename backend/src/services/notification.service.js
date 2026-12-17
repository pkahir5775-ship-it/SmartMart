import mongoose from "mongoose";
import { NOTIFICATION_ROLES, Notification } from "../models/Notification.js";
import { USER_STATUSES } from "../constants/roles.js";
import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { getIO } from "../config/socket.js";

const assertDbConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new ApiError(503, "Database is not connected.");
  }
};

const toPublicNotification = (notification) => {
  const result =
    typeof notification?.toObject === "function"
      ? notification.toObject()
      : { ...notification };
  delete result.recipientId;
  delete result.eventKey;
  delete result.__v;
  return result;
};

const emitOneNotification = (notification) => {
  const io = getIO();
  if (!io) return;
  io.to(`user:${notification.recipientId}`).emit(
    "notifications:new",
    toPublicNotification(notification)
  );
};

export const emitNotifications = (notifications = []) => {
  notifications.forEach(emitOneNotification);
};

export const createNotificationEvent = async (
  {
    eventKey,
    type,
    title,
    message,
    recordType,
    recordId,
    recordReference = ""
  },
  session = null
) => {
  assertDbConnected();
  if (!eventKey || !recordId) {
    throw new ApiError(400, "A notification event key and record ID are required.");
  }

  let userQuery = User.find({
    role: { $in: NOTIFICATION_ROLES },
    isActive: true,
    status: USER_STATUSES.ACTIVE
  }).select("_id");
  if (session) userQuery = userQuery.session(session);
  const recipients = await userQuery.lean();
  const insertedIds = [];

  for (const recipient of recipients) {
    const notificationId = new mongoose.Types.ObjectId();
    const options = {
      upsert: true,
      setDefaultsOnInsert: true,
      runValidators: true
    };
    if (session) options.session = session;
    const result = await Notification.updateOne(
      { recipientId: recipient._id, eventKey },
      {
        $setOnInsert: {
          _id: notificationId,
          recipientId: recipient._id,
          eventKey,
          type,
          title,
          message,
          recordType,
          recordId: String(recordId),
          recordReference
        }
      },
      options
    );
    if (result.upsertedCount > 0) insertedIds.push(notificationId);
  }

  if (insertedIds.length === 0) return [];
  let createdQuery = Notification.find({ _id: { $in: insertedIds } })
    .select("-eventKey");
  if (session) createdQuery = createdQuery.session(session);
  return createdQuery.lean();
};

export const createAndEmitNotificationEvent = async (event, session = null) => {
  const notifications = await createNotificationEvent(event, session);
  if (!session) emitNotifications(notifications);
  return notifications;
};

export const getNotifications = async (
  recipientId,
  { page = 1, limit = 20 } = {}
) => {
  assertDbConnected();
  const filter = { recipientId };
  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .select("-recipientId -eventKey")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ ...filter, isRead: false })
  ]);
  return {
    notifications,
    unreadCount,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
};

export const markNotificationRead = async (notificationId, recipientId) => {
  assertDbConnected();
  if (!mongoose.isValidObjectId(notificationId)) {
    throw new ApiError(400, "Invalid notification ID.");
  }
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipientId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true, runValidators: true }
  )
    .select("-recipientId -eventKey")
    .lean();
  if (notification) return notification;

  const existing = await Notification.findOne({
    _id: notificationId,
    recipientId
  })
    .select("-recipientId -eventKey")
    .lean();
  if (!existing) throw new ApiError(404, "Notification not found.");
  return existing;
};

export const markAllNotificationsRead = async (recipientId) => {
  assertDbConnected();
  const result = await Notification.updateMany(
    { recipientId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return { markedRead: result.modifiedCount };
};
