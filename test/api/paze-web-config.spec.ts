import { expect, test } from '@playwright/test';
import { PAZE_ENVIRONMENTS } from '../../src/paze/pazeClient';
import {
  DEFAULT_PAZE_WEB_CONFIG,
  resolvePazeWebConfig,
} from '../../src/paze/webConfig';

// The resolver, with no server and no .env. Every value here is synthetic.
test.describe('Paze web config resolver', () => {
  const settings = {
    environment: 'uat' as const,
    clientId: 'synthetic-client',
    clientName: 'Example Merchant',
    profileId: 'synthetic-profile',
  };

  test('uses the settings when all are set', () => {
    expect(resolvePazeWebConfig(settings)).toEqual({
      environment: 'uat',
      checkoutHost: PAZE_ENVIRONMENTS.uat.checkoutHost,
      clientConfig: {
        id: 'synthetic-client',
        name: 'Example Merchant',
        profileId: 'synthetic-profile',
      },
    });
  });

  test('falls back to the built-in CAT client when any setting is missing or invalid', () => {
    for (const changed of [
      { environment: null },
      { clientId: '' },
      { clientName: '' },
      { profileId: '' },
    ]) {
      expect(resolvePazeWebConfig({ ...settings, ...changed })).toEqual(
        DEFAULT_PAZE_WEB_CONFIG
      );
    }
    expect(DEFAULT_PAZE_WEB_CONFIG.checkoutHost).toBe(
      PAZE_ENVIRONMENTS.cat.checkoutHost
    );
  });
});

// Against the server at baseURL. The route always answers 200, with whatever settings it has.
test.describe('GET /paze/web-config', () => {
  test('returns the client settings and the wallet host for the environment', async ({
    request,
  }) => {
    const response = await request.get('/api/v1/paze/web-config');
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toBe('no-store');

    const body = await response.json();
    expect(Object.keys(PAZE_ENVIRONMENTS)).toContain(body.environment);
    expect(body.checkoutHost).toBe(
      PAZE_ENVIRONMENTS[body.environment as keyof typeof PAZE_ENVIRONMENTS]
        .checkoutHost
    );
    expect(body.clientConfig).toEqual({
      id: expect.any(String),
      name: expect.any(String),
      profileId: expect.any(String),
    });
  });
});
