import { expect, test } from '@playwright/test';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { createBasicAuth } from '../../src/middlewares/basicAuthMiddleware';
import {
  ALL_PPCP_RETURN_PATHS,
  servePPCPReturnPage,
} from '../../src/controllers/ppcp-return';

// The page a phone browser shows if it loads an iOS demo app's PayPal / Venmo return URL instead
// of opening the app. Runs in its own app on a random port behind a made-up staging login, so the
// suite needs no .env and the page is checked to be reachable without that login.

const AUTH = { user: 'demo', password: 'staging-login-test-password' };

let server: Server;
let baseURL: string;

test.beforeAll(async () => {
  const app = express();
  app.use(createBasicAuth(AUTH));
  app.get(ALL_PPCP_RETURN_PATHS, servePPCPReturnPage);
  server = await new Promise<Server>(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
});

const QUERY = '?approved=true&token=5O190127TN364715T&PayerID=FSMVU44LF3YUS';

for (const path of ALL_PPCP_RETURN_PATHS) {
  test(`${path} is served without the staging login`, async ({ request }) => {
    const response = await request.get(`${baseURL}${path}${QUERY}`);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/html');
  });
}

// Any redirect or link to the app's custom scheme makes iOS ask "Open in app?".
test('never redirects or links to the app', async ({ request }) => {
  for (const path of ALL_PPCP_RETURN_PATHS) {
    const html = await (await request.get(`${baseURL}${path}${QUERY}`)).text();
    expect(html).not.toContain('http-equiv="refresh"');
    expect(html).not.toMatch(/<a\s/i);
    expect(html).not.toContain('spreedlyapp');
    expect(html).not.toContain('spreedlycapp');
    expect(html).not.toContain('<script');
  }
});

test('return and cancel pages say different things', async ({ request }) => {
  const approved = await (
    await request.get(`${baseURL}/objc/paypal-ppcp-return${QUERY}`)
  ).text();
  const cancelled = await (
    await request.get(`${baseURL}/objc/paypal-ppcp-cancel?token=X1`)
  ).text();
  expect(approved).toContain('Payment approved');
  expect(cancelled).toContain('Payment cancelled');
});

test('nothing from the query is written into the page', async ({ request }) => {
  const html = await (
    await request.get(
      `${baseURL}/paypal-ppcp-return?token=%22%3E%3Cb%3Einjected%3C%2Fb%3E&PayerID=PAYER123`
    )
  ).text();
  expect(html).not.toContain('injected');
  expect(html).not.toContain('PAYER123');
});

test('sends no-store, no-referrer and a CSP that allows no script', async ({
  request,
}) => {
  const response = await request.get(`${baseURL}/paypal-ppcp-return?token=X1`);
  const headers = response.headers();
  expect(headers['cache-control']).toBe('no-store');
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['x-robots-tag']).toBe('noindex');
  expect(headers['content-security-policy']).toContain("default-src 'none'");
  expect(headers['content-security-policy']).not.toContain('script-src');
});
