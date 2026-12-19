const User = require('../models/User');
const Subscription = require('../models/Subscription');
const Notification = require('../models/Notification');
const notificationService = require('./notification.service');
const { CYCLE_MONTHS } = require('../utils/money');
const {
  startOfUTCDay,
  addDaysUTC,
  addMonthsUTC,
  diffInDaysUTC,
  todayStringUTC,
} = require('../utils/dates');

const MAX_ROLL_ITERATIONS = 1200;
const THROTTLE_MAX_ENTRIES = 5000;

// Per-user daily throttle and in-flight de-duplication for lazy refresh.
const throttle = new Set();
const inFlight = new Map();

/** Advances `date` by whole billing cycles until it is on/after `today` (UTC). */
function rollRenewalDate(date, billingCycle, today) {
  const months = CYCLE_MONTHS[billingCycle];
  let next = date;
  let iterations = 0;
  while (next < today && iterations < MAX_ROLL_ITERATIONS) {
    next = addMonthsUTC(next, months);
    iterations += 1;
  }
  return next;
}

/** "Figma renews in 3 days" / "GitHub expires tomorrow" / "Slack renews today". */
function buildRenewalMessage(subscription, daysUntil) {
  const verb = subscription.autoRenew ? 'renews' : 'expires';
  let when = `in ${daysUntil} days`;
  if (daysUntil <= 0) when = 'today';
  else if (daysUntil === 1) when = 'tomorrow';
  return `${subscription.name} ${verb} ${when}`;
}

/**
 * One idempotent renewal pass for a user:
 * 1. Roll past active auto-renew dates forward; cancel past non-auto-renew ones.
 * 2. Upsert alerts for active renewals inside [today, today + alertDays].
 */
async function sweepUser(userId, now = new Date()) {
  const user = await User.findById(userId).select('alertDays').lean();
  if (!user) return { rolled: 0, cancelled: 0, notified: 0 };

  const today = startOfUTCDay(now);
  const counts = { rolled: 0, cancelled: 0, notified: 0 };

  const pastDue = await Subscription.find({
    userId,
    status: 'active',
    nextRenewalDate: { $lt: today },
  }).sort({ nextRenewalDate: 1, _id: 1 });

  for (const subscription of pastDue) {
    if (subscription.autoRenew) {
      subscription.nextRenewalDate = rollRenewalDate(
        subscription.nextRenewalDate,
        subscription.billingCycle,
        today,
      );
      await subscription.save();
      counts.rolled += 1;
    } else {
      subscription.status = 'cancelled';
      await subscription.save();
      await notificationService.deleteForSubscription(userId, subscription._id);
      counts.cancelled += 1;
    }
  }

  const windowEnd = addDaysUTC(today, user.alertDays);
  const upcoming = await Subscription.find({
    userId,
    status: 'active',
    nextRenewalDate: { $gte: today, $lte: windowEnd },
  }).sort({ nextRenewalDate: 1, _id: 1 });

  for (const subscription of upcoming) {
    const daysUntil = diffInDaysUTC(subscription.nextRenewalDate, today);
    const message = buildRenewalMessage(subscription, daysUntil);

    try {
      await Notification.updateOne(
        {
          userId,
          subscriptionId: subscription._id,
          type: 'renewal',
          dueDate: subscription.nextRenewalDate,
        },
        {
          $set: { message },
          $setOnInsert: { readAt: null },
        },
        { upsert: true },
      );
      counts.notified += 1;
    } catch (error) {
      // A concurrent sweep inserted the same alert; the unique index keeps it single.
      if (!error || error.code !== 11000) throw error;
    }
  }

  return counts;
}

/** Sweeps every user that currently has at least one active subscription. */
async function sweepAll(now = new Date()) {
  const userIds = await Subscription.distinct('userId', { status: 'active' });
  const totals = { rolled: 0, cancelled: 0, notified: 0, users: 0 };

  for (const userId of userIds) {
    try {
      const counts = await sweepUser(userId, now);
      totals.rolled += counts.rolled;
      totals.cancelled += counts.cancelled;
      totals.notified += counts.notified;
      totals.users += 1;
    } catch (error) {
      console.error(`[duely] Renewal sweep failed for user ${userId}:`, error.message);
    }
  }

  return totals;
}

/**
 * Lazy per-user refresh used on reads and after mutations.
 * Non-forced callers run at most once per user per UTC day; forced callers always
 * run a fresh sweep after any in-flight sweep finishes (so post-mutation state is
 * included). Concurrent callers share the same promise.
 */
async function ensureFreshForUser(userId, { force = false, now = new Date() } = {}) {
  const key = `${userId}:${todayStringUTC(now)}`;

  if (throttle.size > THROTTLE_MAX_ENTRIES) throttle.clear();

  const existing = inFlight.get(key);
  if (existing) {
    if (!force) return existing;
    try {
      await existing;
    } catch {
      // A failed earlier sweep must not block a forced retry.
    }
  } else if (!force && throttle.has(key)) {
    return undefined;
  }

  if (force) {
    const concurrent = inFlight.get(key);
    if (concurrent) {
      try {
        await concurrent;
      } catch {
        // Run our own sweep below.
      }
    }
  }

  const sweepPromise = sweepUser(userId, now)
    .then((result) => {
      throttle.add(key);
      return result;
    })
    .finally(() => {
      if (inFlight.get(key) === sweepPromise) inFlight.delete(key);
    });

  inFlight.set(key, sweepPromise);
  return sweepPromise;
}

module.exports = {
  MAX_ROLL_ITERATIONS,
  rollRenewalDate,
  buildRenewalMessage,
  sweepUser,
  sweepAll,
  ensureFreshForUser,
};
