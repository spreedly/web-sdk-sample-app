import { expect, test } from '@playwright/test';
import axios from 'axios';
import express from 'express';
import type { Request, Response } from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import path from 'path';

// Runs the Afterpay routes in their own app against a stand-in for Spreedly and a stubbed Afterpay
// API, so no request leaves the machine.

process.env.PUBLIC_APP_ORIGIN ||= 'https://checkout.example.test';
process.env.EDGE_GUARD_DISABLED ||= 'true';

const servers: Server[] = [];
let baseURL: string;
let config: Record<string, unknown>;
let purchases: { gateway: string; body: { transaction: Record<string, unknown> } }[] = [];
let captureCalls: string[] = [];
let nextCapture = { status: 200, succeeded: true };

const listen = async (app: express.Express): Promise<string> => {
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};

test.beforeAll(async () => {
  const spreedly = express();
  spreedly.use(express.json());
  spreedly.post('/v1/gateways/:gateway/purchase.json', (req, res) => {
    purchases.push({ gateway: req.params.gateway, body: req.body });
    res.json({ transaction: { gateway_type: 'afterpay', checkout_url: 'https://portal.afterpay.test/c/1' } });
  });
  spreedly.get('/v1/transactions/:file', (req, res) => {
    const gateway = req.params.file.startsWith('Other') ? 'OtherGateway' : 'AfterpayGateway';
    res.json({ transaction: { gateway_token: gateway, state: 'processing' } });
  });
  spreedly.post('/v1/transactions/:token/capture.json', (req, res) => {
    captureCalls.push(req.params.token);
    const { status, succeeded } = nextCapture;
    res.status(status).json({
      transaction: { succeeded, state: succeeded ? 'succeeded' : 'gateway_processing_failed' },
    });
  });

  config = require('../../src/config').default;
  Object.assign(config, {
    spreedlyUrl: await listen(spreedly),
    spreedlyEnvironmentKey: 'test-key',
    spreedlyAccessSecret: 'test-secret',
    afterpayGatewayToken: 'AfterpayGateway',
    ebanxGatewayToken: 'EbanxGateway',
  });
  const payments = require('../../src/controllers/payments');

  const app = express();
  app.use(express.json());
  app.post('/create-purchase', payments.createPurchase);
  app.post('/offsite-purchase', payments.createOffsitePurchase);
  app.post('/create-purchase-with-3ds-gateway-specific', payments.createPurchaseWith3DSGatewaySpecific);
  app.post('/transactions/:transactionToken/capture', payments.captureAfterpayTransaction);
  baseURL = await listen(app);
});

test.afterAll(async () => {
  await Promise.all(servers.map((s) => new Promise((resolve) => s.close(resolve))));
  // Unloads the app, so a later spec in this worker loads it with its own settings.
  const src = path.resolve(__dirname, '../../src');
  Object.keys(require.cache)
    .filter((file) => file.startsWith(src))
    .forEach((file) => delete require.cache[file]);
});

test.beforeEach(() => {
  purchases = [];
  captureCalls = [];
  nextCapture = { status: 200, succeeded: true };
});

test.describe('POST /create-purchase for Afterpay', () => {
  const purchase = (transaction: Record<string, unknown>, gateway = 'afterpay') =>
    ({ data: { gateway, transaction: { payment_method_token: 'PaymentMethod1', ...transaction } } });

  test('sends a USD purchase in whole cents to the Afterpay gateway', async ({ request }) => {
    const response = await request.post(`${baseURL}/create-purchase`, purchase({ amount: 5000, currency_code: 'USD' }));

    expect(response.status()).toBe(200);
    expect(purchases).toHaveLength(1);
    expect(purchases[0]?.gateway).toBe('AfterpayGateway');
    expect(purchases[0]?.body.transaction).toMatchObject({ amount: 5000, currency_code: 'USD' });
  });

  for (const [label, amount] of [
    ['zero', 0],
    ['a fraction of a cent', 50.5],
    ['a string', '5000'],
    ['more than the limit', 20501],
  ] as const) {
    test(`refuses ${label} as the amount`, async ({ request }) => {
      const response = await request.post(`${baseURL}/create-purchase`, purchase({ amount, currency_code: 'USD' }));

      expect(response.status()).toBe(422);
      expect(purchases).toHaveLength(0);
    });
  }

  test('refuses a currency other than USD', async ({ request }) => {
    const response = await request.post(`${baseURL}/create-purchase`, purchase({ amount: 5000, currency_code: 'AUD' }));

    expect(response.status()).toBe(422);
    expect(purchases).toHaveLength(0);
  });

  test("passes on Afterpay's popup origin for the mobile app", async ({ request }) => {
    const response = await request.post(
      `${baseURL}/create-purchase`,
      purchase({
        amount: 5000,
        currency_code: 'USD',
        gateway_specific_fields: { afterpay: { popup_origin_url: 'https://static.afterpay.com' } },
      })
    );

    expect(response.status()).toBe(200);
    expect(purchases[0]?.body.transaction.gateway_specific_fields).toEqual({
      afterpay: { popup_origin_url: 'https://static.afterpay.com' },
    });
  });

  for (const origin of ['https://attacker.example', 'https://static.afterpay.com.attacker.example', 42]) {
    test(`refuses ${JSON.stringify(origin)} as the popup origin`, async ({ request }) => {
      const response = await request.post(
        `${baseURL}/create-purchase`,
        purchase({
          amount: 5000,
          currency_code: 'USD',
          gateway_specific_fields: { afterpay: { popup_origin_url: origin } },
        })
      );

      expect(response.status()).toBe(400);
      expect(purchases).toHaveLength(0);
    });
  }

  test('sends no gateway-specific fields without a popup origin', async ({ request }) => {
    await request.post(`${baseURL}/create-purchase`, purchase({ amount: 5000, currency_code: 'USD' }));

    expect(purchases[0]?.body.transaction.gateway_specific_fields).toBeUndefined();
  });

  test('answers 503 without a gateway token, for Afterpay and EBANX', async ({ request }) => {
    const saved = { afterpay: config.afterpayGatewayToken, ebanx: config.ebanxGatewayToken };
    Object.assign(config, { afterpayGatewayToken: '', ebanxGatewayToken: '' });
    try {
      const afterpay = await request.post(`${baseURL}/create-purchase`, purchase({ amount: 5000, currency_code: 'USD' }));
      const ebanx = await request.post(`${baseURL}/create-purchase`, purchase({ amount: 5000, currency_code: 'BRL' }, 'ebanx'));

      expect(afterpay.status()).toBe(503);
      expect(ebanx.status()).toBe(503);
      expect(purchases).toHaveLength(0);
    } finally {
      Object.assign(config, { afterpayGatewayToken: saved.afterpay, ebanxGatewayToken: saved.ebanx });
    }
  });
});

// The amount and currency checks live in create-purchase, so the other purchase routes refuse Afterpay.
for (const route of ['/offsite-purchase', '/create-purchase-with-3ds-gateway-specific']) {
  test.describe(`POST ${route}`, () => {
    test('refuses Afterpay', async ({ request }) => {
      const response = await request.post(`${baseURL}${route}`, {
        data: { gateway: 'afterpay', payment_method_token: 'PaymentMethod1', amount: 99999999, currency_code: 'AUD' },
      });

      expect(response.status()).toBe(400);
      expect(await response.json()).toEqual({ error: 'Afterpay purchases use POST /api/v1/create-purchase' });
      expect(purchases).toHaveLength(0);
    });

    test('still sends other gateways', async ({ request }) => {
      const response = await request.post(`${baseURL}${route}`, {
        data: { gateway: 'ebanx', payment_method_token: 'PaymentMethod1', amount: 5000, currency_code: 'BRL' },
      });

      expect(response.status()).toBe(200);
      expect(purchases.map((p) => p.gateway)).toEqual(['EbanxGateway']);
    });
  });
}

test.describe('POST /transactions/:transactionToken/capture', () => {
  test('captures an Afterpay purchase', async ({ request }) => {
    const response = await request.post(`${baseURL}/transactions/RoutesOk1/capture`);

    expect(response.status()).toBe(200);
    expect(captureCalls).toEqual(['RoutesOk1']);
  });

  test('passes on a declined capture as 422', async ({ request }) => {
    nextCapture = { status: 422, succeeded: false };

    const response = await request.post(`${baseURL}/transactions/RoutesDeclined1/capture`);

    expect(response.status()).toBe(422);
    expect((await response.json()).transaction.succeeded).toBe(false);
  });

  test('refuses a malformed transaction token', async ({ request }) => {
    const response = await request.post(`${baseURL}/transactions/not-a-token!/capture`);

    expect(response.status()).toBe(400);
    expect(captureCalls).toHaveLength(0);
  });

  test('refuses a transaction on another gateway', async ({ request }) => {
    const response = await request.post(`${baseURL}/transactions/OtherGateway1/capture`);

    expect(response.status()).toBe(400);
    expect(captureCalls).toHaveLength(0);
  });

  test('answers 503 without an Afterpay gateway token', async ({ request }) => {
    const saved = config.afterpayGatewayToken;
    config.afterpayGatewayToken = '';
    try {
      const response = await request.post(`${baseURL}/transactions/RoutesNoGateway1/capture`);

      expect(response.status()).toBe(503);
      expect(captureCalls).toHaveLength(0);
    } finally {
      config.afterpayGatewayToken = saved;
    }
  });
});

test.describe('GET /afterpay/merchant-config', () => {
  type Reply = { status: number; body: unknown };
  const call = async (): Promise<Reply> => {
    const reply: Reply = { status: 200, body: undefined };
    const res = {
      set: () => res,
      status: (code: number) => {
        reply.status = code;
        return res;
      },
      json: (body: unknown) => {
        reply.body = body;
        return res;
      },
    };
    // Loaded fresh each time, so the day-long cache starts empty.
    delete require.cache[require.resolve('../../src/controllers/afterpay-config')];
    const { getAfterpayMerchantConfig } = require('../../src/controllers/afterpay-config');
    await getAfterpayMerchantConfig({} as Request, res as unknown as Response);
    return reply;
  };

  let afterpayCalls = 0;
  const originalGet = axios.get;
  const stubAfterpay = (reply: () => Promise<unknown>) => {
    afterpayCalls = 0;
    (axios as unknown as { get: unknown }).get = () => {
      afterpayCalls += 1;
      return reply();
    };
  };

  test.beforeEach(() => {
    Object.assign(config, {
      afterpayMerchantId: 'merchant-test',
      afterpaySecretKey: 'secret-test',
      afterpayEnvironment: 'sandbox',
      afterpayPlacementIds: { product: '' },
    });
  });

  test.afterEach(() => {
    (axios as unknown as { get: unknown }).get = originalGet;
  });

  test('answers 503 without credentials, without naming the settings', async () => {
    config.afterpaySecretKey = '';
    stubAfterpay(() => Promise.resolve({ data: {} }));

    const reply = await call();

    expect(reply.status).toBe(503);
    expect(JSON.stringify(reply.body)).not.toMatch(/AFTERPAY_/);
    expect(afterpayCalls).toBe(0);
  });

  test("answers 502 when Afterpay's API fails, without passing on its body", async () => {
    stubAfterpay(() =>
      Promise.reject(Object.assign(new Error('Unauthorized'), {
        isAxiosError: true,
        response: { status: 401, data: { errorCode: 'unauthorized', message: 'secret detail' } },
      }))
    );

    const reply = await call();

    expect(reply.status).toBe(502);
    expect(JSON.stringify(reply.body)).not.toContain('secret detail');
  });

  test('answers 502 when Afterpay returns no MPID', async () => {
    stubAfterpay(() => Promise.resolve({ data: { maximumAmount: { amount: '1000.00', currency: 'USD' } } }));

    expect((await call()).status).toBe(502);
  });

  test('returns the pay-in-4 limits and the placement ID', async () => {
    config.afterpayPlacementIds = { product: 'placement-product' };
    stubAfterpay(() =>
      Promise.resolve({
        data: {
          publicId: 'mpid-test',
          minimumAmount: { amount: '0.50', currency: 'USD' },
          maximumAmount: { amount: '4000.00', currency: 'USD' },
          payByInstallment: {
            minimumAmount: { amount: '1.00', currency: 'USD' },
            maximumAmount: { amount: '1000.00', currency: 'USD' },
          },
        },
      })
    );

    const reply = await call();

    expect(reply.body).toEqual({
      environment: 'sandbox',
      mpid: 'mpid-test',
      currency: 'USD',
      minAmount: '1.00',
      maxAmount: '1000.00',
      placementIds: { product: 'placement-product' },
    });
  });

  test('falls back to the top-level limits and leaves out a missing minimum', async () => {
    stubAfterpay(() =>
      Promise.resolve({ data: { publicId: 'mpid-test', maximumAmount: { amount: '2000.00', currency: 'USD' } } })
    );

    expect((await call()).body).toEqual({
      environment: 'sandbox',
      mpid: 'mpid-test',
      currency: 'USD',
      maxAmount: '2000.00',
    });
  });

  test("sends Afterpay's User-Agent format with the merchant ID and this app's origin", async () => {
    let headers: Record<string, string> = {};
    (axios as unknown as { get: unknown }).get = (_url: string, options: { headers: Record<string, string> }) => {
      headers = options.headers;
      return Promise.resolve({ data: { publicId: 'mpid-test', maximumAmount: { amount: '2000.00', currency: 'USD' } } });
    };

    await call();

    expect(headers['User-Agent']).toMatch(
      /^SpreedlyWebSdkSampleApp\/1\.0 \(Express\/[\d.]+; Node\/[\d.]+; Merchant\/merchant-test\) https:\/\//
    );
  });

  test('asks Afterpay once a minute while it fails', async () => {
    stubAfterpay(() => Promise.reject(new Error('socket hang up')));
    const realNow = Date.now;
    let now = realNow();
    Date.now = () => now;
    try {
      delete require.cache[require.resolve('../../src/controllers/afterpay-config')];
      const { getAfterpayMerchantConfig } = require('../../src/controllers/afterpay-config');
      const statuses: number[] = [];
      const res = { set: () => res, status: (code: number) => (statuses.push(code), res), json: () => res };
      const ask = () => getAfterpayMerchantConfig({} as Request, res as unknown as Response);

      for (let i = 0; i < 5; i += 1) await ask();
      expect(afterpayCalls).toBe(1);
      expect(statuses).toEqual([502, 502, 502, 502, 502]);

      now += 61 * 1000;
      await ask();
      expect(afterpayCalls).toBe(2);
    } finally {
      Date.now = realNow;
    }
  });

  test('shares one call between requests that arrive together', async () => {
    stubAfterpay(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve({ data: { publicId: 'mpid-test', maximumAmount: { amount: '2000.00', currency: 'USD' } } }), 20)
        )
    );
    delete require.cache[require.resolve('../../src/controllers/afterpay-config')];
    const { getAfterpayMerchantConfig } = require('../../src/controllers/afterpay-config');
    const bodies: unknown[] = [];
    const res = { set: () => res, status: () => res, json: (body: unknown) => (bodies.push(body), res) };

    await Promise.all(
      Array.from({ length: 20 }, () => getAfterpayMerchantConfig({} as Request, res as unknown as Response))
    );

    expect(afterpayCalls).toBe(1);
    expect(bodies).toHaveLength(20);
    expect(bodies.every((body) => (body as { mpid?: string }).mpid === 'mpid-test')).toBe(true);
  });

  test('asks Afterpay once a day', async () => {
    stubAfterpay(() =>
      Promise.resolve({ data: { publicId: 'mpid-test', maximumAmount: { amount: '2000.00', currency: 'USD' } } })
    );
    delete require.cache[require.resolve('../../src/controllers/afterpay-config')];
    const { getAfterpayMerchantConfig } = require('../../src/controllers/afterpay-config');
    const res = { set: () => res, status: () => res, json: () => res };

    await getAfterpayMerchantConfig({} as Request, res as unknown as Response);
    await getAfterpayMerchantConfig({} as Request, res as unknown as Response);

    expect(afterpayCalls).toBe(1);
  });
});
