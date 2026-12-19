const mongoose = require('mongoose');

/**
 * Connects to MongoDB once per process.
 *
 * The connection promise is cached on globalThis so warm serverless invocations
 * (Vercel) reuse the existing connection instead of opening a new one per request.
 */
async function connectDb(uri) {
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  if (!globalThis.__duelyDbPromise) {
    if (!uri) throw new Error('connectDb requires a MongoDB connection string');
    globalThis.__duelyDbPromise = mongoose
      .connect(uri, { serverSelectionTimeoutMS: 10000 })
      .then(() => mongoose.connection)
      .catch((error) => {
        globalThis.__duelyDbPromise = null;
        throw error;
      });
  }

  return globalThis.__duelyDbPromise;
}

async function disconnectDb() {
  globalThis.__duelyDbPromise = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

mongoose.connection.on('disconnected', () => {
  globalThis.__duelyDbPromise = null;
});

module.exports = { connectDb, disconnectDb };
