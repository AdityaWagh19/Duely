import { describe, expect, it } from 'vitest';
import { FALLBACK_ERROR_MESSAGE, fieldErrors, getApiError } from '../utils/errors';

describe('getApiError', () => {
  it('extracts the API error envelope', () => {
    const error = {
      response: {
        status: 400,
        data: {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid input',
            details: [{ field: 'email', message: 'Enter a valid email address' }],
          },
        },
      },
    };
    expect(getApiError(error)).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Invalid input',
      details: [{ field: 'email', message: 'Enter a valid email address' }],
    });
  });

  it('fills defaults when envelope fields are missing or malformed', () => {
    expect(getApiError({ response: { status: 401, data: { error: {} } } })).toEqual({
      code: 'UNKNOWN',
      message: FALLBACK_ERROR_MESSAGE,
      details: [],
    });
    expect(
      getApiError({ response: { status: 500, data: { error: { code: 'X', details: 'nope' } } } }),
    ).toEqual({ code: 'X', message: FALLBACK_ERROR_MESSAGE, details: [] });
  });

  it('falls back for responses without an error envelope', () => {
    expect(getApiError({ response: { status: 500, data: 'oops' } })).toEqual({
      code: 'HTTP_500',
      message: FALLBACK_ERROR_MESSAGE,
      details: [],
    });
    expect(getApiError({ response: { status: 429, data: {} } })).toEqual({
      code: 'HTTP_429',
      message: FALLBACK_ERROR_MESSAGE,
      details: [],
    });
  });

  it('falls back for network or unknown errors', () => {
    expect(getApiError(new Error('Network Error'))).toEqual({
      code: 'NETWORK_ERROR',
      message: FALLBACK_ERROR_MESSAGE,
      details: [],
    });
    expect(getApiError(null)).toEqual({
      code: 'NETWORK_ERROR',
      message: FALLBACK_ERROR_MESSAGE,
      details: [],
    });
  });
});

describe('fieldErrors', () => {
  it('maps details to an object keyed by field, keeping the first message', () => {
    const result = fieldErrors([
      { field: 'email', message: 'Enter a valid email address' },
      { field: 'email', message: 'Duplicate message' },
      { field: 'password', message: 'Password is required' },
    ]);
    expect(result).toEqual({
      email: 'Enter a valid email address',
      password: 'Password is required',
    });
  });

  it('ignores malformed details and non-array input', () => {
    expect(fieldErrors(null)).toEqual({});
    expect(fieldErrors(undefined)).toEqual({});
    expect(fieldErrors('nope')).toEqual({});
    expect(
      fieldErrors([null, { field: 'name' }, { message: 'No field' }, { field: 'cost', message: 'Too high' }]),
    ).toEqual({ cost: 'Too high' });
  });

  it('supports a field named "constructor" without prototype pollution surprises', () => {
    const result = fieldErrors([{ field: 'constructor', message: 'Nope' }]);
    expect(Object.prototype.hasOwnProperty.call(result, 'constructor')).toBe(true);
    expect(result.constructor).toBe('Nope');
  });
});
