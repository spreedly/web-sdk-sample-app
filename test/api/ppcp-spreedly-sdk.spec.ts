import { APIRequestContext, expect, test } from '@playwright/test';
import { generateKeyPairSync } from 'crypto';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

// PPCP through Spreedly for the native PayPal mobile SDKs (HC-2157): /api/v1/ppcp/spreedly/* on the
// real app, run in-process against a fake Spreedly Core. Test-only secrets and synthetic tokens,
// ids and URLs, so nothing here needs .env or reaches Spreedly or PayPal. The app reads its config
// when first required, so the env is set first (as in security.spec.ts), and the app's modules are
// dropped from the require cache before and after so another spec in this worker loads its own.

const APP_ORIGIN = 'https://checkout.example.test';
const GATEWAY = 'testppcpgateway';
const VENMO_RETURN = 'https://links.example.test/paypal/return';
const VENMO_CANCEL = 'https://links.example.test/paypal/cancel?reason=back';
const APP_RETURN_URLS = [
  'https://links.example.test/paypal/return',
  'https://links.example.test/paypal/cancel',
  'com.example.app.paypal://x-callback-url/paypal-sdk/',
  'exampleapp://',
  // Skipped with a warning: not allowed as entries.
  'javascript://x',
  'http://plain.example.test/r',
].join(',');

interface FakeTransaction {
  token: string;
  state: string;
  succeeded: boolean;
  transaction_type: string;
  setup_verification?: string;
  gateway_transaction_id?: string;
  message?: string;
  payment_method: { token: string };
  gateway_specific_response_fields?: Record<string, unknown>;
}

interface CoreCall {
  method: string;
  path: string;
  body?: unknown;
}

const dropAppModules = () => {
  for (const key of Object.keys(require.cache)) {
    if (key.includes(`${require('path').sep}src${require('path').sep}`)) delete require.cache[key];
  }
};

const listen = (app: express.Express) =>
  new Promise<Server>(resolve => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });

test.describe.configure({ mode: 'serial', retries: 0 });

let coreServer: Server;
let appServer: Server;
let appURL: string;
const savedEnv: Record<string, string | undefined> = {};

let calls: CoreCall[];
let transactions: Map<string, FakeTransaction>;
let counter: number;
// What Confirm Successful turns a pending transaction into.
let confirmOutcome: 'succeeded' | 'failed' | 'gateway_processing_failed' | 'stays_pending' | 'reject';
let captureOutcome: 'succeeded' | 'declined';
let vaultReference: string | null;
// Runs when Core reads a transaction, before it answers.
let onTransactionRead: ((token: string) => void) | null;

// Pure helpers from the controller, loaded with the app.
let helpers: typeof import('../../src/controllers/ppcp-spreedly');
let checkAppReturnUrl: typeof import('../../src/returnUrls').checkAppReturnUrl;

const nextId = (prefix: string) => `${prefix}${++counter}`;

const setEnv = (values: Record<string, string | undefined>) => {
  for (const [key, value] of Object.entries(values)) {
    if (!(key in savedEnv)) savedEnv[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
};

test.beforeAll(async () => {
  const fakeCore = express();
  fakeCore.use(express.json());
  fakeCore.use((req, _res, next) => {
    calls.push({ method: req.method, path: req.path, body: req.body });
    next();
  });
  fakeCore.post('/v1/payment_methods.json', (_req, res) => {
    res.json({ transaction: { payment_method: { token: nextId('PM') } } });
  });
  fakeCore.post('/v1/gateways/:gateway/:kind.json', (req, res) => {
    const kind = req.params.kind;
    const txn: FakeTransaction = {
      token: nextId('TX'),
      state: 'pending',
      succeeded: false,
      transaction_type:
        kind === 'purchase'
          ? 'OffsitePurchase'
          : kind === 'authorize'
            ? 'OffsiteAuthorization'
            : 'OffsiteVerification',
      setup_verification: nextId(kind === 'verify' ? 'SETUP' : 'ORDER'),
      payment_method: { token: req.body.transaction.payment_method_token },
      gateway_specific_response_fields: {
        paypal_commerce_platform: { payer: 'buyer@example.test' },
      },
    };
    transactions.set(txn.token, txn);
    res.json({
      transaction: {
        ...txn,
        response: { checkout_url: 'https://pay.example.test/?approval_session_id=APS1' },
      },
    });
  });
  fakeCore.post('/v1/transactions/:token/confirm.json', (req, res) => {
    const txn = transactions.get(req.params.token)!;
    if (txn.state !== 'pending' || confirmOutcome === 'reject') {
      res.status(422).json({ errors: [{ key: 'errors.transaction_complete' }] });
      return;
    }
    if (req.body.state === 'Cancelled') {
      txn.state = 'canceled';
    } else if (confirmOutcome === 'succeeded') {
      txn.state = 'succeeded';
      txn.succeeded = true;
      txn.gateway_transaction_id = 'PAYPALCAPTURE1';
    } else if (confirmOutcome !== 'stays_pending') {
      txn.state = confirmOutcome;
      txn.message = 'Declined by PayPal';
    }
    res.json({ transaction: txn });
  });
  fakeCore.post('/v1/transactions/:token/capture.json', (_req, res) => {
    const declined = captureOutcome === 'declined';
    const txn: FakeTransaction = {
      token: nextId('CAP'),
      state: declined ? 'failed' : 'succeeded',
      succeeded: !declined,
      transaction_type: 'Capture',
      gateway_transaction_id: 'PAYPALCAPTURE2',
      message: declined ? 'Declined' : 'Succeeded!',
      payment_method: { token: 'PM' },
    };
    transactions.set(txn.token, txn);
    res.status(declined ? 422 : 200).json({ transaction: txn });
  });
  fakeCore.get('/v1/transactions/:file', (req, res) => {
    const token = req.params.file.replace(/\.json$/, '');
    onTransactionRead?.(token);
    const txn = transactions.get(token);
    if (!txn) {
      res.status(404).json({ errors: [{ key: 'errors.transaction_not_found' }] });
      return;
    }
    res.json({ transaction: txn });
  });
  fakeCore.get('/v1/payment_methods/:file', (req, res) => {
    res.json({
      payment_method: {
        token: req.params.file.replace(/\.json$/, ''),
        reference: vaultReference,
        email: 'buyer@example.test',
        payment_method_type: 'paypal',
        storage_state: 'retained',
      },
    });
  });
  coreServer = await listen(fakeCore);
  const coreURL = `http://127.0.0.1:${(coreServer.address() as AddressInfo).port}`;

  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  // Empty strings, not deletes, for vars that .env may hold: dotenv doesn't overwrite a set var.
  setEnv({
    PUBLIC_APP_ORIGIN: APP_ORIGIN,
    FRONTEND_ORIGINS: '',
    CORS_ALLOWED_ORIGINS: '',
    SPREEDLY_URL: coreURL,
    SDK_BASE_URL: '',
    DYNO: undefined,
    EDGE_GUARD_DISABLED: 'true',
    FASTLY_SHARED_SECRET: '',
    FASTLY_SECRET_HEADER: '',
    HEROKU_APP_HOST: '',
    BASIC_AUTH_USER: '',
    BASIC_AUTH_PASSWORD: '',
    VISITOR_SESSION_SECRET: 'visitor-session-test-secret-'.padEnd(48, 'x'),
    RATE_LIMIT_DEFAULT_PER_MIN: '10000',
    RATE_LIMIT_PURCHASE_PER_MIN: '10000',
    RATE_LIMIT_AUTH_PER_MIN: '10000',
    PRIVATE_KEY_NEW: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    CERTIFICATE_TOKEN_NEW: 'testcertificatetoken',
    SPREEDLY_ENVIRONMENT_KEY_NEW: 'testenvironmentkey',
    SPREEDLY_ACCESS_SECRET_NEW: 'testaccesssecret',
    SPREEDLY_GATEWAY_TOKEN_NEW: 'testgateway',
    PPCP_GATEWAY_TOKEN_NEW: GATEWAY,
    PPCP_APP_RETURN_URLS: APP_RETURN_URLS,
  });

  dropAppModules();
  // require, not import(): Playwright transpiles required TypeScript, not dynamically imported files.
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { default: config } = require('../../src/config') as typeof import('../../src/config');
  if (config.spreedlyUrl !== coreURL || config.ppcpGatewayToken !== GATEWAY) {
    throw new Error('The app was loaded with other settings; refusing to run against it');
  }
  const { default: app } = require('../../src/app') as typeof import('../../src/app');
  helpers = require('../../src/controllers/ppcp-spreedly');
  ({ checkAppReturnUrl } = require('../../src/returnUrls') as typeof import('../../src/returnUrls'));
  /* eslint-enable @typescript-eslint/no-require-imports */
  appServer = await listen(app);
  appURL = `http://127.0.0.1:${(appServer.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  await Promise.all(
    [appServer, coreServer].filter(Boolean).map(s => new Promise(resolve => s.close(resolve)))
  );
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  dropAppModules();
});

test.beforeEach(() => {
  calls = [];
  transactions = new Map();
  counter = 0;
  confirmOutcome = 'succeeded';
  captureOutcome = 'succeeded';
  vaultReference = 'vault#V1';
  onTransactionRead = null;
});

// A mobile visitor: asks for a session and sends it in the header, as the demo apps do.
const mobileVisitor = async (api: APIRequestContext): Promise<Record<string, string>> => {
  const response = await api.post(`${appURL}/api/v1/session`);
  expect(response.status()).toBe(200);
  const { session } = await response.json();
  calls = [];
  return { 'X-Visitor-Session': session };
};

const gatewayCall = () => calls.find(c => c.path.startsWith('/v1/gateways/'))!;
const gatewayBody = () =>
  (gatewayCall().body as { transaction: Record<string, unknown> }).transaction;
const callsTo = (suffix: string) => calls.filter(c => c.path.endsWith(suffix));

// ── Pure helpers ─────────────────────────────────────────────────────────────

test.describe('Native SDK fields', () => {
  test('funding_source is trimmed, uppercased and allowlisted', () => {
    expect(helpers.fundingSource(' pay_later ')).toBe('PAY_LATER');
    expect(helpers.fundingSource('venmo')).toBe('VENMO');
    expect(helpers.fundingSource('CARD')).toBeNull();
    expect(helpers.fundingSource(42)).toBeNull();
  });

  test('funding_source picks the payment method type over payment_method_type', () => {
    expect(helpers.resolvePaymentMethodType('VENMO', 'paypal')).toBe('venmo');
    expect(helpers.resolvePaymentMethodType('CREDIT', 'venmo')).toBe('paypal');
    expect(helpers.resolvePaymentMethodType(null, 'venmo')).toBe('venmo');
    expect(helpers.resolvePaymentMethodType(null, 'evil/../x')).toBe('paypal');
  });

  test('intent wins over transaction_type, and only literals come out', () => {
    expect(helpers.resolveTransactionType('CAPTURE', 'authorize')).toBe('purchase');
    expect(helpers.resolveTransactionType('authorize', 'purchase')).toBe('authorize');
    expect(helpers.resolveTransactionType('../refund', 'purchase')).toBe('purchase');
    expect(helpers.resolveTransactionType(undefined, undefined)).toBe('authorize');
  });

  test('client_metadata_id passes only as a short opaque token', () => {
    expect(helpers.clientMetadataId('a1B2_c3-d4')).toBe('a1B2_c3-d4');
    expect(helpers.clientMetadataId('has space')).toBeUndefined();
    expect(helpers.clientMetadataId('x'.repeat(65))).toBeUndefined();
    expect(helpers.clientMetadataId(123)).toBeUndefined();
  });

  test('GSFs merge the vault field with the SDK fields', () => {
    expect(
      helpers.orderGatewaySpecificFields({
        sdkSession: true,
        fundingSource: 'PAY_LATER',
        clientMetadataId: 'cmid',
        storeInVault: true,
      })
    ).toEqual({
      paypal_commerce_platform: {
        sdk_session: true,
        funding_source: 'PAY_LATER',
        client_metadata_id: 'cmid',
        vault: { store_in_vault: 'ON_SUCCESS', usage_type: 'MERCHANT' },
      },
    });
    expect(
      helpers.orderGatewaySpecificFields({ sdkSession: false, fundingSource: null, storeInVault: false })
    ).toBeUndefined();
  });

  test('only a failed transaction is a refusal', () => {
    expect(helpers.isRefused({ state: 'failed' })).toBe(true);
    for (const state of ['gateway_processing_failed', 'pending', 'succeeded', undefined]) {
      expect(helpers.isRefused({ state })).toBe(false);
    }
  });

  test('return URLs must be on PPCP_APP_RETURN_URLS or an https page on this app', () => {
    const ok = (value: unknown) => checkAppReturnUrl(value).ok;
    expect(checkAppReturnUrl(undefined)).toEqual({ ok: true, url: undefined });
    expect(ok('https://links.example.test/paypal/return')).toBe(true);
    expect(ok('https://LINKS.example.test/paypal/return?token=1')).toBe(true);
    expect(ok('https://links.example.test/paypal/return/extra')).toBe(false);
    expect(ok('https://links.example.test.evil.test/paypal/return')).toBe(false);
    expect(ok('com.example.app.paypal://x-callback-url/paypal-sdk/paypal-checkout')).toBe(true);
    expect(ok('com.example.app.paypal://x-callback-url/other')).toBe(false);
    expect(ok('exampleapp://paypal-ppcp-return')).toBe(true);
    expect(ok(`${APP_ORIGIN}/ppcp/return/`)).toBe(true);
    expect(ok('http://plain.example.test/r')).toBe(false);
    expect(ok('javascript://x')).toBe(false);
    expect(ok('javascript:alert(1)')).toBe(false);
    expect(ok('https://user:pw@links.example.test/paypal/return')).toBe(false);
    expect(ok(`https://links.example.test/paypal/return?${'a'.repeat(2048)}`)).toBe(false);
    expect(ok({})).toBe(false);
  });
});

// ── Routes ───────────────────────────────────────────────────────────────────

test.describe('POST /ppcp/spreedly/orders with native SDK fields', () => {
  test('a Venmo order carries the app URLs and no funding_source', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const res = await request.post(`${appURL}/api/v1/ppcp/spreedly/orders`, {
      headers,
      data: {
        intent: 'CAPTURE',
        funding_source: 'venmo',
        sdk_session: true,
        client_metadata_id: 'cmid_123',
        return_url: VENMO_RETURN,
        cancel_url: VENMO_CANCEL,
      },
    });
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({
      id: 'ORDER3',
      transaction_token: 'TX2',
      payment_method_type: 'venmo',
    });
    expect(callsTo('/v1/payment_methods.json')[0]!.body).toEqual({
      payment_method: { payment_method_type: 'venmo' },
    });
    expect(gatewayCall().path).toBe(`/v1/gateways/${GATEWAY}/purchase.json`);
    expect(gatewayBody()).toMatchObject({
      redirect_url: `${APP_ORIGIN}/ppcp/return/`,
      callback_url: `${APP_ORIGIN}/api/v1/offsite-callback`,
      gateway_specific_fields: {
        paypal_commerce_platform: {
          sdk_session: true,
          client_metadata_id: 'cmid_123',
          return_url: VENMO_RETURN,
          cancel_url: VENMO_CANCEL,
        },
      },
    });
    const gsf = (gatewayBody().gateway_specific_fields as Record<string, Record<string, unknown>>)
      .paypal_commerce_platform!;
    expect(gsf).not.toHaveProperty('funding_source');
  });

  test('Pay Later with vault: funding_source and vault GSFs merged, authorize from intent', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const res = await request.post(`${appURL}/api/v1/ppcp/spreedly/orders`, {
      headers,
      data: {
        intent: 'AUTHORIZE',
        transaction_type: 'purchase',
        funding_source: 'PAY_LATER',
        sdk_session: true,
        client_metadata_id: 'not valid!',
        store_in_vault: true,
      },
    });
    expect(res.status()).toBe(200);
    expect(callsTo('/v1/payment_methods.json')[0]!.body).toEqual({
      payment_method: { payment_method_type: 'paypal' },
    });
    expect(gatewayCall().path).toBe(`/v1/gateways/${GATEWAY}/authorize.json`);
    expect(gatewayBody().gateway_specific_fields).toEqual({
      paypal_commerce_platform: {
        sdk_session: true,
        funding_source: 'PAY_LATER',
        vault: { store_in_vault: 'ON_SUCCESS', usage_type: 'MERCHANT' },
      },
    });
  });

  test('a web order sends no GSFs but does send callback_url', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const res = await request.post(`${appURL}/api/v1/ppcp/spreedly/orders`, {
      headers,
      data: { amount: '12.34', payment_method_type: 'paypal', transaction_type: 'purchase' },
    });
    expect(res.status()).toBe(200);
    expect(gatewayCall().path).toBe(`/v1/gateways/${GATEWAY}/purchase.json`);
    expect(gatewayBody()).toEqual({
      payment_method_token: 'PM1',
      amount: 1234,
      currency_code: 'USD',
      redirect_url: `${APP_ORIGIN}/ppcp/return/`,
      callback_url: `${APP_ORIGIN}/api/v1/offsite-callback`,
      retain_on_success: true,
    });
  });

  for (const [name, data] of [
    ['Venmo without URLs', { funding_source: 'VENMO', sdk_session: true }],
    ['Venmo with only a return_url', { funding_source: 'VENMO', sdk_session: true, return_url: VENMO_RETURN }],
    ['an SDK Venmo order via payment_method_type', { payment_method_type: 'venmo', sdk_session: true }],
    ['a return_url off the allowlist', { funding_source: 'PAYPAL', return_url: 'https://attacker.example/return' }],
    ['a javascript: cancel_url', { funding_source: 'PAYPAL', cancel_url: 'javascript:alert(1)' }],
    [
      'a native Venmo order with store_in_vault',
      {
        funding_source: 'VENMO',
        sdk_session: true,
        return_url: VENMO_RETURN,
        cancel_url: VENMO_CANCEL,
        store_in_vault: true,
      },
    ],
  ] as const) {
    test(`400 for ${name}, before any Core call`, async ({ request }) => {
      const headers = await mobileVisitor(request);
      const res = await request.post(`${appURL}/api/v1/ppcp/spreedly/orders`, { headers, data });
      expect(res.status()).toBe(400);
      expect(calls).toHaveLength(0);
    });
  }

  test('a web Venmo popup order needs no app URLs', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const res = await request.post(`${appURL}/api/v1/ppcp/spreedly/orders`, {
      headers,
      data: { payment_method_type: 'venmo' },
    });
    expect(res.status()).toBe(200);
  });
});

const createSdkOrder = async (
  request: APIRequestContext,
  headers: Record<string, string>,
  intent: 'CAPTURE' | 'AUTHORIZE' = 'CAPTURE'
) => {
  const res = await request.post(`${appURL}/api/v1/ppcp/spreedly/orders`, {
    headers,
    data: { intent, funding_source: 'PAYPAL', sdk_session: true },
  });
  expect(res.status()).toBe(200);
  const body = await res.json();
  calls = [];
  return body as { id: string; transaction_token: string };
};

const capture = (request: APIRequestContext, headers: Record<string, string>, id: string) =>
  request.post(`${appURL}/api/v1/ppcp/spreedly/orders/${id}/capture`, { headers });

test.describe('POST /ppcp/spreedly/orders/:id/capture', () => {
  test('a pending SDK purchase is confirmed, not captured again', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const order = await createSdkOrder(request, headers, 'CAPTURE');
    const res = await capture(request, headers, order.id);
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({
      id: order.id,
      succeeded: true,
      status: 'succeeded',
      transaction_token: order.transaction_token,
      capture_id: 'PAYPALCAPTURE1',
      payer: 'buyer@example.test',
      savedPaymentMethod: { reference: 'vault#V1', label: 'buyer@example.test' },
    });
    expect(callsTo('/confirm.json')).toEqual([
      {
        method: 'POST',
        path: `/v1/transactions/${order.transaction_token}/confirm.json`,
        body: { state: 'Successful', setup_verification: order.id },
      },
    ]);
    expect(callsTo('/capture.json')).toHaveLength(0);
  });

  test('an SDK authorization is confirmed then captured, and a retry captures nothing new', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const order = await createSdkOrder(request, headers, 'AUTHORIZE');
    const first = await capture(request, headers, order.id);
    expect(first.status()).toBe(200);
    expect(await first.json()).toMatchObject({ succeeded: true, capture_id: 'PAYPALCAPTURE2' });
    expect(callsTo('/confirm.json')).toHaveLength(1);
    expect(callsTo('/capture.json')).toHaveLength(1);

    calls = [];
    const retry = await capture(request, headers, order.id);
    expect(retry.status()).toBe(200);
    expect(await retry.json()).toMatchObject({ succeeded: true, capture_id: 'PAYPALCAPTURE2' });
    expect(callsTo('/confirm.json')).toHaveLength(0);
    expect(callsTo('/capture.json')).toHaveLength(0);
  });

  test('concurrent captures run one capture', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const order = await createSdkOrder(request, headers, 'AUTHORIZE');
    const results = await Promise.all([1, 2, 3].map(() => capture(request, headers, order.id)));
    expect(results.map(r => r.status())).toEqual([200, 200, 200]);
    expect(callsTo('/confirm.json')).toHaveLength(1);
    expect(callsTo('/capture.json')).toHaveLength(1);
  });

  test('an already succeeded SDK order is not confirmed again', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const order = await createSdkOrder(request, headers, 'CAPTURE');
    const txn = transactions.get(order.transaction_token)!;
    txn.state = 'succeeded';
    txn.succeeded = true;
    const res = await capture(request, headers, order.id);
    expect(res.status()).toBe(200);
    expect(callsTo('/confirm.json')).toHaveLength(0);
  });

  test('Core refusing Confirm (a concurrent retry finished it) reads the state again', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const order = await createSdkOrder(request, headers, 'CAPTURE');
    confirmOutcome = 'reject';
    let reads = 0;
    // Another request finalizes it between this request's first read and its Confirm.
    onTransactionRead = token => {
      if (token !== order.transaction_token || ++reads !== 2) return;
      const txn = transactions.get(token)!;
      txn.state = 'succeeded';
      txn.succeeded = true;
    };
    const res = await capture(request, headers, order.id);
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ succeeded: true });
    expect(callsTo('/confirm.json')).toHaveLength(1);
  });

  for (const [outcome, refused] of [
    ['failed', true],
    ['gateway_processing_failed', false],
    ['stays_pending', false],
  ] as const) {
    test(`Confirm ending ${outcome} is a 422 with refused ${refused}`, async ({ request }) => {
      const headers = await mobileVisitor(request);
      const order = await createSdkOrder(request, headers, 'CAPTURE');
      confirmOutcome = outcome;
      const res = await capture(request, headers, order.id);
      expect(res.status()).toBe(422);
      expect(await res.json()).toMatchObject({
        succeeded: false,
        refused,
        transaction_token: order.transaction_token,
      });
    });
  }

  test('a declined capture of an authorization is a 422 refusal', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const order = await createSdkOrder(request, headers, 'AUTHORIZE');
    captureOutcome = 'declined';
    const res = await capture(request, headers, order.id);
    expect(res.status()).toBe(422);
    expect(await res.json()).toMatchObject({
      succeeded: false,
      refused: true,
      state: 'failed',
      transaction_token: order.transaction_token,
    });
  });

  test('a pending web popup order keeps the 409 and is never confirmed', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const created = await request.post(`${appURL}/api/v1/ppcp/spreedly/orders`, {
      headers,
      data: { transaction_type: 'purchase' },
    });
    const { id } = await created.json();
    calls = [];
    const res = await capture(request, headers, id);
    expect(res.status()).toBe(409);
    expect(callsTo('/confirm.json')).toHaveLength(0);
  });

  test('unknown orders and other visitors get 404; a bad id gets 400', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const other = await mobileVisitor(request);
    const order = await createSdkOrder(request, headers, 'CAPTURE');
    expect((await capture(request, headers, 'ORDERNOPE')).status()).toBe(404);
    expect((await capture(request, other, order.id)).status()).toBe(404);
    expect((await capture(request, headers, 'bad-id')).status()).toBe(400);
    expect(callsTo('/confirm.json')).toHaveLength(0);
  });
});

test.describe('POST /ppcp/spreedly/orders/:id/cancel', () => {
  const cancel = (request: APIRequestContext, headers: Record<string, string>, id: string) =>
    request.post(`${appURL}/api/v1/ppcp/spreedly/orders/${id}/cancel`, { headers });

  test('a pending SDK order is confirmed Cancelled', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const order = await createSdkOrder(request, headers);
    const res = await cancel(request, headers, order.id);
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({
      id: order.id,
      cancelled: true,
      state: 'canceled',
      transaction_token: order.transaction_token,
    });
    expect(callsTo('/confirm.json')[0]!.body).toEqual({ state: 'Cancelled' });
  });

  test('an order that already left pending is left alone', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const order = await createSdkOrder(request, headers);
    await capture(request, headers, order.id);
    calls = [];
    const res = await cancel(request, headers, order.id);
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ cancelled: false, state: 'succeeded' });
    expect(callsTo('/confirm.json')).toHaveLength(0);
  });

  test('a pending web popup order is confirmed Cancelled too', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const created = await request.post(`${appURL}/api/v1/ppcp/spreedly/orders`, {
      headers,
      data: { transaction_type: 'purchase' },
    });
    const { id, transaction_token } = await created.json();
    calls = [];
    const res = await cancel(request, headers, id);
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ id, cancelled: true, state: 'canceled', transaction_token });
    expect(callsTo('/confirm.json')[0]!.body).toEqual({ state: 'Cancelled' });
  });

  test('unknown orders and other visitors get 404', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const other = await mobileVisitor(request);
    const order = await createSdkOrder(request, headers);
    expect((await cancel(request, headers, 'ORDERNOPE')).status()).toBe(404);
    expect((await cancel(request, other, order.id)).status()).toBe(404);
    expect(callsTo('/confirm.json')).toHaveLength(0);
  });
});

test.describe('POST /ppcp/spreedly/transactions/:token/capture (web return page)', () => {
  test('a declined capture is a 422, not a 200 with succeeded false', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const created = await request.post(`${appURL}/api/v1/ppcp/spreedly/orders`, { headers, data: {} });
    const { transaction_token } = await created.json();
    const txn = transactions.get(transaction_token)!;
    txn.state = 'succeeded';
    txn.succeeded = true;
    captureOutcome = 'declined';
    const res = await request.post(
      `${appURL}/api/v1/ppcp/spreedly/transactions/${transaction_token}/capture`,
      { headers }
    );
    expect(res.status()).toBe(422);
    expect(await res.json()).toMatchObject({ succeeded: false, refused: true });
  });
});

test.describe('Vault without purchase for the native SDKs', () => {
  const setup = async (request: APIRequestContext, headers: Record<string, string>) => {
    const res = await request.post(`${appURL}/api/v1/ppcp/spreedly/vault/setup`, {
      headers,
      data: { sdk_session: true, return_url: 'exampleapp://paypal-ppcp-return' },
    });
    expect(res.status()).toBe(200);
    return res;
  };
  const complete = (request: APIRequestContext, headers: Record<string, string>, data: unknown) =>
    request.post(`${appURL}/api/v1/ppcp/spreedly/vault/complete`, { headers, data });

  test('setup sends sdk_session and the app URL, and answers with setupToken', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const res = await setup(request, headers);
    expect(await res.json()).toEqual({ setupToken: 'SETUP3', transaction_token: 'TX2', state: 'pending' });
    expect(gatewayCall().path).toBe(`/v1/gateways/${GATEWAY}/verify.json`);
    expect(gatewayBody().gateway_specific_fields).toMatchObject({
      paypal_commerce_platform: { sdk_session: true, return_url: 'exampleapp://paypal-ppcp-return' },
    });
  });

  test('web setup keeps its checkout_url response', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const res = await request.post(`${appURL}/api/v1/ppcp/spreedly/vault/setup`, { headers, data: {} });
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({
      approval_session_id: 'APS1',
      checkout_url: 'https://pay.example.test/?approval_session_id=APS1',
    });
  });

  test('complete confirms the verification and records the vault reference', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const { setupToken, transaction_token } = await (await setup(request, headers)).json();
    calls = [];
    const res = await complete(request, headers, { vaultSetupToken: setupToken });
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({
      status: 'SUCCESS',
      transaction_token,
      reference: 'vault#V1',
      label: 'buyer@example.test',
    });
    expect(callsTo('/confirm.json')[0]!.body).toEqual({
      state: 'Successful',
      setup_verification: setupToken,
    });
    const saved = await request.get(`${appURL}/api/v1/ppcp/spreedly/vault/tokens`, { headers });
    expect((await saved.json()).tokens).toHaveLength(1);
  });

  test('a refused verification is a 422 refusal', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const { setupToken } = await (await setup(request, headers)).json();
    confirmOutcome = 'failed';
    const res = await complete(request, headers, { vaultSetupToken: setupToken });
    expect(res.status()).toBe(422);
    expect(await res.json()).toMatchObject({ succeeded: false, refused: true });
  });

  test('no vault reference yet is a 422 the app can retry', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const { setupToken } = await (await setup(request, headers)).json();
    vaultReference = null;
    const res = await complete(request, headers, { vaultSetupToken: setupToken });
    expect(res.status()).toBe(422);
    expect(await res.json()).toMatchObject({ refused: false });
  });

  test('unknown, foreign and malformed setup tokens are refused', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const other = await mobileVisitor(request);
    const { setupToken } = await (await setup(request, headers)).json();
    calls = [];
    expect((await complete(request, headers, { vaultSetupToken: 'SETUPNOPE' })).status()).toBe(404);
    expect((await complete(request, other, { vaultSetupToken: setupToken })).status()).toBe(404);
    expect((await complete(request, headers, { vaultSetupToken: '../x' })).status()).toBe(400);
    expect(callsTo('/confirm.json')).toHaveLength(0);
  });
});

test.describe('Saved wallet refs', () => {
  // Saves a wallet through vault-with-purchase, giving each a distinct payment method.
  const saveWallet = async (request: APIRequestContext, headers: Record<string, string>) => {
    const created = await request.post(`${appURL}/api/v1/ppcp/spreedly/orders`, {
      headers,
      data: { intent: 'CAPTURE', funding_source: 'PAYPAL', sdk_session: true, store_in_vault: true },
    });
    const { id } = await created.json();
    const res = await request.post(`${appURL}/api/v1/ppcp/spreedly/orders/${id}/capture`, { headers });
    expect(res.status()).toBe(200);
  };
  const list = async (request: APIRequestContext, headers: Record<string, string>) =>
    (await (await request.get(`${appURL}/api/v1/ppcp/spreedly/vault/tokens`, { headers })).json())
      .tokens as { ref: number }[];
  const charge = (request: APIRequestContext, headers: Record<string, string>, ref: unknown) =>
    request.post(`${appURL}/api/v1/ppcp/spreedly/vault/charge`, { headers, data: { ref } });

  test('a ref keeps naming its wallet after another is removed, and is never reused', async ({ request }) => {
    const headers = await mobileVisitor(request);
    await saveWallet(request, headers);
    await saveWallet(request, headers);
    const [newer, older] = await list(request, headers);
    expect(typeof newer!.ref).toBe('number');
    expect(newer!.ref).not.toBe(older!.ref);

    const removed = await request.delete(`${appURL}/api/v1/ppcp/spreedly/vault/tokens/${newer!.ref}`, { headers });
    expect(removed.status()).toBe(200);
    // The removed ref no longer charges anything, even though a wallet is still in the list.
    expect((await charge(request, headers, newer!.ref)).status()).toBe(404);

    calls = [];
    expect((await charge(request, headers, older!.ref)).status()).toBe(200);
    const chargeCall = calls.find(c => c.path === `/v1/gateways/${GATEWAY}/purchase.json`)!;
    const olderToken = (chargeCall.body as { transaction: { payment_method_token: string } })
      .transaction.payment_method_token;

    await saveWallet(request, headers);
    const refs = (await list(request, headers)).map(t => t.ref);
    expect(new Set(refs).size).toBe(refs.length);
    expect(refs).not.toContain(newer!.ref);
    // The string form a URL or form gives works too and names the same wallet.
    calls = [];
    expect((await charge(request, headers, String(older!.ref))).status()).toBe(200);
    expect(
      (calls.find(c => c.path === `/v1/gateways/${GATEWAY}/purchase.json`)!.body as {
        transaction: { payment_method_token: string };
      }).transaction.payment_method_token
    ).toBe(olderToken);
  });

  test('refs are per visitor, and junk refs are a 404', async ({ request }) => {
    const headers = await mobileVisitor(request);
    const other = await mobileVisitor(request);
    await saveWallet(request, headers);
    const [mine] = await list(request, headers);
    expect((await charge(request, other, mine!.ref)).status()).toBe(404);
    for (const junk of [-1, 1.5, '1e3', 'abc', null]) {
      expect((await charge(request, headers, junk)).status()).toBe(404);
    }
  });
});
