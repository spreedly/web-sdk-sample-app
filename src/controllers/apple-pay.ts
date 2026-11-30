import axios from 'axios';
import https from 'https';
import { Request, Response } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import config from '../config';
import { clientIp } from '../clientIp';
import { core, INVALID_TOKEN, isSpreedlyToken, sendCoreError } from '../coreClient';

// POST /api/v1/apple-pay/validate
// Requests an Apple Pay merchant session over mutual TLS with the Merchant Identity Certificate.
// The merchant's job, not Spreedly's: the browser can't hold the certificate.
const APPLE_TIMEOUT_MS = 15_000; // under the SDK's 20 s merchant validation limit
const APPLE_SESSION_PATH = '/paymentservices/paymentSession';
// Apple's fixed hosts. The browser's validationURL is never called, so this route can't be used
// to make the server fetch an arbitrary URL.
const APPLE_HOSTS = {
  sandbox: 'apple-pay-gateway-cert.apple.com',
  production: 'apple-pay-gateway.apple.com',
} as const;
const MAX_DISPLAY_NAME_LENGTH = 64; // Apple's limit, in UTF-8 characters
const MAX_LOGGED_MESSAGE_LENGTH = 300;

/**
 * Apple's reason for an error answer, on one line and cut short. A JSON answer carries it in
 * `statusMessage` ("Payment Services Exception merchantId=… not registered for domain=…"). A
 * rejected client certificate gets an HTML page instead ("400 The SSL certificate error"), so
 * that is logged as its text. Neither holds a key or certificate.
 */
const appleErrorReason = (body: unknown): string | undefined => {
  let text: unknown = body;
  if (typeof body === 'object' && body !== null) {
    text = (body as { statusMessage?: unknown }).statusMessage;
  }
  if (typeof text !== 'string') {
    return undefined;
  }
  const oneLine = text
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return oneLine ? oneLine.slice(0, MAX_LOGGED_MESSAGE_LENGTH) : undefined;
};

const isConfigured = (): boolean =>
  Boolean(
    config.applePayMerchantId &&
      config.applePayDisplayName &&
      config.applePayDomain &&
      config.applePayMerchantIdentityCert &&
      config.applePayMerchantIdentityKey
  );

export const applePayValidateRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: req => ipKeyGenerator(clientIp(req, Boolean(config.edgeGuard))),
  validate: { xForwardedForHeader: false },
  handler: (_req, res) => {
    res
      .set('Cache-Control', 'no-store')
      .status(429)
      .json({ error: 'rate_limited' });
  },
});

let identityAgent: https.Agent | null = null;
const getIdentityAgent = (): https.Agent => {
  if (!identityAgent) {
    identityAgent = new https.Agent({
      cert: config.applePayMerchantIdentityCert,
      key: config.applePayMerchantIdentityKey,
      minVersion: 'TLSv1.2',
    });
  }
  return identityAgent;
};

export const validateApplePayMerchant = async (
  _req: Request,
  res: Response
): Promise<void> => {
  res.set('Cache-Control', 'no-store');

  if (!isConfigured()) {
    res.status(503).json({ error: 'not_configured' });
    return;
  }

  const host = APPLE_HOSTS[config.applePayEnvironment];
  const startedAt = Date.now();
  let status: number;
  let session: unknown;
  try {
    const response = await axios.post(
      `https://${host}${APPLE_SESSION_PATH}`,
      {
        merchantIdentifier: config.applePayMerchantId,
        displayName: [...config.applePayDisplayName]
          .slice(0, MAX_DISPLAY_NAME_LENGTH)
          .join(''),
        initiative: 'web',
        initiativeContext: config.applePayDomain,
      },
      {
        httpsAgent: getIdentityAgent(),
        timeout: APPLE_TIMEOUT_MS,
        validateStatus: () => true,
      }
    );
    status = response.status;
    session = response.data;
  } catch {
    // Never log the error object: it can carry the TLS client configuration.
    console.warn(
      `[apple-pay] validation upstream unreachable host=${host} latency_ms=${Date.now() - startedAt}`
    );
    res.status(503).json({ error: 'upstream_unavailable' });
    return;
  }
  // On an error answer, Apple's own reason too (for example, a domain not registered for the
  // merchant ID). A session is never logged: it's a credential for the next 5 minutes.
  const reason = status >= 400 ? appleErrorReason(session) : undefined;
  console.info(
    `[apple-pay] validation upstream status=${status} host=${host} latency_ms=${Date.now() - startedAt}` +
      (reason === undefined ? '' : ` apple_message=${JSON.stringify(reason)}`)
  );

  if (status >= 500) {
    res.status(503).json({ error: 'upstream_unavailable' });
    return;
  }
  if (status >= 400 || typeof session !== 'object' || session === null) {
    res.status(502).json({ error: 'upstream_rejected' });
    return;
  }
  // Apple's merchant session, unchanged. Single use; expires 5 minutes after creation.
  res.json(session);
};

// GET /api/v1/apple-pay/config
// What the demo page needs from the server config. The merchant ID isn't secret: Apple's own
// script sends it from the browser for applePayCapabilities.
export const getApplePayConfig = (_req: Request, res: Response): void => {
  res.set('Cache-Control', 'no-store').json({
    merchantIdentifier: config.applePayMerchantId || null,
    environment: config.applePayEnvironment,
    configured: isConfigured(),
  });
};

// GET /.well-known/apple-developer-merchantid-domain-association
// Apple's domain verification file, served from an env var so dotfiles stay off for the
// static mount. Public by design: Apple fetches it from the domain.
export const serveApplePayDomainAssociation = (
  _req: Request,
  res: Response
): void => {
  if (!config.applePayDomainAssociation) {
    res.status(404).end();
    return;
  }
  res.type('text/plain').send(config.applePayDomainAssociation);
};

// POST /api/v1/apple-pay/purchase
// Charges an Apple Pay payment method on the configured gateway, like /simple-purchase, but only up
// to MAX_PURCHASE_CENTS. The demo's prices are small, and the browser can send any amount, so the
// limit is checked here, not on the page.
export const MAX_PURCHASE_CENTS = 1500;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;

export const createApplePayPurchase = async (req: Request, res: Response): Promise<void> => {
  const { payment_method_token: token, amount, currency_code: currency = 'USD' } = req.body ?? {};
  if (!isSpreedlyToken(token)) {
    res.status(400).json(INVALID_TOKEN);
    return;
  }
  if (!Number.isInteger(amount) || amount < 1 || amount > MAX_PURCHASE_CENTS) {
    res.status(400).json({
      error: 'invalid_amount',
      message: `amount must be a whole number of cents from 1 to ${MAX_PURCHASE_CENTS}.`,
    });
    return;
  }
  if (typeof currency !== 'string' || !CURRENCY_PATTERN.test(currency)) {
    res.status(400).json({ error: 'invalid_currency' });
    return;
  }
  try {
    const response = await core.post(
      `/v1/gateways/${config.spreedlyGatewayToken}/purchase.json`,
      { transaction: { payment_method_token: token, amount, currency_code: currency } }
    );
    const transaction = response.data?.transaction;
    res.json({ success: transaction?.succeeded || false, transaction });
  } catch (error) {
    sendCoreError(error, res);
  }
};
