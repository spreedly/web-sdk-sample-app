require('dotenv').config();

const resolveHttpCredentials = () => {
  const username = process.env.E2E_BASIC_AUTH_USER;
  const password = process.env.E2E_BASIC_AUTH_PASSWORD;
  if (!username && !password) return undefined;
  if (!username || !password || !process.env.PUBLIC_APP_ORIGIN) {
    throw new Error(
      'E2E_BASIC_AUTH_USER, E2E_BASIC_AUTH_PASSWORD and PUBLIC_APP_ORIGIN must be set together'
    );
  }
  return { username, password, origin: new URL(process.env.PUBLIC_APP_ORIGIN).origin };
};
const httpCredentials = resolveHttpCredentials();

// The deployed app gives callers with this cookie their own, higher rate limits.
const resolveStorageState = () => {
  const token = process.env.E2E_RATE_LIMIT_TOKEN;
  if (!token) return undefined;
  if (!process.env.PUBLIC_APP_ORIGIN) {
    throw new Error('E2E_RATE_LIMIT_TOKEN needs PUBLIC_APP_ORIGIN');
  }
  const url = new URL(process.env.PUBLIC_APP_ORIGIN);
  return {
    cookies: [
      {
        name: 'e2e_rate_limit',
        value: token,
        domain: url.hostname,
        path: '/',
        expires: -1,
        httpOnly: true,
        secure: url.protocol === 'https:',
        sameSite: 'Lax',
      },
    ],
    origins: [],
  };
};

// This is a sample config for what users might be running locally
const config = {
  testDir: './test',
  testMatch: '**/*.spec.ts',
  retries: 1, // retry once on failure (2 total attempts)
  use: {
    baseURL: process.env.PUBLIC_APP_ORIGIN,
    httpCredentials,
    storageState: resolveStorageState(),
    trace: process.env.E2E_RATE_LIMIT_TOKEN ? 'off' : 'on-first-retry',
  },

  timeout: 90 * 1000,
  expect: {
    timeout: 5000,
  },
  workers: 2, // more workers send enough tokenizations at once for Spreedly to return 429
  reporter: [
    ['line'],
    ['junit', { outputFile: 'playwright-report/junit.xml' }],
  ],
  projects: [
    {
      name: 'Checkout Web SDK',
      use: {
        browserName: 'chromium',
        channel: 'chrome',
      },
    },
  ],
};

module.exports = config;
