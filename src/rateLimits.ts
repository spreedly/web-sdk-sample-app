import { RequestHandler } from 'express';
import { ipKeyGenerator, Options, rateLimit } from 'express-rate-limit';
import config from './config';
import { clientIp } from './clientIp';
import { visitorIdOf } from './visitorSession';

const WINDOW_MS = 60_000;

const limiter = (
  limit: number,
  keyGenerator: Options['keyGenerator']
): RequestHandler =>
  rateLimit({
    windowMs: WINDOW_MS,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator,
    validate: { xForwardedForHeader: false },
    handler: (_req, res) => {
      res.set('Cache-Control', 'no-store').status(429).end();
    },
  });

const byIp: Options['keyGenerator'] = req =>
  ipKeyGenerator(clientIp(req, Boolean(config.edgeGuard)));

const byVisitor: Options['keyGenerator'] = (_req, res) =>
  `visitor:${visitorIdOf(res)}`;

export const defaultRateLimit = limiter(
  config.rateLimits.defaultPerMinute,
  byIp
);

export const purchaseRateLimit = limiter(
  config.rateLimits.purchasePerMinute,
  byIp
);

export const authParamsRateLimits: RequestHandler[] = [
  limiter(config.rateLimits.authPerMinute, byIp),
  limiter(config.rateLimits.authPerMinute, byVisitor),
];
