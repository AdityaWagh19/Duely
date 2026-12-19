const AppError = require('../utils/AppError');

class ProviderAuthError extends Error {
  constructor(message, oauthError) {
    super(message);
    this.name = 'ProviderAuthError';
    this.oauthError = oauthError || null;
  }
}

async function readJson(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

async function requestJson(label, url, options = {}) {
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new AppError(502, 'UPSTREAM_ERROR', `${label} could not be reached. Try again in a moment.`);
  }
  const body = await readJson(response);
  if (!response.ok) {
    if (response.status === 400 || response.status === 401) {
      if (body.error === 'invalid_grant' || body.error === 'invalid_token' || response.status === 401) {
        throw new ProviderAuthError(`${label} authorization expired`, body.error);
      }
    }
    if (response.status === 403) {
      throw new ProviderAuthError(`${label} denied access`, body.error);
    }
    if (response.status === 429) {
      throw new AppError(429, 'RATE_LIMITED', `${label} is rate limiting requests. Try again shortly.`);
    }
    throw new AppError(502, 'UPSTREAM_ERROR', `${label} returned an unexpected response. Try again.`);
  }
  return body;
}

async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(items[index], index);
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function extractEmailAddress(value) {
  const text = String(value || '');
  const bracket = /<([^>]+)>/.exec(text);
  if (bracket) return bracket[1].trim().toLowerCase();
  const bare = /\b([\w.+-]+@[\w.-]+\.[a-z]{2,})\b/i.exec(text);
  return bare ? bare[1].toLowerCase() : '';
}

function decodeBase64Url(data) {
  if (!data) return '';
  try {
    return Buffer.from(String(data), 'base64url').toString('utf8');
  } catch {
    return '';
  }
}

function collectGmailParts(payload, found = { text: '', html: '' }) {
  if (!payload) return found;
  const mimeType = payload.mimeType || '';
  const data = payload.body?.data;
  if (data && !payload.filename) {
    if (mimeType === 'text/plain' && !found.text) found.text = decodeBase64Url(data);
    if (mimeType === 'text/html' && !found.html) found.html = decodeBase64Url(data);
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) collectGmailParts(part, found);
  }
  return found;
}

/** Converts a Gmail API message resource into the shared email shape. */
function parseGmailMessage(message) {
  const headers = {};
  for (const header of message.payload?.headers || []) {
    const name = String(header.name || '').toLowerCase();
    if (name && headers[name] === undefined) headers[name] = header.value || '';
  }
  const from = headers.from || '';
  const parts = collectGmailParts(message.payload);
  const internal = Number(message.internalDate);
  const date =
    headers.date && !Number.isNaN(Date.parse(headers.date))
      ? new Date(headers.date)
      : Number.isFinite(internal) && internal > 0
        ? new Date(internal)
        : null;
  return {
    from,
    fromEmail: extractEmailAddress(from),
    subject: headers.subject || '',
    text: parts.text || (parts.html ? '' : message.snippet || ''),
    html: parts.text ? '' : parts.html || '',
    date,
  };
}

const GMAIL_GENERIC_QUERY =
  '(subject:(receipt OR invoice OR renewal OR subscription OR billing OR "payment confirmation") OR from:(receipts OR billing OR invoices OR notifications)) newer_than:18m';

function buildGmailQuery(service) {
  if (!service) return GMAIL_GENERIC_QUERY;
  const parts = [];
  if (service.domains && service.domains.length > 0) {
    parts.push(`from:(${service.domains.join(' OR ')})`);
  }
  const aliases = service.aliases.slice(0, 5).map((alias) => `"${alias.replace(/"/g, '')}"`);
  if (aliases.length > 0) parts.push(`subject:(${aliases.join(' OR ')})`);
  return `(${parts.join(' OR ')}) newer_than:18m`;
}

const gmail = {
  id: 'gmail',
  label: 'Gmail',
  authUrl({ config, state }) {
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: 'openid email https://www.googleapis.com/auth/gmail.readonly',
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  },
  async exchangeCode({ config, code }) {
    const body = await requestJson('Gmail', 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
      }),
    });
    if (!body.refresh_token) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Google did not return a refresh token. Remove Duely from your Google account permissions and connect again.',
      );
    }
    return {
      accessToken: body.access_token,
      refreshToken: body.refresh_token,
      scope: body.scope || '',
    };
  },
  async refreshAccessToken({ config, refreshToken }) {
    const body = await requestJson('Gmail', 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: config.clientId,
        client_secret: config.clientSecret,
      }),
    });
    if (!body.access_token) throw new AppError(502, 'UPSTREAM_ERROR', 'Gmail did not return an access token.');
    return body.access_token;
  },
  async fetchEmail({ accessToken }) {
    const body = await requestJson('Gmail', 'https://gmail.googleapis.com/gmail/v1/users/me/profile', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return String(body.emailAddress || '').toLowerCase();
  },
  async listEmails({ accessToken, service, maxResults = 25 }) {
    const query = buildGmailQuery(service);
    const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}&q=${encodeURIComponent(query)}`;
    const list = await requestJson('Gmail', listUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const messages = Array.isArray(list.messages) ? list.messages : [];
    const details = await mapLimit(messages, 5, async (item) => {
      const url = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?format=full`;
      const message = await requestJson('Gmail', url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      return parseGmailMessage(message);
    });
    return details.filter((email) => email.subject || email.text || email.html);
  },
  async revoke({ refreshToken }) {
    try {
      await fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: refreshToken }),
      });
    } catch {
      // Best-effort revoke; the local connection is removed regardless.
    }
  },
};

const PROVIDERS = { gmail };

function getProviderConfig(provider) {
  if (provider === 'gmail') {
    return {
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
      redirectUri: process.env.GOOGLE_REDIRECT_URI || '',
    };
  }
  return null;
}

function isConfigured(provider) {
  const config = getProviderConfig(provider);
  if (!config) return false;
  return Boolean(config.clientId && config.clientSecret && config.redirectUri);
}

module.exports = {
  PROVIDERS,
  ProviderAuthError,
  getProviderConfig,
  isConfigured,
  parseGmailMessage,
  buildGmailQuery,
};
