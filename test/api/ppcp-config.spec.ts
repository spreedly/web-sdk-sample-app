import { expect, test } from '@playwright/test';
import { generateKeyPairSync } from 'crypto';
import type express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

// GET /api/v1/ppcp/config on the real app, run in-process with SPREEDLY_URL pointed at core-test.
// The web PPCP page sends the buyer to {spreedlyUrl}/transaction/{token}/redirect after a popup
// approval, so spreedlyUrl must be the Core the backend creates transactions on. Test-only
// secrets and synthetic ids: nothing here needs .env or reaches Spreedly or PayPal. The app reads
// its config when first required, so the env is set first (as in security.spec.ts), and the app's
// modules are dropped from the require cache before and after so another spec loads its own.

const CORE_TEST = 'https://core-test.spreedly.com';

const dropAppModules = () => {
  const sep = require('path').sep;
  for (const key of Object.keys(require.cache)) {
    if (key.includes(`${sep}src${sep}`)) delete require.cache[key];
  }
};

const listen = (app: express.Express) =>
  new Promise<Server>(resolve => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });

test.describe.configure({ mode: 'serial', retries: 0 });

let appServer: Server;
let appURL: string;
const savedEnv: Record<string, string | undefined> = {};

const setEnv = (values: Record<string, string | undefined>) => {
  for (const [key, value] of Object.entries(values)) {
    if (!(key in savedEnv)) savedEnv[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
};

test.beforeAll(async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  // Empty strings, not deletes, for vars that .env may hold: dotenv doesn't overwrite a set var.
  setEnv({
    PUBLIC_APP_ORIGIN: 'https://checkout.example.test',
    FRONTEND_ORIGINS: '',
    CORS_ALLOWED_ORIGINS: '',
    // With a path and trailing slash: the route must still answer with the bare origin.
    SPREEDLY_URL: `${CORE_TEST}/`,
    SDK_BASE_URL: '',
    DYNO: undefined,
    EDGE_GUARD_DISABLED: 'true',
    FASTLY_SHARED_SECRET: '',
    FASTLY_SECRET_HEADER: '',
    HEROKU_APP_HOST: '',
    BASIC_AUTH_USER: '',
    BASIC_AUTH_PASSWORD: '',
    VISITOR_SESSION_SECRET: 'visitor-session-test-secret-'.padEnd(48, 'x'),
    PRIVATE_KEY_NEW: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    CERTIFICATE_TOKEN_NEW: 'testcertificatetoken',
    SPREEDLY_ENVIRONMENT_KEY_NEW: 'testenvironmentkey',
    SPREEDLY_ACCESS_SECRET_NEW: 'testaccesssecret',
    SPREEDLY_GATEWAY_TOKEN_NEW: 'testgateway',
    PAYPAL_PPCP_CLIENT_ID_NEW: 'synthetic-paypal-client-id',
  });

  dropAppModules();
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { default: config } = require('../../src/config') as typeof import('../../src/config');
  if (config.spreedlyUrl !== `${CORE_TEST}/`) {
    throw new Error('The app was loaded with other settings; refusing to run against it');
  }
  const { default: app } = require('../../src/app') as typeof import('../../src/app');
  /* eslint-enable @typescript-eslint/no-require-imports */
  appServer = await listen(app);
  appURL = `http://127.0.0.1:${(appServer.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  if (appServer) await new Promise(resolve => appServer.close(resolve));
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  dropAppModules();
});

test('GET /ppcp/config returns the origin of the Spreedly Core the backend uses', async ({
  request,
}) => {
  const response = await request.get(`${appURL}/api/v1/ppcp/config`);
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({
    clientId: 'synthetic-paypal-client-id',
    environmentKey: 'testenvironmentkey',
    spreedlyUrl: CORE_TEST,
  });
});
