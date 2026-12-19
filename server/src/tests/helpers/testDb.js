const mongoose = require('mongoose');
const { User, Subscription, Budget, Notification, MailConnection } = require('../../models');

const MODELS = [User, Subscription, Budget, Notification, MailConnection];

async function connectTestDb() {
  const base = process.env.MONGO_URL;
  if (!base) throw new Error('MONGO_URL is not set; is Jest globalSetup configured?');

  const dbName = `duely_test_${process.pid}_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  await mongoose.connect(base, { dbName });
  // Make sure unique indexes exist before tests rely on them.
  await Promise.all(MODELS.map((model) => model.init()));
}

async function clearTestDb() {
  await Promise.all(MODELS.map((model) => model.deleteMany({})));
}

async function disconnectTestDb() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

module.exports = { connectTestDb, clearTestDb, disconnectTestDb };
