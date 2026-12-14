import { expect, test } from '@playwright/test';

// Against the server at baseURL. Set EXPECT_CASH_APP_CONFIG=true when that server must have the
// Pay Kit client ID and scope; otherwise configured may be false.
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
    if (process.env.EXPECT_CASH_APP_CONFIG === 'true') {
      expect(body.configured, 'The server has no Pay Kit client ID and scope').toBe(true);
    }
  });
});
