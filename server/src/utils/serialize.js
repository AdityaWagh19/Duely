const { formatDateOnly } = require('./dates');
const { round2, toMonthly } = require('./money');

function iso(value) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function serializeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    currency: user.currency,
    alertDays: user.alertDays,
    createdAt: iso(user.createdAt),
    updatedAt: iso(user.updatedAt),
  };
}

function serializeSubscription(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    vendor: doc.vendor ?? null,
    category: doc.category,
    cost: doc.cost,
    billingCycle: doc.billingCycle,
    monthlyCost: round2(toMonthly(doc.cost, doc.billingCycle)),
    nextRenewalDate: formatDateOnly(doc.nextRenewalDate),
    seats: doc.seats,
    status: doc.status,
    autoRenew: doc.autoRenew,
    owner: doc.owner ?? null,
    notes: doc.notes ?? null,
    createdAt: iso(doc.createdAt),
    updatedAt: iso(doc.updatedAt),
  };
}

function serializeNotification(doc) {
  return {
    id: String(doc._id),
    subscriptionId: String(doc.subscriptionId),
    type: doc.type,
    message: doc.message,
    dueDate: formatDateOnly(doc.dueDate),
    readAt: doc.readAt ? iso(doc.readAt) : null,
    createdAt: iso(doc.createdAt),
  };
}

function serializeBudget(budget) {
  return {
    category: budget.category,
    monthlyLimit: budget.monthlyLimit,
    monthlySpend: round2(budget.monthlySpend),
    percentUsed: round2(budget.percentUsed),
    status: budget.status,
  };
}

module.exports = {
  serializeUser,
  serializeSubscription,
  serializeNotification,
  serializeBudget,
};
