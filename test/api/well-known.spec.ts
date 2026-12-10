import { expect, test } from '@playwright/test';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { getAppleAppSiteAssociation } from '../../src/controllers/well-known';

// Serves the real apple-app-site-association on a random port, so the suite needs no .env.

const AASA_PATH = '/.well-known/apple-app-site-association';

let server: Server;
let baseURL: string;

test.beforeAll(async () => {
  const app = express();
  app.get(AASA_PATH, getAppleAppSiteAssociation);
  server = await new Promise<Server>(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
});

type Detail = { appIDs: string[]; components: { '/': string }[] };

const fetchDetails = async (
  request: import('@playwright/test').APIRequestContext
): Promise<Detail[]> => {
  const response = await request.get(`${baseURL}${AASA_PATH}`);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/json');
  return (await response.json()).applinks.details;
};

test('the React Native example app opens only from its /rn/ PayPal paths', async ({
  request,
}) => {
  const details = await fetchDetails(request);
  const rn = details.filter(d =>
    d.appIDs.includes('U3MS36UDEL.com.spreedly.rn.app')
  );
  expect(rn).toHaveLength(1);
  expect((rn[0]?.components ?? []).map(c => c['/']).sort()).toEqual([
    '/rn/paypal-ppcp-cancel',
    '/rn/paypal-ppcp-return',
  ]);
});

test('no path is claimed by two entries', async ({ request }) => {
  const paths = (await fetchDetails(request)).flatMap(d =>
    d.components.map(c => c['/'])
  );
  expect(new Set(paths).size).toBe(paths.length);
});
