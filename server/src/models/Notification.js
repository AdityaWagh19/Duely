const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User is required'],
      index: true,
    },
    subscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subscription',
      required: [true, 'Subscription is required'],
    },
    type: {
      type: String,
      enum: ['renewal'],
      default: 'renewal',
    },
    message: {
      type: String,
      required: [true, 'Message is required'],
      trim: true,
    },
    dueDate: {
      type: Date,
      required: [true, 'Due date is required'],
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

// Idempotency key: one alert per user, subscription, type and renewal date.
notificationSchema.index({ userId: 1, subscriptionId: 1, type: 1, dueDate: 1 }, { unique: true });
notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
