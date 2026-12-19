export const FALLBACK_ERROR_MESSAGE = 'Something went wrong. Please try again.';

/**
 * Normalizes an Axios error (or any thrown value) into the API error contract:
 * { code, message, details }.
 */
export function getApiError(error) {
  const envelope = error && error.response && error.response.data && error.response.data.error;

  if (envelope && typeof envelope === 'object') {
    return {
      code: typeof envelope.code === 'string' && envelope.code ? envelope.code : 'UNKNOWN',
      message:
        typeof envelope.message === 'string' && envelope.message
          ? envelope.message
          : FALLBACK_ERROR_MESSAGE,
      details: Array.isArray(envelope.details) ? envelope.details : [],
    };
  }

  const status = error && error.response && error.response.status;
  return {
    code: status ? `HTTP_${status}` : 'NETWORK_ERROR',
    message: FALLBACK_ERROR_MESSAGE,
    details: [],
  };
}

/**
 * Maps API validation details ([{ field, message }]) to a
 * { [field]: message } object for inline form errors. First message wins.
 */
export function fieldErrors(details) {
  const map = {};
  if (!Array.isArray(details)) return map;
  for (const item of details) {
    if (!item || typeof item.field !== 'string' || typeof item.message !== 'string') continue;
    if (!Object.prototype.hasOwnProperty.call(map, item.field)) {
      Object.defineProperty(map, item.field, {
        value: item.message,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  }
  return map;
}
