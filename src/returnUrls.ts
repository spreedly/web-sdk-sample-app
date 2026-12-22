import config, { FORBIDDEN_RETURN_URL_SCHEMES } from './config';

const MAX_URL_LENGTH = 2048;

// Where Spreedly posts transaction updates. Always this app's own route, never a caller's URL.
export const serverCallbackUrl = (): string =>
  `${config.publicAppOrigin}/api/v1/offsite-callback`;

// A default landing page on this app's public origin.
export const defaultRedirectUrl = (path: string): string => `${config.publicAppOrigin}${path}`;

type RedirectCheck = { ok: true; url: string } | { ok: false };

// A caller's redirect_url must land on one of this app's own origins.
// Absent: the given default. Present but anywhere else: refused.
export const checkRedirectUrl = (value: unknown, fallbackPath: string): RedirectCheck => {
  if (value === undefined || value === null || value === '') {
    return { ok: true, url: defaultRedirectUrl(fallbackPath) };
  }
  if (typeof value !== 'string' || value.length > MAX_URL_LENGTH) return { ok: false };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false };
  if (url.username || url.password) return { ok: false };
  if (!config.appOrigins.has(url.origin)) return { ok: false };
  return { ok: true, url: url.href };
};

export const INVALID_REDIRECT_URL = {
  error: 'redirect_url must be a page on this app',
};

type AppReturnUrlCheck = { ok: true; url: string | undefined } | { ok: false };

// A return_url / cancel_url from a mobile app (PPCP). Absent: ok with no URL. Present: it must be on
// PPCP_APP_RETURN_URLS, or an https page on one of this app's origins. Passed on exactly as received.
export const checkAppReturnUrl = (value: unknown): AppReturnUrlCheck => {
  if (value === undefined || value === null || value === '') return { ok: true, url: undefined };
  if (typeof value !== 'string' || value.length > MAX_URL_LENGTH) return { ok: false };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false };
  }
  if (url.username || url.password || FORBIDDEN_RETURN_URL_SCHEMES.has(url.protocol)) {
    return { ok: false };
  }
  const allowlist = config.ppcpAppReturnUrls;
  if (url.protocol === 'https:') {
    if (config.appOrigins.has(url.origin)) return { ok: true, url: value };
    const host = url.host.toLowerCase();
    const matches = allowlist.some(
      e => e.kind === 'https' && e.host === host && e.pathname === url.pathname
    );
    return matches ? { ok: true, url: value } : { ok: false };
  }
  const lower = value.toLowerCase();
  const matches = allowlist.some(e => e.kind === 'scheme' && lower.startsWith(e.prefix));
  return matches ? { ok: true, url: value } : { ok: false };
};

export const INVALID_APP_RETURN_URL = {
  error:
    "return_url and cancel_url must be one of the demo apps' registered return URLs or an https page on this app",
};
