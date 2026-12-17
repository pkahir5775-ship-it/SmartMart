import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { NOTIFICATION_ROLES, Notification } from "../models/Notification.js";
import { USER_STATUSES } from "../constants/roles.js";
import { User } from "../models/User.js";
import { createNotificationEvent } from "./notification.service.js";

test("notification event creation is recipient-scoped and uses unique-key upserts", async () => {
  const readyStateDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const originalUserFind = User.find;
  const originalNotificationUpdateOne = Notification.updateOne;
  const originalNotificationFind = Notification.find;
  const recipients = [
    { _id: new mongoose.Types.ObjectId() },
    { _id: new mongoose.Types.ObjectId() }
  ];
  const written = [];
  const session = { id: "test-session" };
  let userFilter;

  mongoose.connection.readyState = 1;
  User.find = (filter) => {
    userFilter = filter;
    return {
      select() {
        return this;
      },
      session(receivedSession) {
        assert.equal(receivedSession, session);
        return this;
      },
      lean: async () => recipients
    };
  };
  Notification.updateOne = async (filter, update, options) => {
    written.push({ filter, update, options });
    return { upsertedCount: 1 };
  };
  Notification.find = (_filter) => ({
    select() {
      return this;
    },
    session(receivedSession) {
      assert.equal(receivedSession, session);
      return this;
    },
    lean: async () =>
      written.map(({ filter: writtenFilter, update }) => ({
        _id: update.$setOnInsert._id,
        recipientId: writtenFilter.recipientId,
        ...update.$setOnInsert
      }))
  });

  try {
    const records = await createNotificationEvent(
      {
        eventKey: "sale:test-sale",
        type: "sale",
        title: "New sale completed",
        message: "Sale was completed.",
        recordType: "Sale",
        recordId: "test-sale",
        recordReference: "SALE-TEST"
      },
      session
    );

    assert.deepEqual(userFilter.role.$in, NOTIFICATION_ROLES);
    assert.equal(userFilter.status, USER_STATUSES.ACTIVE);
    assert.equal(userFilter.isActive, true);
    assert.equal(written.length, 2);
    assert.deepEqual(
      written[0].filter,
      { recipientId: recipients[0]._id, eventKey: "sale:test-sale" }
    );
    assert.equal(written[0].options.session, session);
    assert.equal(written[0].options.upsert, true);
    assert.equal(written[0].update.$setOnInsert.type, "sale");
    assert.equal(records.length, recipients.length);
  } finally {
    User.find = originalUserFind;
    Notification.updateOne = originalNotificationUpdateOne;
    Notification.find = originalNotificationFind;
    if (readyStateDescriptor) {
      Object.defineProperty(mongoose.connection, "readyState", readyStateDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
  }
});
