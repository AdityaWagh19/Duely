const mongoose = require('mongoose');
const Subscription = require('../models/Subscription');
const { CATEGORIES } = require('../utils/constants');
const { CYCLE_MONTHS, round2 } = require('../utils/money');
const { startOfUTCDay, addDaysUTC, diffInDaysUTC } = require('../utils/dates');
const { serializeSubscription } = require('../utils/serialize');

const CATEGORY_ORDER = new Map(CATEGORIES.map((category, index) => [category, index]));

// Divisor for an aggregation $divide: monthly=1, quarterly=3, yearly=12.
const CYCLE_DIVISOR_EXPR = {
  $switch: {
    branches: Object.entries(CYCLE_MONTHS).map(([cycle, months]) => ({
      case: { $eq: ['$billingCycle', cycle] },
      then: months,
    })),
    default: 1,
  },
};

function toObjectId(userId) {
  return new mongoose.Types.ObjectId(String(userId));
}

/** Active subscription spend totals normalized to a monthly amount. */
async function getSummary(userId) {
  const rows = await Subscription.aggregate([
    { $match: { userId: toObjectId(userId), status: 'active' } },
    {
      $group: {
        _id: null,
        rawMonthlyTotal: { $sum: { $divide: ['$cost', CYCLE_DIVISOR_EXPR] } },
        activeCount: { $sum: 1 },
      },
    },
  ]);

  const row = rows[0];
  if (!row) return { monthlyTotal: 0, yearlyProjection: 0, activeCount: 0 };

  return {
    monthlyTotal: round2(row.rawMonthlyTotal),
    yearlyProjection: round2(row.rawMonthlyTotal * 12),
    activeCount: row.activeCount,
  };
}

/**
 * Raw (unrounded) monthly spend per category for active subscriptions,
 * sorted by monthly spend descending, then canonical category order.
 * Budgets use the raw values so classification never sees rounded totals.
 */
async function getCategorySpend(userId) {
  const rows = await Subscription.aggregate([
    { $match: { userId: toObjectId(userId), status: 'active' } },
    {
      $group: {
        _id: '$category',
        monthlySpend: { $sum: { $divide: ['$cost', CYCLE_DIVISOR_EXPR] } },
        count: { $sum: 1 },
      },
    },
  ]);

  return rows
    .map((row) => ({
      category: row._id,
      monthlySpend: row.monthlySpend,
      count: row.count,
    }))
    .sort((a, b) => {
      if (b.monthlySpend !== a.monthlySpend) return b.monthlySpend - a.monthlySpend;
      return (CATEGORY_ORDER.get(a.category) ?? 99) - (CATEGORY_ORDER.get(b.category) ?? 99);
    });
}

/** Category breakdown rounded for API output. */
async function getByCategory(userId) {
  const rows = await getCategorySpend(userId);
  return rows.map((row) => ({
    category: row.category,
    monthlySpend: round2(row.monthlySpend),
    count: row.count,
  }));
}

/** Active renewals between today (UTC) and today + days inclusive. */
async function getUpcoming(userId, days = 30) {
  const today = startOfUTCDay(new Date());
  const windowEnd = addDaysUTC(today, days);

  const docs = await Subscription.find({
    userId,
    status: 'active',
    nextRenewalDate: { $gte: today, $lte: windowEnd },
  }).sort({ nextRenewalDate: 1, _id: 1 });

  return docs.map((doc) => ({
    ...serializeSubscription(doc),
    daysUntil: diffInDaysUTC(doc.nextRenewalDate, today),
  }));
}

module.exports = { getSummary, getCategorySpend, getByCategory, getUpcoming };
