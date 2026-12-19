const { z } = require('zod');
const { parseDateOnly } = require('../utils/dates');

const OBJECT_ID_RE = /^[a-fA-F0-9]{24}$/;
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

const objectIdString = z.string({ error: 'Invalid id' }).regex(OBJECT_ID_RE, 'Invalid id');
const idParamsSchema = z.strictObject({ id: objectIdString });

const dateOnlyString = z
  .string({ error: 'Date must be in YYYY-MM-DD format' })
  .trim()
  .regex(DATE_ONLY_RE, 'Date must be in YYYY-MM-DD format')
  .refine((value) => parseDateOnly(value) !== null, 'Invalid calendar date');

/** Email input: trimmed, lowercased and validated. */
const emailSchema = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .max(254, 'Email must be at most 254 characters')
  .pipe(z.email('Please enter a valid email address'));

/**
 * Optional free-text field: trimmed, length-limited, accepts null.
 * An empty string is accepted here and normalized to null by services.
 * When the key is omitted from the input object, it stays omitted in the output.
 */
function optionalText(max, label = 'Value') {
  return z
    .union([z.string().trim().max(max, `${label} must be at most ${max} characters`), z.null()])
    .optional();
}

/** Query-string helper: treats an empty string as "not provided". */
function emptyToUndefined(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string' && value.trim() === '') return undefined;
  return value;
}

const emptyToUndefinedPreprocess = (schema) => z.preprocess(emptyToUndefined, schema);

module.exports = {
  objectIdString,
  idParamsSchema,
  dateOnlyString,
  emailSchema,
  optionalText,
  emptyToUndefined,
  emptyToUndefinedPreprocess,
};
