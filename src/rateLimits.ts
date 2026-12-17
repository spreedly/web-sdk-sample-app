import crypto from 'crypto';
import { Request, RequestHandler } from 'express';
import { ipKeyGenerator, Options, rateLimit } from 'express-rate-limit';
import config from './config';
import { clientIp } from './clientIp';
import { readCookie, visitorIdOf } from './visitorSession';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export const E2E_RATE_LIMIT_COOKIE = 'e2e_rate_limit';

const digest = (value: string): Buffer =>
  crypto.createHash('sha256').update(value).digest();

const e2eTokenDigest = config.e2eRateLimitToken
  ? digest(config.e2eRateLimitToken)
  : null;

const isE2eCaller = (req: Request): boolean => {
  if (!e2eTokenDigest) return false;
  const sent = readCookie(req.headers.cookie, E2E_RATE_LIMIT_COOKIE);
  return (
    sent !== undefined && crypto.timingSafeEqual(digest(sent), e2eTokenDigest)
  );
};

// E2E callers share one bucket per limiter, apart from real visitors, with the e2e limit.
const limiter = (
  limit: number,
  e2eLimit: number,
  keyGenerator: NonNullable<Options['keyGenerator']>,
  windowMs: number = MINUTE_MS
): RequestHandler =>
  rateLimit({
    windowMs,
    limit: req => (isE2eCaller(req) ? e2eLimit : limit),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req, res) =>
      isE2eCaller(req) ? 'e2e' : keyGenerator(req, res),
    validate: { xForwardedForHeader: false },
    handler: (_req, res) => {
      res.set('Cache-Control', 'no-store').status(429).end();
    },
  });

const byIp: NonNullable<Options['keyGenerator']> = req =>
  ipKeyGenerator(clientIp(req, Boolean(config.edgeGuard)));

const byVisitor: NonNullable<Options['keyGenerator']> = (_req, res) =>
  `visitor:${visitorIdOf(res)}`;

const everyone: NonNullable<Options['keyGenerator']> = () => 'all';

export const siteRateLimit = limiter(
  config.rateLimits.sitePerMinute,
  10_000,
  byIp
);

export const defaultRateLimit = limiter(
  config.rateLimits.defaultPerMinute,
  6_000,
  byIp
);

export const purchaseRateLimit = limiter(
  config.rateLimits.purchasePerMinute,
  1_000,
  byIp
);

export const authParamsRateLimits: RequestHandler[] = [
  limiter(config.rateLimits.authPerMinute, 1_000, byIp),
  limiter(config.rateLimits.authPerMinute, 1_000, byVisitor),
  limiter(config.rateLimits.authPerHour, 6_000, byIp, HOUR_MS),
  limiter(config.rateLimits.authMaxPerHour, 10_000, everyone, HOUR_MS),
];
