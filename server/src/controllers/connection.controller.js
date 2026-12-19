const asyncHandler = require('../utils/asyncHandler');
const env = require('../config/env');
const mailboxService = require('../services/mailbox.service');
const providers = require('../services/mailProviders');
const { SERVICES } = require('../services/serviceCatalog');

function clientRedirectBase() {
  const origin = (env.clientOrigins[0] || 'http://localhost:5173').replace(/\/+$/, '');
  return `${origin}/connections`;
}

const status = asyncHandler(async (req, res) => {
  const providers = await mailboxService.listStatus(req.user._id);
  res.status(200).json({ success: true, data: { providers } });
});

const catalog = asyncHandler(async (req, res) => {
  const items = SERVICES.map((service) => ({
    key: service.key,
    name: service.name,
    vendor: service.vendor,
    category: service.category,
  }));
  res.status(200).json({ success: true, data: items });
});

const connect = asyncHandler(async (req, res) => {
  const result = mailboxService.connectUrl(req.user._id, req.params.provider);
  res.status(200).json({ success: true, data: result });
});

const callback = asyncHandler(async (req, res) => {
  const provider = String(req.params.provider || '').toLowerCase();
  if (!providers.PROVIDERS[provider]) {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route not found' },
    });
    return;
  }
  const base = clientRedirectBase();
  const params = new URLSearchParams({ tab: 'connect', mailbox: provider });

  if (req.query.error) {
    params.set('status', 'error');
    params.set('reason', req.query.error === 'access_denied' ? 'denied' : 'failed');
    res.redirect(302, `${base}?${params.toString()}`);
    return;
  }

  try {
    await mailboxService.completeOAuth(provider, {
      code: typeof req.query.code === 'string' ? req.query.code : '',
      state: typeof req.query.state === 'string' ? req.query.state : '',
    });
    params.set('status', 'connected');
    res.redirect(302, `${base}?${params.toString()}`);
  } catch {
    params.set('status', 'error');
    params.set('reason', 'failed');
    res.redirect(302, `${base}?${params.toString()}`);
  }
});

const scan = asyncHandler(async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  let serviceKey;
  if (body.serviceKey !== undefined && body.serviceKey !== null && body.serviceKey !== '') {
    if (typeof body.serviceKey !== 'string' || body.serviceKey.length > 60) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'serviceKey must be a short text value.' },
      });
      return;
    }
    serviceKey = body.serviceKey;
  }
  const result = await mailboxService.scan(req.user._id, req.params.provider, { serviceKey });
  res.status(200).json({ success: true, data: result });
});

const disconnect = asyncHandler(async (req, res) => {
  const result = await mailboxService.disconnect(req.user._id, req.params.provider);
  res.status(200).json({ success: true, data: result });
});

module.exports = { status, catalog, connect, callback, scan, disconnect };
