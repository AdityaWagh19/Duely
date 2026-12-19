const AppError = require('../utils/AppError');
const Subscription = require('../models/Subscription');
const notificationService = require('./notification.service');
const renewalService = require('./renewal.service');
const { parseDateOnly } = require('../utils/dates');
const { serializeSubscription } = require('../utils/serialize');

const SORT_MAP = Object.freeze({
  nextRenewalDate: { nextRenewalDate: 1, _id: 1 },
  '-nextRenewalDate': { nextRenewalDate: -1, _id: 1 },
  name: { name: 1, _id: 1 },
  '-name': { name: -1, _id: 1 },
  cost: { cost: 1, _id: 1 },
  '-cost': { cost: -1, _id: 1 },
  createdAt: { createdAt: 1, _id: 1 },
  '-createdAt': { createdAt: -1, _id: 1 },
});

const TEXT_FIELDS = new Set(['vendor', 'owner', 'notes']);
const UPDATE_FIELDS = [
  'name',
  'vendor',
  'category',
  'cost',
  'billingCycle',
  'nextRenewalDate',
  'seats',
  'status',
  'autoRenew',
  'owner',
  'notes',
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeOptionalText(value) {
  if (value === null) return null;
  if (value === undefined) return undefined;
  const trimmed = String(value).trim();
  return trimmed === '' ? null : trimmed;
}

function buildCreateDoc(userId, data) {
  return {
    userId,
    name: data.name,
    vendor: normalizeOptionalText(data.vendor) ?? null,
    category: data.category,
    cost: data.cost,
    billingCycle: data.billingCycle,
    nextRenewalDate: parseDateOnly(data.nextRenewalDate),
    seats: data.seats ?? 1,
    status: data.status ?? 'active',
    autoRenew: data.autoRenew ?? true,
    owner: normalizeOptionalText(data.owner) ?? null,
    notes: normalizeOptionalText(data.notes) ?? null,
  };
}

function buildUpdateDoc(data) {
  const update = {};
  for (const field of UPDATE_FIELDS) {
    if (data[field] === undefined) continue;
    if (field === 'nextRenewalDate') update[field] = parseDateOnly(data[field]);
    else if (TEXT_FIELDS.has(field)) update[field] = normalizeOptionalText(data[field]);
    else update[field] = data[field];
  }
  return update;
}

async function list(userId, { page, limit, q, category, status, sort }) {
  const filter = { userId };
  if (category) filter.category = category;
  if (status) filter.status = status;

  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: pattern }, { vendor: pattern }, { owner: pattern }];
  }

  const sortSpec = SORT_MAP[sort] || SORT_MAP.nextRenewalDate;
  const query = Subscription.find(filter).sort(sortSpec).skip((page - 1) * limit).limit(limit);
  if (sort === 'name' || sort === '-name') {
    query.collation({ locale: 'en', strength: 2 });
  }

  const [docs, total] = await Promise.all([query.exec(), Subscription.countDocuments(filter)]);

  return {
    items: docs.map(serializeSubscription),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

async function getById(userId, id) {
  const doc = await Subscription.findOne({ _id: id, userId });
  if (!doc) throw new AppError(404, 'NOT_FOUND', 'Subscription not found');
  return serializeSubscription(doc);
}

async function create(userId, data) {
  const created = await Subscription.create(buildCreateDoc(userId, data));
  await renewalService.ensureFreshForUser(userId, { force: true });
  const doc = await Subscription.findById(created._id);
  return serializeSubscription(doc || created);
}

async function update(userId, id, data) {
  const changes = buildUpdateDoc(data);
  const doc = await Subscription.findOneAndUpdate(
    { _id: id, userId },
    { $set: changes },
    { new: true, runValidators: true },
  );
  if (!doc) throw new AppError(404, 'NOT_FOUND', 'Subscription not found');

  // Regenerate alerts from the updated values (name, dates, status).
  await notificationService.deleteForSubscription(userId, doc._id);
  await renewalService.ensureFreshForUser(userId, { force: true });
  const refreshed = await Subscription.findById(doc._id);
  return serializeSubscription(refreshed || doc);
}

async function remove(userId, id) {
  const doc = await Subscription.findOneAndDelete({ _id: id, userId });
  if (!doc) throw new AppError(404, 'NOT_FOUND', 'Subscription not found');
  await notificationService.deleteForSubscription(userId, doc._id);
}

module.exports = { list, getById, create, update, remove, buildCreateDoc, buildUpdateDoc, escapeRegex };
