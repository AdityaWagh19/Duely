const { z } = require('zod');
const { emailSchema } = require('./common');
const { CURRENCIES } = require('../utils/constants');

const nameSchema = z
  .string({ error: 'Name is required' })
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(60, 'Name must be at most 60 characters');

const registerSchema = z.strictObject({
  name: nameSchema,
  email: emailSchema,
  password: z
    .string({ error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters'),
});

const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required'),
});

const updateProfileSchema = z
  .strictObject({
    name: nameSchema.optional(),
    currency: z
      .enum(CURRENCIES, { error: `Currency must be one of: ${CURRENCIES.join(', ')}` })
      .optional(),
    alertDays: z
      .number({ error: 'Alert window must be a number' })
      .int('Alert window must be a whole number')
      .min(1, 'Alert window must be at least 1 day')
      .max(60, 'Alert window must be at most 60 days')
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

module.exports = { registerSchema, loginSchema, updateProfileSchema };
