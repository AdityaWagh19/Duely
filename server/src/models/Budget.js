const mongoose = require('mongoose');
const { CATEGORIES, MAX_COST } = require('../utils/constants');

const budgetSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User is required'],
      index: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: { values: CATEGORIES, message: `Category must be one of: ${CATEGORIES.join(', ')}` },
    },
    monthlyLimit: {
      type: Number,
      required: [true, 'Monthly limit is required'],
      max: [MAX_COST, 'Monthly limit must be at most 1,000,000,000'],
      validate: {
        validator: (value) => typeof value === 'number' && Number.isFinite(value) && value > 0,
        message: 'Monthly limit must be greater than 0',
      },
    },
  },
  { timestamps: true },
);

budgetSchema.index({ userId: 1, category: 1 }, { unique: true });

module.exports = mongoose.model('Budget', budgetSchema);
