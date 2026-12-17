import { RequestHandler, Response } from 'express';
import { INVALID_TOKEN, isSpreedlyToken } from './coreClient';
import { visitorIdOf } from './visitorSession';

export interface OwnerStoreOptions {
  ttlMs: number;
  maxEntries: number;
  now?: () => number;
}

interface Entry<V> {
  owner: string;
  value: V;
  at: number;
}

// Keys owned by a visitor, each with a value. Entries expire after ttlMs. When full, the oldest entry
// goes, so recording never fails. The Map keeps insertion order, and record() re-inserts, so the
// first entry is always the oldest.
export class OwnerStore<V> {
  private readonly entries = new Map<string, Entry<V>>();
  private readonly now: () => number;

  constructor(private readonly options: OwnerStoreOptions) {
    this.now = options.now || Date.now;
  }

  record(key: string, owner: string, value: V): void {
    this.sweep();
    this.entries.delete(key);
    this.entries.set(key, { owner, value, at: this.now() });
    while (this.entries.size > this.options.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }

  // The value when `owner` recorded `key` and it hasn't expired. Unknown, expired and someone else's
  // keys all look the same: undefined.
  get(key: string, owner: string): V | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (this.isExpired(entry)) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.owner === owner ? entry.value : undefined;
  }

  get size(): number {
    return this.entries.size;
  }

  private isExpired(entry: Entry<V>): boolean {
    return this.now() - entry.at > this.options.ttlMs;
  }

  private sweep(): void {
    for (const [key, entry] of this.entries) {
      if (!this.isExpired(entry)) break;
      this.entries.delete(key);
    }
  }
}

export const OWNER_TTL_MS = 60 * 60 * 1000;
export const OWNER_MAX_ENTRIES = 50_000;

const transactions = new OwnerStore<true>({
  ttlMs: OWNER_TTL_MS,
  maxEntries: OWNER_MAX_ENTRIES,
});

// Records the caller as the owner of a transaction the app just created. Accepts Core's transaction
// object (or anything without a usable token, which it ignores).
export const recordOwnedTransaction = (
  res: Response,
  transaction: { token?: unknown } | null | undefined
): void => {
  const token = transaction?.token;
  if (isSpreedlyToken(token)) recordOwnedToken(res, token);
};

export const recordOwnedToken = (res: Response, token: string): void => {
  transactions.record(token, visitorIdOf(res), true);
};

export const ownsTransaction = (res: Response, token: string): boolean =>
  transactions.get(token, visitorIdOf(res)) === true;

// For routes that create a transaction: records the caller as the owner of the transaction in the
// JSON the route answers with ({ transaction: { token } }, as Core's body and the app's wrapped bodies
// both have). A failed purchase that Core still created is recorded too, so its creator can read it.
export const recordsCreatedTransaction: RequestHandler = (_req, res, next) => {
  const json = res.json.bind(res);
  res.json = (body?: unknown) => {
    const transaction = (
      body as { transaction?: { token?: unknown } } | null | undefined
    )?.transaction;
    recordOwnedTransaction(res, transaction);
    return json(body);
  };
  next();
};

// Route guard for routes with a transaction token in the URL. A malformed token is a 400 (as the
// handlers already answer); a well-formed one the caller didn't create is a 404.
export const requireOwnedTransaction =
  (param = 'transactionToken'): RequestHandler =>
  (req, res, next) => {
    const token = req.params[param];
    if (!isSpreedlyToken(token)) {
      res.status(400).json(INVALID_TOKEN);
      return;
    }
    if (!ownsTransaction(res, token)) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    next();
  };
