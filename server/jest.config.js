/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src/tests'],
  testMatch: ['**/*.test.js'],
  globalSetup: '<rootDir>/src/tests/setup/globalSetup.js',
  globalTeardown: '<rootDir>/src/tests/setup/globalTeardown.js',
  setupFilesAfterEnv: ['<rootDir>/src/tests/setup/jest.setup.js'],
  collectCoverageFrom: [
    'src/services/**/*.js',
    'src/middleware/**/*.js',
    'src/utils/**/*.js',
    '!src/utils/constants.js',
  ],
  coverageReporters: ['text', 'lcov'],
  testTimeout: 30000,
  clearMocks: true,
};
