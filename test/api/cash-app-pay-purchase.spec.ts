import { expect, test } from '@playwright/test';
import { AxiosError, AxiosHeaders } from 'axios';
import express, { Response } from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import {
  CashAppPayPurchaseBody,
  CashAppPayPurchaseDeps,
  createCashAppPayPurchaseHandler,
  MAX_PURCHASE_CENTS,
} from '../../src/cashAppPay/purchase';

// Runs the purchase handler in its own app on a random port with a fake Core, so the suite needs
// no .env and makes no network calls. Every value here is synthetic.

const GATEWAY = 'SyntheticAfterpayGateway';
const POPUP_ORIGIN = 'https://checkout.example.test';
const VALID = {
  payment_method_token: 'SyntheticCashAppToken',
  grant_id: 'GRG_SYNTHETIC',
  amount: 2400,
};
const CORE_TRANSACTION = {
  token: 'SyntheticPurchase',
  succeeded: true,
  state: 'succeeded',
  message: 'Succeeded!',
  amount: 2400,
  currency_code: 'USD',
  gateway_token: GATEWAY,
  gateway_specific_fields: { afterpay: { grant_id: 'GRG_SYNTHETIC' } },
  payment_method: {
    token: 'SyntheticCashAppToken',
    email: 'shopper@example.com',
  },
};

let server: Server;
let baseURL: string;
let gatewayToken = GATEWAY;
let purchase: CashAppPayPurchaseDeps['purchase'];
let calls: { gatewayToken: string; body: CashAppPayPurchaseBody }[];
let coreErrors: unknown[];

const isSpreedlyToken = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9]{1,64}$/.test(value);

const coreFailure = (status: number, data: unknown) =>
  new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data,
  });

test.beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.post(
    '/purchase',
    createCashAppPayPurchaseHandler({
      gatewayToken: () => gatewayToken,
      popupOriginUrl: POPUP_ORIGIN,
      isSpreedlyToken,
      purchase: (token, body) => {
        calls.push({ gatewayToken: token, body });
        return purchase(token, body);
      },
      sendCoreError: (error: unknown, res: Response) => {
        coreErrors.push(error);
        res.status(500).json({ error: 'The request to Spreedly failed' });
      },
    })
  );
  server = await new Promise<Server>(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
});

test.beforeEach(() => {
  gatewayToken = GATEWAY;
  purchase = async () => ({ transaction: CORE_TRANSACTION });
  calls = [];
  coreErrors = [];
});

test.describe('POST /cash-app-pay-purchase', () => {
  test('answers 503 without an Afterpay gateway', async ({ request }) => {
    gatewayToken = '';
    const response = await request.post(`${baseURL}/purchase`, { data: VALID });
    expect(response.status()).toBe(503);
    expect(await response.json()).toEqual({ error: 'not_configured' });
    expect(calls).toHaveLength(0);
  });

  const invalid: [string, Record<string, unknown>, string][] = [
    [
      'a missing token',
      { payment_method_token: undefined },
      'payment_method_token is required',
    ],
    [
      'a malformed token',
      { payment_method_token: 'not/a/token' },
      'payment_method_token is required',
    ],
    [
      'a missing grant',
      { grant_id: undefined },
      'grant_id must be a Cash App grant ID',
    ],
    [
      'a non-Cash App grant',
      { grant_id: 'abc' },
      'grant_id must be a Cash App grant ID',
    ],
    ['a fractional amount', { amount: 24.5 }, 'amount must be a whole number'],
    ['a zero amount', { amount: 0 }, 'amount must be a whole number'],
    [
      'an amount over the cap',
      { amount: MAX_PURCHASE_CENTS + 1 },
      'amount must be a whole number',
    ],
    [
      'an amount as a string',
      { amount: '2400' },
      'amount must be a whole number',
    ],
    [
      'a non-USD currency',
      { currency_code: 'EUR' },
      'Cash App Pay only supports USD',
    ],
    ['an empty order ID', { order_id: '' }, 'order_id must be at most 255'],
    [
      'a long order ID',
      { order_id: 'x'.repeat(256) },
      'order_id must be at most 255',
    ],
  ];
  for (const [name, change, error] of invalid) {
    test(`answers 422 for ${name}, without calling Core`, async ({
      request,
    }) => {
      const response = await request.post(`${baseURL}/purchase`, {
        data: { ...VALID, ...change },
      });
      expect(response.status()).toBe(422);
      expect((await response.json()).error).toContain(error);
      expect(calls).toHaveLength(0);
    });
  }

  test('accepts the largest cart', async ({ request }) => {
    const response = await request.post(`${baseURL}/purchase`, {
      data: { ...VALID, amount: MAX_PURCHASE_CENTS },
    });
    expect(response.status()).toBe(200);
  });

  test('builds the Core purchase with the grant and the app origin', async ({
    request,
  }) => {
    await request.post(`${baseURL}/purchase`, {
      data: { ...VALID, order_id: 'order-1001', unexpected: 'dropped' },
    });
    expect(calls).toEqual([
      {
        gatewayToken: GATEWAY,
        body: {
          transaction: {
            payment_method_token: 'SyntheticCashAppToken',
            amount: 2400,
            currency_code: 'USD',
            order_id: 'order-1001',
            description: 'Cash App Pay purchase',
            gateway_specific_fields: {
              afterpay: {
                grant_id: 'GRG_SYNTHETIC',
                popup_origin_url: POPUP_ORIGIN,
              },
            },
          },
        },
      },
    ]);
  });

  test('returns only the fields the page shows', async ({ request }) => {
    const response = await request.post(`${baseURL}/purchase`, { data: VALID });
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      succeeded: true,
      token: 'SyntheticPurchase',
      state: 'succeeded',
      message: 'Succeeded!',
      amount: 2400,
    });
  });

  test('returns only those fields when the gateway declines', async ({
    request,
  }) => {
    purchase = async () => {
      throw coreFailure(422, {
        transaction: {
          ...CORE_TRANSACTION,
          succeeded: false,
          state: 'gateway_processing_failed',
          message: 'Declined',
        },
      });
    };
    const response = await request.post(`${baseURL}/purchase`, { data: VALID });
    expect(response.status()).toBe(422);
    expect(await response.json()).toEqual({
      succeeded: false,
      token: 'SyntheticPurchase',
      state: 'gateway_processing_failed',
      message: 'Declined',
      amount: 2400,
    });
  });

  test('passes other Core errors to sendCoreError', async ({ request }) => {
    purchase = async () => {
      throw coreFailure(401, { errors: [{ key: 'errors.unauthorized' }] });
    };
    const response = await request.post(`${baseURL}/purchase`, { data: VALID });
    expect(response.status()).toBe(500);
    expect(coreErrors).toHaveLength(1);
  });
});
