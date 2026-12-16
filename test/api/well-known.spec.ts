import { expect, test } from '@playwright/test';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { getAppleAppSiteAssociation } from '../../src/controllers/well-known';
import { ALL_PPCP_RETURN_PATHS } from '../../src/controllers/ppcp-return';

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

// The Swift and Objective-C demo apps each get their own return paths. If both apps claimed the
// same path, iOS would open only one of them, and a payment started in the other would never
// return to it.
test('each iOS demo app opens only from its own PayPal paths', async ({
  request,
}) => {
  const details = await fetchDetails(request);
  const pathsFor = (appID: string): string[] => {
    const entries = details.filter(d => d.appIDs.includes(appID));
    expect(entries).toHaveLength(1);
    expect(entries[0]?.appIDs).toEqual([appID]);
    return (entries[0]?.components ?? []).map(c => c['/']).sort();
  };
  expect(
    pathsFor('U3MS36UDEL.com.spreedly-example.sdk.SpreedlySDKExample')
  ).toEqual(['/paypal-ppcp-cancel', '/paypal-ppcp-return']);
  expect(
    pathsFor('U3MS36UDEL.com.spreedly.example.SpreedlySDKExampleObjectiveC')
  ).toEqual(['/objc/paypal-ppcp-cancel', '/objc/paypal-ppcp-return']);
});

// A Universal Link path that has no page behind it (and no open path in the staging login) is the
// "401, then Cannot GET" dead end when iOS keeps the link in the browser. So every PayPal path the
// AASA hands to an app must be one the server serves, and the other way round.
test('every PayPal return path in the AASA has a return page, and the other way round', async ({
  request,
}) => {
  const aasaPaths = (await fetchDetails(request))
    .flatMap(d => d.components.map(c => c['/']))
    .filter(path => path.includes('paypal-ppcp'))
    .sort();
  expect(aasaPaths).toEqual([...ALL_PPCP_RETURN_PATHS].sort());
});
