import { expect, test } from '@playwright/test';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import path from 'path';

// Runs the capture route in its own app against a stand-in for Spreedly, so no real capture is sent.

process.env.PUBLIC_APP_ORIGIN ||= 'https://checkout.example.test';
process.env.EDGE_GUARD_DISABLED ||= 'true';

const servers: Server[] = [];
let baseURL: string;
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
  spreedly.get('/v1/transactions/:file', (_req, res) => {
    res.json({ transaction: { gateway_token: 'AfterpayGateway', state: 'processing' } });
  });
  spreedly.post('/v1/transactions/:token/capture.json', (req, res) => {
    captureCalls.push(req.params.token);
    const { status, succeeded } = nextCapture;
    res.status(status).json({
      transaction: { succeeded, state: succeeded ? 'succeeded' : 'gateway_processing_failed' },
    });
  });

  const config = require('../../src/config').default;
  Object.assign(config, {
    spreedlyUrl: await listen(spreedly),
    spreedlyEnvironmentKey: 'test-key',
    spreedlyAccessSecret: 'test-secret',
    afterpayGatewayToken: 'AfterpayGateway',
  });
  const payments = require('../../src/controllers/payments');

  const app = express();
  app.get('/transactions/:transactionToken', payments.getTransaction);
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
  captureCalls = [];
  nextCapture = { status: 200, succeeded: true };
});

test('a purchase is captured only once', async ({ request }) => {
  const url = `${baseURL}/transactions/Once1`;
  expect((await request.post(`${url}/capture`)).status()).toBe(200);
  expect((await request.post(`${url}/capture`)).status()).toBe(409);
  expect(captureCalls).toEqual(['Once1']);
  expect((await (await request.get(url)).json()).capture_sent).toBe(true);
});

test('simultaneous requests send one capture', async ({ request }) => {
  const url = `${baseURL}/transactions/Parallel1/capture`;
  const responses = await Promise.all([request.post(url), request.post(url)]);
  expect(responses.map((r) => r.status()).sort()).toEqual([200, 409]);
  expect(captureCalls).toHaveLength(1);
});

test('a declined capture can be retried', async ({ request }) => {
  const url = `${baseURL}/transactions/Declined1/capture`;
  nextCapture = { status: 422, succeeded: false };
  expect((await request.post(url)).status()).toBe(422);
  nextCapture = { status: 200, succeeded: true };
  expect((await request.post(url)).status()).toBe(200);
  expect(captureCalls).toHaveLength(2);
});

test('a capture with an unknown outcome is not sent again', async ({ request }) => {
  const url = `${baseURL}/transactions/Unknown1/capture`;
  nextCapture = { status: 500, succeeded: false };
  expect((await request.post(url)).status()).toBe(500);
  expect((await request.post(url)).status()).toBe(409);
  expect(captureCalls).toHaveLength(1);
});
