const fs = require('fs');
const path = require('path');
const { MongoMemoryServer } = require('mongodb-memory-server');

/**
 * Starts one in-memory MongoDB for the whole Jest run.
 *
 * The data directory lives in `<repo>/.tmp` because WiredTiger requires
 * ~500 MB free on its data volume and the system temp drive may be low on space.
 * The WiredTiger cache is capped so tests also run on low-memory machines.
 */
module.exports = async function globalSetup() {
  const tmpRoot = path.resolve(__dirname, '../../../../.tmp');
  fs.mkdirSync(tmpRoot, { recursive: true });

  // Remove stale data directories left behind by an interrupted previous run.
  for (const entry of fs.readdirSync(tmpRoot, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name.startsWith('mongo-memory-')) {
      try {
        fs.rmSync(path.join(tmpRoot, entry.name), { recursive: true, force: true });
      } catch {
        // Best-effort cleanup; a new unique directory is used below anyway.
      }
    }
  }

  const dbPath = path.join(tmpRoot, `mongo-memory-${process.pid}-${Date.now()}`);
  fs.mkdirSync(dbPath, { recursive: true });

  const instance = await MongoMemoryServer.create({
    instance: {
      dbPath,
      args: ['--wiredTigerCacheSizeGB', '0.25'],
    },
  });
  process.env.MONGO_URL = instance.getUri().replace(/\/$/, '');
  process.env.NODE_ENV = 'test';
  globalThis.__DUELY_MONGOD__ = instance;
  globalThis.__DUELY_MONGOD_DBPATH__ = dbPath;
};
