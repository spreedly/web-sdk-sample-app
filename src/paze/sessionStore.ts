import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import type { PazeAccessToken, PazeTokenHolder } from './pazeClient';

// One record per Paze checkout, keyed by sessionId. The sample backend has no database, so the
// records live in memory, as the PayPal demo's do: a restart loses them. The Paze calls still work
// after a restart, because clientContext is derived from sessionId and a lost access token is
// minted again; only the duplicate-complete check and the stored payment method token are lost.
// Merchants keep this in their order store, with the access token encrypted and never logged.

export type PazeSessionStatus =
  | 'CREATED'
  | 'REVIEWED'
  | 'COMPLETING'
  | 'COMPLETED'
  | 'FAILED';

export type PazeTransactionType = 'PURCHASE' | 'CARD_ON_FILE' | 'BOTH';

export interface TransactionValue {
  transactionCurrency: string;
  transactionAmount: string;
}

export interface CompleteResult {
  sessionId: string;
  paymentMethodToken: string;
  paymentCardNetwork?: string;
  lastFour?: string;
  consumer?: { fullName?: string; emailAddress?: string };
  billingAddress?: Record<string, string>;
  shippingAddress?: Record<string, string>;
  merchantReference?: string;
}

// What a retried complete needs to finish the Spreedly step without calling Paze again.
// securedPayload is encrypted while it waits.
export interface PendingPaymentMethod {
  encryptedSecuredPayload: Buffer;
  payloadId?: string | undefined;
  // The first complete's retained choice, so a retry creates the same payment method.
  retained: boolean;
  display: Omit<CompleteResult, 'paymentMethodToken' | 'sessionId'>;
}

// The checkout's Paze access token, encrypted, from create until Paze has answered complete.
export interface HeldAccessToken {
  encrypted: Buffer;
  expiresAt?: number | undefined;
}

export interface PazeSessionRecord {
  sessionId: string;
  // SHA-256 of the caller's app session, so review and complete only work for the creator.
  callerKey: string;
  environment: string;
  transactionType: PazeTransactionType;
  transactionValue?: TransactionValue | undefined;
  billingPreference: string;
  // The shipping address from sessions/review, used when complete's response has none.
  reviewShippingAddress?: Record<string, string> | undefined;
  status: PazeSessionStatus;
  accessToken?: HeldAccessToken | undefined;
  pending?: PendingPaymentMethod | undefined;
  result?: CompleteResult;
  createdAt: number;
  updatedAt: number;
}

export interface SessionStoreOptions {
  ttlMs: number;
  maxSessions: number;
  now?: () => number;
}

export class SessionStoreFullError extends Error {
  constructor() {
    super('Too many open Paze sessions');
    this.name = 'SessionStoreFullError';
  }
}

export class PazeSessionStore {
  private readonly records = new Map<string, PazeSessionRecord>();
  private readonly locks = new Map<string, Promise<unknown>>();
  // Encrypts the access token and a securedPayload waiting for a Spreedly retry. A process-local
  // key is enough: the records themselves don't outlive the process.
  private readonly key = randomBytes(32);
  private readonly now: () => number;

  constructor(private readonly options: SessionStoreOptions) {
    this.now = options.now || Date.now;
  }

  create(
    record: Omit<PazeSessionRecord, 'status' | 'createdAt' | 'updatedAt'>
  ): PazeSessionRecord {
    this.sweep();
    if (this.records.size >= this.options.maxSessions) {
      throw new SessionStoreFullError();
    }
    const at = this.now();
    const created: PazeSessionRecord = {
      ...record,
      status: 'CREATED',
      createdAt: at,
      updatedAt: at,
    };
    this.records.set(record.sessionId, created);
    return created;
  }

  // An unknown id, an expired record and another caller's record all look the same: undefined.
  get(sessionId: string, callerKey: string): PazeSessionRecord | undefined {
    const record = this.records.get(sessionId);
    if (!record) return undefined;
    if (this.isExpired(record)) {
      this.delete(sessionId);
      return undefined;
    }
    return record.callerKey === callerKey ? record : undefined;
  }

  update(record: PazeSessionRecord, changes: Partial<PazeSessionRecord>): void {
    Object.assign(record, changes, { updatedAt: this.now() });
    // Once Paze has answered complete, or the session has ended, the token has no further use.
    if (!this.needsToken(record)) record.accessToken = undefined;
  }

  // The record's access token for PazeClient.callSession. Nothing is kept once the session no
  // longer calls Paze.
  tokenHolder(record: PazeSessionRecord): PazeTokenHolder {
    return {
      get: (): PazeAccessToken | undefined => {
        const held = record.accessToken;
        if (!held || !this.needsToken(record)) return undefined;
        return {
          value: this.decrypt(held.encrypted),
          ...(held.expiresAt !== undefined && { expiresAt: held.expiresAt }),
        };
      },
      set: (token: PazeAccessToken): void => {
        if (!this.needsToken(record)) return;
        record.accessToken = {
          encrypted: this.encrypt(token.value),
          ...(token.expiresAt !== undefined && { expiresAt: token.expiresAt }),
        };
      },
    };
  }

  private needsToken(record: PazeSessionRecord): boolean {
    return (
      record.status !== 'COMPLETED' &&
      record.status !== 'FAILED' &&
      record.pending === undefined
    );
  }

  // Runs `task` after any earlier task for the same session, so two completes never overlap.
  async withLock<T>(sessionId: string, task: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(sessionId) || Promise.resolve();
    const run = previous.catch(() => undefined).then(task);
    this.locks.set(sessionId, run);
    try {
      return await run;
    } finally {
      if (this.locks.get(sessionId) === run) this.locks.delete(sessionId);
    }
  }

  encrypt(value: string): Buffer {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]);
  }

  decrypt(encrypted: Buffer): string {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key,
      encrypted.subarray(0, 12)
    );
    decipher.setAuthTag(encrypted.subarray(12, 28));
    return Buffer.concat([
      decipher.update(encrypted.subarray(28)),
      decipher.final(),
    ]).toString('utf8');
  }

  // Expired records go when they're next touched and on every create.
  sweep(): number {
    let expired = 0;
    for (const [sessionId, record] of this.records) {
      if (this.isExpired(record)) {
        this.delete(sessionId);
        expired++;
      }
    }
    return expired;
  }

  get size(): number {
    return this.records.size;
  }

  private isExpired(record: PazeSessionRecord): boolean {
    return this.now() - record.createdAt > this.options.ttlMs;
  }

  private delete(sessionId: string): void {
    const record = this.records.get(sessionId);
    if (record?.status === 'COMPLETING') {
      console.warn(
        JSON.stringify({
          event: 'paze_session_expired_completing',
          sessionId,
        })
      );
    }
    this.records.delete(sessionId);
  }
}
