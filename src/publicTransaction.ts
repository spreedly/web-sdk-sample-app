import { RequestHandler } from 'express';

// What the app sends back to a browser or mobile app about a Spreedly transaction. Core's
// transaction body carries the gateway token, the request IP, callback and redirect URLs and the
// payment method's full record. A caller who has those can drive Core's public offsite and 3DS
// routes directly, so every /api/v1 response passes its `transaction` through this allowlist.
// The pages read only these fields; the 3DS lifecycle needs just the token and fetches the rest
// from Core itself. Server code that needs other fields reads Core's body before it is sent.

const TRANSACTION_FIELDS = [
  'token',
  'state',
  'succeeded',
  'message',
  'transaction_type',
  'amount',
  'currency_code',
  'created_at',
  'updated_at',
  'gateway_type',
  'warning',
  // Offsite: where to send the buyer.
  'checkout_url',
  // 3DS: what the next step is. No keys or credentials.
  'required_action',
] as const;

// The saved-card list's display fields (SAVED_CARD_FIELDS in shared/utils.js), plus the type,
// storage state and email the result panels show.
const PAYMENT_METHOD_FIELDS = [
  'token',
  'payment_method_type',
  'storage_state',
  'card_type',
  'first_six_digits',
  'last_four_digits',
  'month',
  'year',
  'first_name',
  'last_name',
  'full_name',
  'email',
  'created_at',
] as const;

const GATEWAY_RESPONSE_FIELDS = [
  'success',
  'message',
  'error_code',
  'checkout_url',
] as const;

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const pick = (source: Json, fields: readonly string[]): Json => {
  const out: Json = {};
  for (const field of fields) {
    if (source[field] !== undefined) out[field] = source[field];
  }
  return out;
};

export const publicPaymentMethod = (
  paymentMethod: unknown
): Json | undefined =>
  isObject(paymentMethod)
    ? pick(paymentMethod, PAYMENT_METHOD_FIELDS)
    : undefined;

export const publicTransaction = (transaction: unknown): unknown => {
  if (!isObject(transaction)) return transaction;
  const out = pick(transaction, TRANSACTION_FIELDS);
  const paymentMethod = publicPaymentMethod(transaction.payment_method);
  if (paymentMethod) out.payment_method = paymentMethod;
  if (isObject(transaction.response)) {
    out.response = pick(transaction.response, GATEWAY_RESPONSE_FIELDS);
  }
  // Stripe APM confirms in the browser with the payment intent's client secret, which Stripe
  // issues for exactly that. Nothing else from the gateway-specific fields goes out.
  const stripe = isObject(transaction.gateway_specific_response_fields)
    ? transaction.gateway_specific_response_fields.stripe_payment_intents
    : undefined;
  if (isObject(stripe) && typeof stripe.client_secret === 'string') {
    out.gateway_specific_response_fields = {
      stripe_payment_intents: { client_secret: stripe.client_secret },
    };
  }
  return out;
};

// Rewrites any JSON body with a `transaction` (Core's own body, the app's wrapped bodies and Core
// error bodies all use that key) so only the allowlisted fields leave the app.
export const publicTransactionResponses: RequestHandler = (_req, res, next) => {
  const json = res.json.bind(res);
  res.json = (body?: unknown) => {
    if (isObject(body) && 'transaction' in body) {
      return json({
        ...body,
        transaction: publicTransaction(body.transaction),
      });
    }
    return json(body);
  };
  next();
};
