const { z } = require('zod');
const {
  objectIdString,
  dateOnlyString,
  optionalText,
  emptyToUndefinedPreprocess,
} = require('./common');
const { CATEGORIES, BILLING_CYCLES, SUBSCRIPTION_STATUSES, MAX_COST } = require('../utils/constants');

const CATEGORY_MESSAGE = `Category must be one of: ${CATEGORIES.join(', ')}`;
const CYCLE_MESSAGE = `Billing cycle must be one of: ${BILLING_CYCLES.join(', ')}`;
const STATUS_MESSAGE = `Status must be one of: ${SUBSCRIPTION_STATUSES.join(', ')}`;

const SORT_VALUES = [
  'nextRenewalDate',
  '-nextRenewalDate',
  'name',
  '-name',
  'cost',
  '-cost',
  'createdAt',
  '-createdAt',
];

const nameSchema = z
  .string({ error: 'Name is required' })
  .trim()
  .min(1, 'Name is required')
  .max(80, 'Name must be at most 80 characters');

const categorySchema = z.enum(CATEGORIES, { error: CATEGORY_MESSAGE });
const billingCycleSchema = z.enum(BILLING_CYCLES, { error: CYCLE_MESSAGE });
const statusSchema = z.enum(SUBSCRIPTION_STATUSES, { error: STATUS_MESSAGE });

const costSchema = z
  .number({ error: 'Cost must be a number' })
  .finite('Cost must be a valid number')
  .min(0, 'Cost must be greater than or equal to 0')
  .max(MAX_COST, 'Cost must be at most 1,000,000,000');

const seatsSchema = z
  .number({ error: 'Seats must be a number' })
  .int('Seats must be a whole number')
  .min(1, 'Seats must be at least 1')
  .max(10000, 'Seats must be at most 10,000');

const autoRenewSchema = z.boolean({ error: 'Auto-renew must be true or false' });

const createSubscriptionSchema = z.strictObject({
  name: nameSchema,
  vendor: optionalText(80, 'Vendor'),
  category: categorySchema,
  cost: costSchema,
  billingCycle: billingCycleSchema,
  nextRenewalDate: dateOnlyString,
  seats: seatsSchema.optional(),
  status: statusSchema.optional(),
  autoRenew: autoRenewSchema.optional(),
  owner: optionalText(80, 'Owner'),
  notes: optionalText(500, 'Notes'),
});

const updateSubscriptionSchema = z
  .strictObject({
    name: nameSchema.optional(),
    vendor: optionalText(80, 'Vendor'),
    category: categorySchema.optional(),
    cost: costSchema.optional(),
    billingCycle: billingCycleSchema.optional(),
    nextRenewalDate: dateOnlyString.optional(),
    seats: seatsSchema.optional(),
    status: statusSchema.optional(),
    autoRenew: autoRenewSchema.optional(),
    owner: optionalText(80, 'Owner'),
    notes: optionalText(500, 'Notes'),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

const listQuerySchema = z.strictObject({
  page: emptyToUndefinedPreprocess(
    z.coerce
      .number({ error: 'Page must be a number' })
      .int('Page must be a whole number')
      .min(1, 'Page must be at least 1')
      .max(100000, 'Page is too large')
      .default(1),
  ),
  limit: emptyToUndefinedPreprocess(
    z.coerce
      .number({ error: 'Limit must be a number' })
      .int('Limit must be a whole number')
      .min(1, 'Limit must be at least 1')
      .max(100, 'Limit must be at most 100')
      .default(10),
  ),
  q: emptyToUndefinedPreprocess(
    z
      .string({ error: 'Search query must be text' })
      .trim()
      .max(80, 'Search query must be at most 80 characters')
      .optional(),
  ),
  category: emptyToUndefinedPreprocess(categorySchema.optional()),
  status: emptyToUndefinedPreprocess(statusSchema.optional()),
  sort: emptyToUndefinedPreprocess(
    z
      .enum(SORT_VALUES, {
        error: `Sort must be one of: ${SORT_VALUES.join(', ')}`,
      })
      .default('nextRenewalDate'),
  ),
});

const idParamsSchema = z.strictObject({ id: objectIdString });

module.exports = {
  SORT_VALUES,
  createSubscriptionSchema,
  updateSubscriptionSchema,
  listQuerySchema,
  idParamsSchema,
};
