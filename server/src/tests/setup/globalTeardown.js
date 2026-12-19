const fs = require('fs');
const path = require('path');

module.exports = async function globalTeardown() {
  if (globalThis.__DUELY_MONGOD__) {
    await globalThis.__DUELY_MONGOD__.stop({ doCleanup: false, force: true });
  }
  const dbPath = globalThis.__DUELY_MONGOD_DBPATH__;
  const tmpRoot = path.resolve(__dirname, '../../../../.tmp');
  if (dbPath && dbPath.startsWith(tmpRoot)) {
    fs.rmSync(dbPath, { recursive: true, force: true });
  }
};
