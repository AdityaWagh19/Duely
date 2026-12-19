const mongoose = require('mongoose');
const { CATEGORIES, BILLING_CYCLES, SUBSCRIPTION_STATUSES, MAX_COST } = require('../utils/constants');

const subscriptionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [1, 'Name is required'],
      maxlength: [80, 'Name must be at most 80 characters'],
    },
    vendor: {
      type: String,
      trim: true,
      maxlength: [80, 'Vendor must be at most 80 characters'],
      default: null,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: { values: CATEGORIES, message: `Category must be one of: ${CATEGORIES.join(', ')}` },
    },
    cost: {
      type: Number,
      required: [true, 'Cost is required'],
      min: [0, 'Cost must be greater than or equal to 0'],
      max: [MAX_COST, 'Cost must be at most 1,000,000,000'],
    },
    billingCycle: {
      type: String,
      required: [true, 'Billing cycle is required'],
      enum: {
        values: BILLING_CYCLES,
        message: `Billing cycle must be one of: ${BILLING_CYCLES.join(', ')}`,
      },
    },
    nextRenewalDate: {
      type: Date,
      required: [true, 'Next renewal date is required'],
    },
    seats: {
      type: Number,
      default: 1,
      min: [1, 'Seats must be at least 1'],
      max: [10000, 'Seats must be at most 10,000'],
      validate: { validator: Number.isInteger, message: 'Seats must be a whole number' },
    },
    status: {
      type: String,
      enum: {
        values: SUBSCRIPTION_STATUSES,
        message: `Status must be one of: ${SUBSCRIPTION_STATUSES.join(', ')}`,
      },
      default: 'active',
    },
    autoRenew: {
      type: Boolean,
      default: true,
    },
    owner: {
      type: String,
      trim: true,
      maxlength: [80, 'Owner must be at most 80 characters'],
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes must be at most 500 characters'],
      default: null,
    },
  },
  { timestamps: true },
);

subscriptionSchema.index({ userId: 1, status: 1, nextRenewalDate: 1 });
subscriptionSchema.index({ userId: 1, category: 1 });

module.exports = mongoose.model('Subscription', subscriptionSchema);
