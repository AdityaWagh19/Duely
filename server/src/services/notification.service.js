const mongoose = require('mongoose');
const AppError = require('../utils/AppError');
const Notification = require('../models/Notification');
const { serializeNotification } = require('../utils/serialize');

const LIST_LIMIT = 50;

function toObjectId(userId) {
  return new mongoose.Types.ObjectId(String(userId));
}

/**
 * Latest 50 notifications: unread first, then newest first.
 * `unreadCount` counts every unread notification for the user.
 */
async function list(userId) {
  const [docs, unreadCount] = await Promise.all([
    Notification.aggregate([
      { $match: { userId: toObjectId(userId) } },
      { $addFields: { unreadRank: { $cond: [{ $eq: ['$readAt', null] }, 0, 1] } } },
      { $sort: { unreadRank: 1, createdAt: -1, _id: -1 } },
      { $limit: LIST_LIMIT },
    ]),
    Notification.countDocuments({ userId, readAt: null }),
  ]);

  return { items: docs.map(serializeNotification), unreadCount };
}

/** Marks one notification read; repeated calls keep the original readAt. */
async function markRead(userId, id) {
  const notification = await Notification.findOne({ _id: id, userId });
  if (!notification) throw new AppError(404, 'NOT_FOUND', 'Notification not found');

  if (!notification.readAt) {
    notification.readAt = new Date();
    await notification.save();
  }

  return serializeNotification(notification);
}

/** Removes every notification belonging to one subscription (delete/edit/cancel). */
async function deleteForSubscription(userId, subscriptionId) {
  await Notification.deleteMany({ userId, subscriptionId });
}

/** Marks every unread notification of the user read. */
async function markAllRead(userId) {
  const result = await Notification.updateMany(
    { userId, readAt: null },
    { $set: { readAt: new Date() } },
  );
  return { updated: result.modifiedCount };
}

module.exports = { list, markRead, markAllRead, deleteForSubscription };
