const { z } = require('zod');
const { CATEGORIES, MAX_COST } = require('../utils/constants');

const categoryParamsSchema = z.strictObject({
  category: z.enum(CATEGORIES, {
    error: `Category must be one of: ${CATEGORIES.join(', ')}`,
  }),
});

const upsertBudgetSchema = z.strictObject({
  monthlyLimit: z
    .number({ error: 'Monthly limit must be a number' })
    .finite('Monthly limit must be a valid number')
    .gt(0, 'Monthly limit must be greater than 0')
    .max(MAX_COST, 'Monthly limit must be at most 1,000,000,000'),
});

module.exports = { categoryParamsSchema, upsertBudgetSchema };
