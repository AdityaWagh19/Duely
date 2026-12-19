const env = require('./config/env');
const { connectDb, disconnectDb } = require('./config/db');
const { startRenewalJob } = require('./jobs/renewal.job');
const app = require('./app');

async function start() {
  env.validate();
  await connectDb(env.mongodbUri);
  const renewalTask = startRenewalJob();

  const server = app.listen(env.port, () => {
    console.log(`[duely] API listening on http://localhost:${env.port}/api/v1`);
  });
  if (renewalTask) {
    console.log(`[duely] Renewal cron scheduled (UTC): ${env.cronSchedule}`);
  }

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[duely] ${signal} received, shutting down...`);
    if (renewalTask) renewalTask.stop();
    server.close(async () => {
      try {
        await disconnectDb();
        process.exit(0);
      } catch (error) {
        console.error('[duely] Error during shutdown:', error);
        process.exit(1);
      }
    });
    // Do not hang forever on open keep-alive connections.
    setTimeout(() => process.exit(1), 10000).unref();
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((error) => {
  console.error('[duely] Failed to start server:', error.message);
  process.exit(1);
});
