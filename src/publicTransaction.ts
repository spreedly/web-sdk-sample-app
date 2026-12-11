import { RequestHandler } from 'express';

// What the app sends back to a browser or mobile app about a Spreedly transaction. Core's
// transaction body carries the gateway token, the request IP, callback and redirect URLs and the
// payment method's full record. A caller who has those can drive Core's public offsite and 3DS
// routes directly, so every /api/v1 response passes its `transaction` through this allowlist.
// The pages read only these fields, plus the ones the SDK's 3DS lifecycle needs when a page passes
// a transaction to event.finalize(). Server code that needs other fields reads Core's body before
// it is sent.

const TRANSACTION_FIELDS = [
  'token',
  'state',
  'succeeded',
  'message',
  'error_code',
  'transaction_type',
  'amount',
  'currency_code',
  'created_at',
  'updated_at',
  'gateway_type',
  'warning',
  'test',
  // Offsite: where to send the buyer.
  'checkout_url',
  'checkout_form',
  // 3DS: the SDK's TransactionStatus (checkout-web-sdk packages/core/src/three-ds/types.ts).
  // Forms and URLs the browser renders for the buyer; no gateway keys or credentials.
  'required_action',
  'three_ds_version',
  'three_ds_context',
  'context',
  'device_fingerprint_form',
  'device_fingerprint_form_embed_url',
  'challenge_form',
  'challenge_form_embed_url',
  'challenge_url',
  'managed_order_token',
  'sca_provider_type',
] as const;

// Display fields of the buyer's own payment method: the saved-card list (SAVED_CARD_FIELDS in
// shared/utils.js), Core's masked bank account fields, and the billing details the buyer entered,
// which the e2e suite checks the SDK passed through. Never the fingerprint, full card or bank
// numbers (Core masks account_number and routing_number), metadata or shipping details.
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
  // ACH
  'bank_name',
  'account_type',
  'account_holder_type',
  'account_number',
  'routing_number',
  'account_number_display_digits',
  'routing_number_display_digits',
  // Billing details
  'phone_number',
  'address1',
  'address2',
  'city',
  'state',
  'zip',
  'country',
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
