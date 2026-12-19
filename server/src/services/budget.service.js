const AppError = require('../utils/AppError');
const Budget = require('../models/Budget');
const analyticsService = require('./analytics.service');
const { CATEGORIES } = require('../utils/constants');
const { classifyBudget } = require('../utils/money');
const { serializeBudget } = require('../utils/serialize');

const CATEGORY_ORDER = new Map(CATEGORIES.map((category, index) => [category, index]));

function spendMapFrom(rows) {
  return new Map(rows.map((row) => [row.category, row.monthlySpend]));
}

function buildView(budget, spendByCategory) {
  const spend = spendByCategory.get(budget.category) ?? 0;
  const { status, percentUsed } = classifyBudget(spend, budget.monthlyLimit);
  return serializeBudget({
    category: budget.category,
    monthlyLimit: budget.monthlyLimit,
    monthlySpend: spend,
    percentUsed,
    status,
  });
}

/** Budgets with live spend/status/computed percentage, ordered canonically. */
async function listWithStatus(userId) {
  const [budgets, categorySpend] = await Promise.all([
    Budget.find({ userId }).lean(),
    analyticsService.getCategorySpend(userId),
  ]);

  const spendByCategory = spendMapFrom(categorySpend);
  return budgets
    .slice()
    .sort((a, b) => (CATEGORY_ORDER.get(a.category) ?? 99) - (CATEGORY_ORDER.get(b.category) ?? 99))
    .map((budget) => buildView(budget, spendByCategory));
}

/** Creates or updates the single budget for a user/category pair. */
async function upsert(userId, category, monthlyLimit) {
  const update = { $set: { monthlyLimit } };
  const options = { new: true, runValidators: true, setDefaultsOnInsert: true, upsert: true };

  let budget;
  try {
    budget = await Budget.findOneAndUpdate({ userId, category }, update, options).lean();
  } catch (error) {
    // Two concurrent first-time upserts can race on the unique index; retry as an update.
    if (!error || error.code !== 11000) throw error;
    budget = await Budget.findOneAndUpdate(
      { userId, category },
      update,
      { new: true, runValidators: true },
    ).lean();
  }

  if (!budget) throw new AppError(404, 'NOT_FOUND', 'Budget not found');

  const categorySpend = await analyticsService.getCategorySpend(userId);
  return buildView(budget, spendMapFrom(categorySpend));
}

async function remove(userId, category) {
  const doc = await Budget.findOneAndDelete({ userId, category });
  if (!doc) throw new AppError(404, 'NOT_FOUND', 'Budget not found');
}

module.exports = { listWithStatus, upsert, remove };
