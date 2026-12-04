import { expect, test } from '@playwright/test';

// Against the server at baseURL. The route always answers 200; configured says whether the
// CASH_APP_CLIENT_ID_NEW and CASH_APP_MERCHANT_ID_NEW settings are both present.
test.describe('GET /cash-app-pay/config', () => {
  test('returns the Pay Kit client ID and merchant ID with a configured flag', async ({
    request,
  }) => {
    const response = await request.get('/api/v1/cash-app-pay/config');
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toBe('no-store');

    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(['clientId', 'configured', 'merchantId']);
    expect(typeof body.configured).toBe('boolean');
    expect(body.configured).toBe(Boolean(body.clientId && body.merchantId));
  });
});
