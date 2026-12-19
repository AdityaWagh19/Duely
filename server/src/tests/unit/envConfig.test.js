const ORIGINAL_ENV = { ...process.env };

function loadEnv(overrides) {
  jest.resetModules();
  process.env = {
    ...ORIGINAL_ENV,
    NODE_ENV: 'production',
    PORT: '5000',
    MONGODB_URI: 'mongodb://127.0.0.1:27017/duely-test',
    JWT_SECRET: 'a-strong-test-jwt-secret-value',
    CLIENT_ORIGIN: 'https://app.example.com',
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
    GOOGLE_REDIRECT_URI: '',
    TOKEN_ENCRYPTION_KEY: '',
    ...overrides,
  };
  return require('../../config/env');
}

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  jest.resetModules();
});

describe('environment validation for Gmail OAuth', () => {
  test('rejects partial Gmail credentials', () => {
    const env = loadEnv({
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: '',
      GOOGLE_REDIRECT_URI: '',
    });
    expect(() => env.validate()).toThrow(/GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI/);
  });

  test('rejects an invalid redirect URI when Gmail is configured', () => {
    const env = loadEnv({
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: 'client-secret',
      GOOGLE_REDIRECT_URI: 'not-a-url',
      TOKEN_ENCRYPTION_KEY: 'a-dedicated-encryption-key',
    });
    expect(() => env.validate()).toThrow(/GOOGLE_REDIRECT_URI must be a valid URL/);
  });

  test('requires TOKEN_ENCRYPTION_KEY when Gmail is enabled in production', () => {
    const env = loadEnv({
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: 'client-secret',
      GOOGLE_REDIRECT_URI: 'https://app.example.com/api/v1/connections/gmail/callback',
    });
    expect(() => env.validate()).toThrow(/TOKEN_ENCRYPTION_KEY is required/);
  });

  test('accepts a complete production Gmail configuration with a strong encryption key', () => {
    const env = loadEnv({
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: 'client-secret',
      GOOGLE_REDIRECT_URI: 'https://app.example.com/api/v1/connections/gmail/callback',
      TOKEN_ENCRYPTION_KEY: 'a-dedicated-encryption-key',
    });
    expect(() => env.validate()).not.toThrow();
  });
});
