const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const MailConnection = require('../models/MailConnection');
const { encryptSecret, decryptSecret } = require('../utils/secretBox');
const providers = require('./mailProviders');
const { SERVICES } = require('./serviceCatalog');
const { discoverFromEmails } = require('./receipt.service');
const discoveryService = require('./discovery.service');

const STATE_PURPOSE = 'mailbox_oauth';

function encryptionSecret() {
  return process.env.TOKEN_ENCRYPTION_KEY || env.jwtSecret;
}

function assertProvider(provider) {
  const normalized = String(provider || '').toLowerCase();
  const driver = providers.PROVIDERS[normalized];
  if (!driver) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Mailbox provider must be gmail.');
  }
  return { id: normalized, driver };
}

function serializeStatus(id, driver, connection) {
  return {
    provider: id,
    label: driver.label,
    configured: providers.isConfigured(id),
    connected: Boolean(connection),
    email: connection?.email || null,
    lastSyncedAt: connection?.lastSyncedAt || null,
    needsReconnect: Boolean(connection?.needsReconnect),
  };
}

async function listStatus(userId) {
  const rows = await MailConnection.find({ userId }).lean();
  const byProvider = new Map(rows.map((row) => [row.provider, row]));
  const result = {};
  for (const [id, driver] of Object.entries(providers.PROVIDERS)) {
    result[id] = serializeStatus(id, driver, byProvider.get(id));
  }
  return result;
}

function connectUrl(userId, provider) {
  const { id, driver } = assertProvider(provider);
  if (!providers.isConfigured(id)) {
    throw new AppError(
      503,
      'MAILBOX_NOT_CONFIGURED',
      `${driver.label} connection is not configured on this server.`,
    );
  }
  const state = jwt.sign(
    { sub: String(userId), purpose: STATE_PURPOSE, provider: id },
    env.jwtSecret,
    { algorithm: 'HS256', expiresIn: '10m' },
  );
  const url = driver.authUrl({ config: providers.getProviderConfig(id), state });
  return { provider: id, url, state };
}

async function completeOAuth(provider, { code, state } = {}) {
  const { id, driver } = assertProvider(provider);
  if (!code) throw new AppError(400, 'VALIDATION_ERROR', 'Authorization code is missing.');

  let payload;
  try {
    payload = jwt.verify(String(state || ''), env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new AppError(400, 'VALIDATION_ERROR', 'This connection link is invalid or has expired.');
  }
  if (payload.purpose !== STATE_PURPOSE || payload.provider !== id || !payload.sub) {
    throw new AppError(400, 'VALIDATION_ERROR', 'This connection link is invalid or has expired.');
  }
  if (!providers.isConfigured(id)) {
    throw new AppError(
      503,
      'MAILBOX_NOT_CONFIGURED',
      `${driver.label} connection is not configured on this server.`,
    );
  }

  const config = providers.getProviderConfig(id);
  let tokens;
  let email;
  try {
    tokens = await driver.exchangeCode({ config, code });
    email = await driver.fetchEmail({ accessToken: tokens.accessToken });
  } catch (error) {
    if (error instanceof providers.ProviderAuthError) {
      throw new AppError(400, 'VALIDATION_ERROR', `${driver.label} authorization failed. Please try connecting again.`);
    }
    throw error;
  }
  if (!email) {
    throw new AppError(502, 'UPSTREAM_ERROR', `${driver.label} did not share an email address.`);
  }

  const encrypted = encryptSecret(tokens.refreshToken, encryptionSecret());
  await MailConnection.findOneAndUpdate(
    { userId: payload.sub, provider: id },
    {
      $set: {
        email,
        refreshToken: encrypted,
        scope: String(tokens.scope || '').slice(0, 500),
        needsReconnect: false,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return { provider: id, email };
}

async function markNeedsReconnect(connectionId) {
  await MailConnection.updateOne({ _id: connectionId }, { $set: { needsReconnect: true } });
}

async function scan(userId, provider, { serviceKey, now = new Date() } = {}) {
  const { id, driver } = assertProvider(provider);
  const connection = await MailConnection.findOne({ userId, provider: id }).select('+refreshToken');
  if (!connection) {
    throw new AppError(409, 'MAILBOX_NOT_CONNECTED', `Connect ${driver.label} first to scan your receipts.`);
  }
  if (!providers.isConfigured(id)) {
    throw new AppError(
      503,
      'MAILBOX_NOT_CONFIGURED',
      `${driver.label} connection is not configured on this server.`,
    );
  }

  let service = null;
  if (serviceKey) {
    service = SERVICES.find((item) => item.key === String(serviceKey));
    if (!service) throw new AppError(400, 'VALIDATION_ERROR', 'Unknown service for mailbox scan.');
  }

  const config = providers.getProviderConfig(id);
  let accessToken;
  let refreshToken;
  try {
    refreshToken = decryptSecret(connection.refreshToken, encryptionSecret());
  } catch {
    await markNeedsReconnect(connection._id);
    throw new AppError(409, 'MAILBOX_RECONNECT_REQUIRED', `${driver.label} access expired. Reconnect your account to scan again.`);
  }

  try {
    accessToken = await driver.refreshAccessToken({ config, refreshToken });
  } catch (error) {
    if (error instanceof providers.ProviderAuthError) {
      await markNeedsReconnect(connection._id);
      throw new AppError(409, 'MAILBOX_RECONNECT_REQUIRED', `${driver.label} access expired. Reconnect your account to scan again.`);
    }
    throw error;
  }

  let emails;
  try {
    emails = await driver.listEmails({
      accessToken,
      service,
      maxResults: service ? 12 : 25,
    });
  } catch (error) {
    if (error instanceof providers.ProviderAuthError) {
      await markNeedsReconnect(connection._id);
      throw new AppError(409, 'MAILBOX_RECONNECT_REQUIRED', `${driver.label} access expired. Reconnect your account to scan again.`);
    }
    throw error;
  }

  const extracted = discoverFromEmails(emails, { now, source: id });
  const candidates = await discoveryService.annotateDuplicates(userId, extracted);
  const lastSyncedAt = new Date();
  await MailConnection.updateOne(
    { _id: connection._id },
    { $set: { lastSyncedAt, needsReconnect: false } },
  );

  return {
    provider: id,
    scanned: emails.length,
    matched: candidates.length,
    candidates,
    lastSyncedAt,
  };
}

async function disconnect(userId, provider) {
  const { id, driver } = assertProvider(provider);
  const connection = await MailConnection.findOne({ userId, provider: id }).select('+refreshToken');
  if (connection) {
    try {
      const refreshToken = decryptSecret(connection.refreshToken, encryptionSecret());
      await driver.revoke({ refreshToken, config: providers.getProviderConfig(id) });
    } catch {
      // Best-effort revoke. Local deletion still proceeds.
    }
    await MailConnection.deleteOne({ _id: connection._id });
  }
  return { provider: id, disconnected: true };
}

module.exports = {
  listStatus,
  connectUrl,
  completeOAuth,
  scan,
  disconnect,
};
