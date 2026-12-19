// Runs in each test worker after the test framework is installed.
// MONGO_URL and NODE_ENV are provided by globalSetup.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
