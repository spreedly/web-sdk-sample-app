import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { RequestHandler, Response } from 'express';

// Every visitor gets a random id, carried in a signed session value. The web pages get it as an
// HttpOnly cookie when they first load, so page scripts never see it and every same-origin API call
// carries it. The mobile examples can't keep cookies: they fetch the same value from
// POST /api/v1/session and send it back in the X-Visitor-Session header.
//
// The id is what transactions are scoped to (src/transactionOwners.ts), what /auth/params requires,
// and what per-visitor rate limits count. It is not a login: anyone can get a session by loading a page.

export const VISITOR_COOKIE = '__Host-sample_visitor';
export const VISITOR_HEADER = 'x-visitor-session';
export const SESSION_LIFETIME_MS = 12 * 60 * 60 * 1000;

const VERSION = 'v1';
const ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;
const ISSUED_AT_PATTERN = /^\d{1,12}$/;
// A session issued up to this far in the future (clock skew between dynos) is still accepted.
const ALLOWED_SKEW_MS = 60 * 1000;

interface VisitorLocals {
  visitorId?: string;
  // True when the request itself brought a valid session, not one issued on this response.
  sessionWasPresented?: boolean;
}

const sign = (payload: string, secret: string): string =>
  createHmac('sha256', secret).update(payload).digest('base64url');

export const newVisitorId = (): string => randomBytes(16).toString('base64url');

export const issueSessionValue = (
  visitorId: string,
  secret: string,
  now: number = Date.now()
): string => {
  const payload = `${VERSION}.${visitorId}.${Math.floor(now / 1000)}`;
  return `${payload}.${sign(payload, secret)}`;
};

export const verifySessionValue = (
  value: string | undefined,
  secret: string,
  now: number = Date.now()
): string | null => {
  if (!value || value.length > 200) return null;
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const [version, visitorId, issuedAt, signature] = parts as [
    string,
    string,
    string,
    string,
  ];
  if (
    version !== VERSION ||
    !ID_PATTERN.test(visitorId) ||
    !ISSUED_AT_PATTERN.test(issuedAt)
  ) {
    return null;
  }
  const expected = Buffer.from(
    sign(`${version}.${visitorId}.${issuedAt}`, secret)
  );
  const supplied = Buffer.from(signature);
  if (
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    return null;
  const issuedMs = Number(issuedAt) * 1000;
  if (issuedMs > now + ALLOWED_SKEW_MS || now - issuedMs > SESSION_LIFETIME_MS)
    return null;
  return visitorId;
};

export const readCookie = (
  header: string | undefined,
  name: string
): string | undefined => {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
};

const locals = (res: Response): VisitorLocals => res.locals as VisitorLocals;

export const visitorIdOf = (res: Response): string => {
  const id = locals(res).visitorId;
  if (!id) throw new Error('visitorSession middleware has not run');
  return id;
};

export const sessionWasPresented = (res: Response): boolean =>
  locals(res).sessionWasPresented === true;

export const requireVisitorSession: RequestHandler = (_req, res, next) => {
  if (!sessionWasPresented(res)) {
    res.set('Cache-Control', 'no-store').status(401).end();
    return;
  }
  next();
};

export const createSessionHandler =
  (secret: string): RequestHandler =>
  (_req, res) => {
    const visitorId = newVisitorId();
    res.set('Cache-Control', 'no-store').json({
      session: issueSessionValue(visitorId, secret),
      header: 'X-Visitor-Session',
      expiresIn: SESSION_LIFETIME_MS / 1000,
    });
  };

export const createVisitorSession =
  (secret: string): RequestHandler =>
  (req, res, next) => {
    const presented =
      verifySessionValue(req.get(VISITOR_HEADER), secret) ??
      verifySessionValue(
        readCookie(req.headers.cookie, VISITOR_COOKIE),
        secret
      );
    if (presented) {
      Object.assign(locals(res), {
        visitorId: presented,
        sessionWasPresented: true,
      });
      next();
      return;
    }
    const visitorId = newVisitorId();
    Object.assign(locals(res), { visitorId, sessionWasPresented: false });
    res.set('Cache-Control', 'private, no-store');
    res.cookie(VISITOR_COOKIE, issueSessionValue(visitorId, secret), {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_LIFETIME_MS,
    });
    next();
  };
