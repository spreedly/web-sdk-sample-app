import { expect, test } from '@playwright/test';
import { spawnSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

// The hourly /auth/params caps. Each case runs src/rateLimits.ts in a child Node under its own env
// (an empty directory, so dotenv reads no .env), with a new visitor on every call, as a caller who
// mints a session per request would be.

const ROOT = path.resolve(__dirname, '../..');
const RATE_LIMITS = path.join(ROOT, 'src', 'rateLimits.ts');

let cwd: string;

test.beforeAll(() => {
  cwd = mkdtempSync(path.join(tmpdir(), 'auth-rate-limits-'));
});

test.afterAll(() => {
  rmSync(cwd, { recursive: true, force: true });
});

// Calls the limited route once per entry in `ips` (sent as X-Forwarded-For) and returns the statuses.
const statuses = (
  env: Record<string, string>,
  ips: string[],
  cookie?: string
): number[] => {
  const program = `
    const express = require('express');
    const { randomBytes } = require('crypto');
    const { authParamsRateLimits } = require(${JSON.stringify(RATE_LIMITS)});
    const app = express();
    app.use((_req, res, next) => {
      res.locals.visitorId = randomBytes(16).toString('base64url');
      next();
    });
    app.get('/auth/params', ...authParamsRateLimits, (_req, res) => res.end());
    const server = app.listen(0, '127.0.0.1', async () => {
      const url = 'http://127.0.0.1:' + server.address().port + '/auth/params';
      const out = [];
      for (const ip of ${JSON.stringify(ips)}) {
        const headers = { 'X-Forwarded-For': ip };
        if (${JSON.stringify(cookie ?? '')}) headers.Cookie = ${JSON.stringify(cookie ?? '')};
        out.push((await fetch(url, { headers })).status);
      }
      console.log(JSON.stringify(out));
      server.close();
    });`;
  const result = spawnSync(
    process.execPath,
    ['-r', require.resolve('ts-node/register', { paths: [ROOT] }), '-e', program],
    {
      cwd,
      env: {
        PATH: process.env.PATH ?? '',
        NODE_PATH: path.join(ROOT, 'node_modules'),
        TS_NODE_PROJECT: path.join(ROOT, 'tsconfig.json'),
        TS_NODE_TRANSPILE_ONLY: 'true',
        PUBLIC_APP_ORIGIN: 'https://checkout.example.test',
        EDGE_GUARD_DISABLED: 'true',
        RATE_LIMIT_AUTH_PER_MIN: '100',
        ...env,
      },
      encoding: 'utf8',
    }
  );
  return JSON.parse(result.stdout.trim().split('\n').pop() as string);
};

test('one IP is stopped at the hourly per-IP cap, even with a new session per call', () => {
  const ip = '198.51.100.1';
  expect(
    statuses({ RATE_LIMIT_AUTH_PER_HOUR: '3' }, [ip, ip, ip, ip, '198.51.100.2'])
  ).toEqual([200, 200, 200, 429, 200]);
});

test('all callers together are stopped at the hourly ceiling', () => {
  expect(
    statuses({ AUTH_PARAMS_MAX_PER_HOUR: '3' }, [
      '198.51.100.1',
      '198.51.100.2',
      '198.51.100.3',
      '198.51.100.4',
    ])
  ).toEqual([200, 200, 200, 429]);
});

const E2E_TOKEN = 'e2e-token-'.padEnd(40, 'x');

test('a caller with the e2e cookie gets past the normal caps', () => {
  const ip = '198.51.100.1';
  expect(
    statuses(
      { RATE_LIMIT_AUTH_PER_HOUR: '2', E2E_RATE_LIMIT_TOKEN: E2E_TOKEN },
      [ip, ip, ip, ip],
      `e2e_rate_limit=${E2E_TOKEN}`
    )
  ).toEqual([200, 200, 200, 200]);
});

test('a wrong e2e cookie keeps the normal caps', () => {
  const ip = '198.51.100.1';
  expect(
    statuses(
      { RATE_LIMIT_AUTH_PER_HOUR: '2', E2E_RATE_LIMIT_TOKEN: E2E_TOKEN },
      [ip, ip, ip],
      `e2e_rate_limit=${E2E_TOKEN}y`
    )
  ).toEqual([200, 200, 429]);
});

test('the e2e cookie does nothing when the token is not set', () => {
  const ip = '198.51.100.1';
  expect(
    statuses({ RATE_LIMIT_AUTH_PER_HOUR: '2' }, [ip, ip, ip], `e2e_rate_limit=${E2E_TOKEN}`)
  ).toEqual([200, 200, 429]);
});
