const env = require('../../config/env');
const { startRenewalJob } = require('../../jobs/renewal.job');

describe('renewal cron job wiring', () => {
  const originalEnabled = env.cronEnabled;
  const originalSchedule = env.cronSchedule;

  afterEach(() => {
    env.cronEnabled = originalEnabled;
    env.cronSchedule = originalSchedule;
  });

  it('does not schedule anything when CRON_ENABLED is false', () => {
    env.cronEnabled = false;
    expect(startRenewalJob()).toBeNull();
  });

  it('rejects an invalid CRON_SCHEDULE when enabled', () => {
    env.cronEnabled = true;
    env.cronSchedule = 'not a cron expression';
    expect(() => startRenewalJob()).toThrow('Invalid CRON_SCHEDULE');
  });

  it('schedules a UTC task when enabled with a valid expression and can be stopped', async () => {
    env.cronEnabled = true;
    env.cronSchedule = '0 0 1 1 *';

    const task = startRenewalJob();
    expect(task).not.toBeNull();
    expect(typeof task.stop).toBe('function');
    expect(task.timezone).toBe('UTC');
    expect(task.getNextRun()).toBeInstanceOf(Date);

    await task.stop();
    if (typeof task.destroy === 'function') await task.destroy();
  });
});
