const { z } = require('zod');
const { emptyToUndefinedPreprocess } = require('./common');

const upcomingQuerySchema = z.strictObject({
  days: emptyToUndefinedPreprocess(
    z.coerce
      .number({ error: 'Days must be a number' })
      .int('Days must be a whole number')
      .min(1, 'Days must be at least 1')
      .max(90, 'Days must be at most 90')
      .default(30),
  ),
});

module.exports = { upcomingQuerySchema };
