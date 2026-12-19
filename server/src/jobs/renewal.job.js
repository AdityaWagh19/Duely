const cron = require('node-cron');
const env = require('../config/env');
const renewalService = require('../services/renewal.service');

/**
 * Starts the in-process daily renewal sweep when CRON_ENABLED=true.
 * Long-running hosts only; serverless deployments run with CRON_ENABLED=false
 * and rely on lazy per-user refresh plus the optional protected cron endpoint.
 * Returns the scheduled task, or null when disabled.
 */
function startRenewalJob() {
  if (!env.cronEnabled) return null;

  if (!cron.validate(env.cronSchedule)) {
    throw new Error(`Invalid CRON_SCHEDULE: "${env.cronSchedule}"`);
  }

  return cron.schedule(
    env.cronSchedule,
    async () => {
      try {
        const result = await renewalService.sweepAll();
        console.log(
          `[duely] Renewal sweep complete: users=${result.users} rolled=${result.rolled} cancelled=${result.cancelled} notified=${result.notified}`,
        );
      } catch (error) {
        console.error('[duely] Renewal sweep failed:', error.message);
      }
    },
    { timezone: 'UTC' },
  );
}

module.exports = { startRenewalJob };
