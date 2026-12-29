import dotenv from 'dotenv';
import { randomBytes } from 'crypto';
import { parseClientContextKey } from './paze/clientContext';
import {
  isPazeEnvironment,
  PAZE_ENVIRONMENTS,
  PazeEnvironment,
} from './paze/pazeClient';

dotenv.config();

const PRODUCTION_SDK_BASE_URL = 'https://core.spreedly.com';

const SDK_HOSTS = new Set(['core.spreedly.com', 'core-test.spreedly.com']);

export const isSdkHost = (hostname: string): boolean => SDK_HOSTS.has(hostname);

// PPCP_APP_RETURN_URLS: the mobile demo apps' return URLs a PPCP order or vault setup may forward as
// return_url / cancel_url. Comma-separated. An https entry matches the exact host and path (the
// query may vary). A custom-scheme entry (scheme://...) matches on prefix.
export type AppReturnUrlEntry =
  | { kind: 'https'; host: string; pathname: string }
  | { kind: 'scheme'; prefix: string };

// Schemes never allowed as an app return URL, in the env or from a caller.
export const FORBIDDEN_RETURN_URL_SCHEMES: ReadonlySet<string> = new Set([
  'http:',
  'javascript:',
  'data:',
  'file:',
  'blob:',
  'vbscript:',
  'about:',
  'ftp:',
  'ws:',
  'wss:',
]);

const CUSTOM_SCHEME_ENTRY = /^[a-z][a-z0-9+.-]*:\/\/\S*$/i;

// Bad entries are logged and skipped rather than thrown: this app is also the SDK's tokenization
// proxy, and a typo here must not stop it.
const resolveAppReturnUrls = (raw: string | undefined): AppReturnUrlEntry[] => {
  const entries: AppReturnUrlEntry[] = [];
  for (const part of (raw || '').split(',')) {
    const candidate = part.trim();
    if (!candidate) continue;
    let url: URL;
    try {
      url = new URL(candidate);
    } catch {
      console.warn(`PPCP_APP_RETURN_URLS: skipping "${candidate}" (not a URL)`);
      continue;
    }
    if (url.username || url.password || FORBIDDEN_RETURN_URL_SCHEMES.has(url.protocol)) {
      console.warn(`PPCP_APP_RETURN_URLS: skipping "${candidate}" (scheme or credentials not allowed)`);
      continue;
    }
    if (url.protocol === 'https:') {
      entries.push({ kind: 'https', host: url.host.toLowerCase(), pathname: url.pathname });
    } else if (CUSTOM_SCHEME_ENTRY.test(candidate)) {
      entries.push({ kind: 'scheme', prefix: candidate.toLowerCase() });
    } else {
      console.warn(`PPCP_APP_RETURN_URLS: skipping "${candidate}" (expected https://… or scheme://…)`);
    }
  }
  return entries;
};

const resolvePublicAppOrigin = (): string => {
  const raw = process.env.PUBLIC_APP_ORIGIN;
  if (!raw) throw new Error('PUBLIC_APP_ORIGIN is required');
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:') return url.origin;
  } catch {
    // Fall through to the error below.
  }
  throw new Error('PUBLIC_APP_ORIGIN must be an https origin');
};
const publicAppOrigin = resolvePublicAppOrigin();

const resolveOriginList = (raw: string, name: string): string[] => {
  const origins: string[] = [];
  for (const entry of raw.split(',')) {
    const candidate = entry.trim();
    if (!candidate) continue;
    let url: URL;
    try {
      url = new URL(candidate);
    } catch {
      throw new Error(`${name} has an invalid origin`);
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error(`${name} origins must be http or https`);
    }
    if (isSdkHost(url.hostname)) throw new Error(`${name} must not include an SDK host`);
    origins.push(url.origin);
  }
  if (origins.length === 0) throw new Error(`${name} is required`);
  return origins;
};

const resolveFrontendOrigins = (): string[] => {
  const raw = process.env.FRONTEND_ORIGINS;
  if (!raw || !raw.trim()) return [publicAppOrigin];
  return resolveOriginList(raw, 'FRONTEND_ORIGINS');
};
const frontendOrigins = resolveFrontendOrigins();


const resolveCorsAllowedOrigins = (): ReadonlySet<string> => {
  const allowed = new Set<string>(frontendOrigins);
  const raw = process.env.CORS_ALLOWED_ORIGINS || '';
  if (raw.trim()) {
    for (const origin of resolveOriginList(raw, 'CORS_ALLOWED_ORIGINS')) {
      allowed.add(origin);
    }
  }
  return allowed;
};

export interface EdgeGuardConfig {
  secret: string;
  headerName: string;
  herokuAppHost: string;
}

// The guard fails closed: the app won't start without the three Fastly vars. Off Heroku,
// EDGE_GUARD_DISABLED=true turns it off for local runs. On Heroku (DYNO is set) it can't be turned off.
const resolveEdgeGuard = (): EdgeGuardConfig | null => {
  const secret = process.env.FASTLY_SHARED_SECRET || '';
  const headerName = (process.env.FASTLY_SECRET_HEADER || '').trim().toLowerCase();
  const herokuAppHost = (process.env.HEROKU_APP_HOST || '').trim().toLowerCase();
  if (!secret && !headerName && !herokuAppHost) {
    if (process.env.DYNO) {
      throw new Error(
        'FASTLY_SHARED_SECRET, FASTLY_SECRET_HEADER and HEROKU_APP_HOST are required on Heroku'
      );
    }
    if (process.env.EDGE_GUARD_DISABLED === 'true') return null;
    throw new Error(
      'FASTLY_SHARED_SECRET, FASTLY_SECRET_HEADER and HEROKU_APP_HOST are required; ' +
        'set EDGE_GUARD_DISABLED=true to run locally without them'
    );
  }
  if (!secret || !headerName || !herokuAppHost) {
    throw new Error(
      'FASTLY_SHARED_SECRET, FASTLY_SECRET_HEADER and HEROKU_APP_HOST must be set together'
    );
  }
  if (secret.length < 32) throw new Error('FASTLY_SHARED_SECRET is too short');
  if (!/^[a-z0-9-]+$/.test(headerName)) {
    throw new Error('FASTLY_SECRET_HEADER is not a header name');
  }
  // Redirecting the Heroku host to itself would loop.
  if (new URL(publicAppOrigin).hostname === herokuAppHost) {
    throw new Error('PUBLIC_APP_ORIGIN must not be the Heroku app host');
  }
  return { secret, headerName, herokuAppHost };
};

export interface BasicAuthConfig {
  user: string;
  password: string;
}

const CORE_TEST_HOST = 'core-test.spreedly.com';

const hostnameOf = (raw: string | undefined): string | undefined => {
  if (!raw) return undefined;
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return undefined;
  }
};

// The server calls core-test, or the pages load SDK builds from core-test.
const usesCoreTest = (): boolean =>
  hostnameOf(process.env.SPREEDLY_URL) === CORE_TEST_HOST ||
  hostnameOf(process.env.SDK_BASE_URL) === CORE_TEST_HOST;

// A browser login for the staging app only: on once BASIC_AUTH_USER and BASIC_AUTH_PASSWORD are set.
// Never set them on the public app. On Heroku, an app that uses core-test won't start without them,
// so the staging app can't run without its login, and the public app can't run on core-test.
const resolveBasicAuth = (): BasicAuthConfig | null => {
  const user = process.env.BASIC_AUTH_USER || '';
  const password = process.env.BASIC_AUTH_PASSWORD || '';
  if (!user && !password) {
    if (process.env.DYNO && usesCoreTest()) {
      throw new Error(
        'BASIC_AUTH_USER and BASIC_AUTH_PASSWORD are required on Heroku when SPREEDLY_URL or SDK_BASE_URL is core-test'
      );
    }
    return null;
  }
  if (!user || !password) {
    throw new Error('BASIC_AUTH_USER and BASIC_AUTH_PASSWORD must be set together');
  }
  // Basic Auth splits user and password at the first colon.
  if (user.includes(':')) throw new Error('BASIC_AUTH_USER must not contain a colon');
  // Nothing limits login attempts, so the password has to be long.
  if (password.length < 16) throw new Error('BASIC_AUTH_PASSWORD is too short');
  return { user, password };
};

// PAZE_ENVIRONMENT picks Paze's hosts for the backend-mediated checkout: cat (default), uat or
// production. An unknown value leaves it null: the session routes answer not_configured, and the
// web page's /paze/web-config falls back to its built-in CAT client.
const resolvePazeEnvironment = (): PazeEnvironment | null => {
  const raw = (process.env.PAZE_ENVIRONMENT || 'cat').trim().toLowerCase();
  if (isPazeEnvironment(raw)) return raw;
  console.warn(
    'PAZE_ENVIRONMENT must be cat, uat or production; Paze sessions are off'
  );
  return null;
};
const pazeEnvironment = resolvePazeEnvironment();

const resolveVisitorSessionSecret = (): string => {
  const secret = process.env.VISITOR_SESSION_SECRET || '';
  if (!secret) {
    if (process.env.DYNO) throw new Error('VISITOR_SESSION_SECRET is required on Heroku');
    console.warn('VISITOR_SESSION_SECRET is not set; using a random secret for this process');
    return randomBytes(32).toString('hex');
  }
  if (secret.length < 32) throw new Error('VISITOR_SESSION_SECRET is too short');
  return secret;
};

// Callers that send it in the e2e_rate_limit cookie get their own, higher rate limits (CI e2e runs).
const resolveE2eRateLimitToken = (): string | null => {
  const token = process.env.E2E_RATE_LIMIT_TOKEN || '';
  if (!token) return null;
  if (token.length < 32) throw new Error('E2E_RATE_LIMIT_TOKEN is too short');
  return token;
};

export interface RateLimitConfig {
  // Every request that reaches the visitor session middleware, per IP.
  sitePerMinute: number;
  // Every /api/v1 route, per IP.
  defaultPerMinute: number;
  // Routes that create a transaction or a visitor session, per IP.
  purchasePerMinute: number;
  // GET /auth/params, per IP and per visitor.
  authPerMinute: number;
  // GET /auth/params, per IP over an hour.
  authPerHour: number;
  // GET /auth/params, across all callers over an hour.
  authMaxPerHour: number;
  // Auth params issued per minute, across all callers, above which the issuance log warns.
  authIssueWarnPerMinute: number;
}

const positiveInt = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) throw new Error(`${name} must be a positive integer`);
  return value;
};

const resolveRateLimits = (): RateLimitConfig => ({
  sitePerMinute: positiveInt('RATE_LIMIT_SITE_PER_MIN', 1000),
  defaultPerMinute: positiveInt('RATE_LIMIT_DEFAULT_PER_MIN', 60),
  purchasePerMinute: positiveInt('RATE_LIMIT_PURCHASE_PER_MIN', 10),
  authPerMinute: positiveInt('RATE_LIMIT_AUTH_PER_MIN', 10),
  authPerHour: positiveInt('RATE_LIMIT_AUTH_PER_HOUR', 60),
  authMaxPerHour: positiveInt('AUTH_PARAMS_MAX_PER_HOUR', 1000),
  authIssueWarnPerMinute: positiveInt('AUTH_PARAMS_WARN_PER_MIN', 100),
});

const resolveSdkBaseUrl = (): string => {
  const raw = process.env.SDK_BASE_URL;
  if (!raw) return PRODUCTION_SDK_BASE_URL;
  try {
    const url = new URL(raw);
    const spreedlyHost =
      url.hostname === 'core.spreedly.com' ||
      url.hostname.endsWith('.spreedly.com');
    if (url.protocol === 'https:' && spreedlyHost) return url.origin;
  } catch {
    // Fall through to the production origin.
  }
  console.warn(
    'SDK_BASE_URL must be an https spreedly.com origin; using the production SDK host'
  );
  return PRODUCTION_SDK_BASE_URL;
};



interface Config {
  port: number;
  nodeEnv: string;
  spreedlyUrl: string;
  sdkBaseUrl: string;
  corsAllowedOrigins: ReadonlySet<string>;
  publicAppOrigin: string;
  // Origins a redirect_url may point at: this app's own pages.
  appOrigins: ReadonlySet<string>;
  edgeGuard: EdgeGuardConfig | null;
  basicAuth: BasicAuthConfig | null;
  visitorSessionSecret: string;
  rateLimits: RateLimitConfig;
  e2eRateLimitToken: string | null;
  privateKey: string;
  certificateToken: string;
  spreedlyEnvironmentKey: string;
  spreedlyAccessSecret: string;
  spreedlyGatewayToken: string;
  spreedlySCAProviderKey: string;
  spreedlySCAProviderKeyTestScenario: string;
  stripeGatewayToken: string;
  paypalGatewayToken: string;
  ebanxGatewayToken: string;
  // Afterpay API credentials, used for GET /v2/configuration.
  afterpayMerchantId: string;
  afterpaySecretKey: string;
  afterpayEnvironment: 'sandbox' | 'production';
  afterpayPlacementIds: Record<string, string>;
  braintreeGatewayToken: string;
  // Cash App Pay purchases run on an Afterpay gateway.
  afterpayGatewayToken: string;
  cashAppClientId: string;
  cashAppMerchantId: string;
  // PPCP (PayPal Complete Payments) — interim direct-to-PayPal spike (sandbox).
  paypalPpcpClientId: string;
  paypalPpcpClientSecret: string;
  paypalApiBaseUrl: string;
  // PPCP via Spreedly's paypal_commerce_platform gateway (the production path).
  ppcpGatewayToken: string;
  // The mobile demo apps' return URLs (PPCP_APP_RETURN_URLS).
  ppcpAppReturnUrls: readonly AppReturnUrlEntry[];
  pazeCertificateToken: string;
  pazeClientId: string;
  pazeClientName: string;
  pazeProfileId: string;
  pazeMobileLoginId: string;
  pazeSigningKid: string;
  pazeSigningPrivateKey: string;
  pazeTokenUrl: string;
  pazeDemoApiKey: string;
  // Backend-mediated Paze checkout (POST /paze/sessions...). sessions/create sends the same client
  // (PAZE_CLIENT_ID / _NAME / PAZE_PROFILE_ID) as the web page; there are no separate mobile
  // client settings. PAZE_MOBILE_LOGIN_ID is only the /token login.
  pazeEnvironment: PazeEnvironment | null;
  pazeClientContextKey: Buffer | null;
  // Apple Pay (web): merchant validation and domain verification. Until the certificate, key and
  // verification file are set, the routes answer 503 not_configured and 404.
  applePayMerchantId: string;
  applePayDisplayName: string;
  applePayDomain: string;
  applePayEnvironment: 'sandbox' | 'production';
  applePayMerchantIdentityCert: string;
  applePayMerchantIdentityKey: string;
  applePayDomainAssociation: string;
}

const corsAllowedOrigins = resolveCorsAllowedOrigins();

const config: Config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  spreedlyUrl: process.env.SPREEDLY_URL || 'https://core.spreedly.com',
  sdkBaseUrl: resolveSdkBaseUrl(),
  corsAllowedOrigins,
  publicAppOrigin,
  appOrigins: new Set([...corsAllowedOrigins, publicAppOrigin]),
  edgeGuard: resolveEdgeGuard(),
  basicAuth: resolveBasicAuth(),
  visitorSessionSecret: resolveVisitorSessionSecret(),
  rateLimits: resolveRateLimits(),
  e2eRateLimitToken: resolveE2eRateLimitToken(),
  privateKey: process.env.PRIVATE_KEY_NEW || '',
  certificateToken: process.env.CERTIFICATE_TOKEN_NEW || '',
  spreedlyEnvironmentKey: process.env.SPREEDLY_ENVIRONMENT_KEY_NEW || '',
  spreedlyAccessSecret: process.env.SPREEDLY_ACCESS_SECRET_NEW || '',
  spreedlyGatewayToken: process.env.SPREEDLY_GATEWAY_TOKEN_NEW || '',
  spreedlySCAProviderKey: process.env.SPREEDLY_SCA_PROVIDER_KEY_NEW || '',
  spreedlySCAProviderKeyTestScenario: process.env.SPREEDLY_SCA_PROVIDER_KEY_TEST_SCENARIO_NEW || '',
  stripeGatewayToken: process.env.STRIPE_GATEWAY_TOKEN_NEW || '',
  paypalGatewayToken: process.env.PAYPAL_GATEWAY_TOKEN_NEW || '',
  ebanxGatewayToken: process.env.EBANX_GATEWAY_TOKEN_NEW || '',
  afterpayMerchantId: process.env.AFTERPAY_MERCHANT_ID || '',
  afterpaySecretKey: process.env.AFTERPAY_SECRET_KEY || '',
  afterpayEnvironment: process.env.AFTERPAY_ENVIRONMENT === 'production' ? 'production' : 'sandbox',
  afterpayPlacementIds: {
    product: process.env.AFTERPAY_PLACEMENT_ID_PRODUCT || '',
  },
  braintreeGatewayToken: process.env.BRAINTREE_GATEWAY_TOKEN_NEW || '',
  afterpayGatewayToken: process.env.AFTERPAY_GATEWAY_TOKEN_NEW || '',
  cashAppClientId: process.env.CASH_APP_CLIENT_ID_NEW || '',
  cashAppMerchantId: process.env.CASH_APP_MERCHANT_ID_NEW || '',
  // PPCP interim spike — see ppcp/integration-plan/07-interim-direct-order-spike.md
  paypalPpcpClientId: process.env.PAYPAL_PPCP_CLIENT_ID_NEW || '',
  paypalPpcpClientSecret: process.env.PAYPAL_PPCP_CLIENT_SECRET_NEW || '',
  paypalApiBaseUrl:
    process.env.PAYPAL_API_BASE_URL_NEW || 'https://api-m.sandbox.paypal.com',
  // PPCP gateway — see ppcp/integration-plan/14-spreedly-pivot-plan.md §7Z
  ppcpGatewayToken: process.env.PPCP_GATEWAY_TOKEN_NEW || '',
  // Unsuffixed, like the Paze and Apple Pay vars.
  ppcpAppReturnUrls: resolveAppReturnUrls(process.env.PPCP_APP_RETURN_URLS),
  pazeCertificateToken: process.env.PAZE_CERTIFICATE_TOKEN || '',
  pazeClientId: process.env.PAZE_CLIENT_ID || '',
  pazeClientName: process.env.PAZE_CLIENT_NAME || '',
  pazeProfileId: process.env.PAZE_PROFILE_ID || '',
  pazeMobileLoginId: process.env.PAZE_MOBILE_LOGIN_ID || '',
  pazeSigningKid: process.env.PAZE_SIGNING_KID || '',
  pazeSigningPrivateKey: (process.env.PAZE_SIGNING_PRIVATE_KEY || '').replace(
    /\\n/g,
    '\n'
  ),
  pazeTokenUrl:
    process.env.PAZE_TOKEN_URL ||
    PAZE_ENVIRONMENTS[pazeEnvironment || 'cat'].tokenUrl,
  pazeDemoApiKey: process.env.PAZE_DEMO_API_KEY || '',
  pazeEnvironment,
  pazeClientContextKey: parseClientContextKey(
    process.env.PAZE_CLIENT_CONTEXT_KEY || ''
  ),
  applePayMerchantId:
    process.env.APPLE_PAY_MERCHANT_ID || 'merchant.com.spreedly.example',
  applePayDisplayName:
    process.env.APPLE_PAY_DISPLAY_NAME || 'Spreedly Sample App',
  applePayDomain: process.env.APPLE_PAY_DOMAIN || new URL(publicAppOrigin).hostname,
  // Sandbox unless production is asked for by name.
  applePayEnvironment:
    process.env.APPLE_PAY_ENVIRONMENT === 'production' ? 'production' : 'sandbox',
  // PEMs may be stored on one line with \n escapes.
  applePayMerchantIdentityCert: (
    process.env.APPLE_PAY_MERCHANT_IDENTITY_CERT || ''
  ).replace(/\\n/g, '\n'),
  applePayMerchantIdentityKey: (
    process.env.APPLE_PAY_MERCHANT_IDENTITY_KEY || ''
  ).replace(/\\n/g, '\n'),
  applePayDomainAssociation: process.env.APPLE_PAY_DOMAIN_ASSOCIATION || '',
};

export default config;
