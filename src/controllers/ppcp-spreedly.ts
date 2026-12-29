import { AxiosError } from 'axios';
import { Request, Response } from 'express';
import config from '../config';
import {
  core,
  CoreRequestRefusedError,
  INVALID_TOKEN,
  isSpreedlyToken,
  sendCoreError,
} from '../coreClient';
import {
  checkAppReturnUrl,
  checkRedirectUrl,
  INVALID_APP_RETURN_URL,
  INVALID_REDIRECT_URL,
  serverCallbackUrl,
} from '../returnUrls';
import {
  OWNER_MAX_ENTRIES,
  OWNER_TTL_MS,
  OwnerStore,
  ownsTransaction,
  recordOwnedTransaction,
} from '../transactionOwners';
import { SESSION_LIFETIME_MS, visitorIdOf } from '../visitorSession';

// PPCP through Spreedly's `paypal_commerce_platform` gateway.

// Spreedly wants integer minor units; the SDK/PayPal side uses a decimal string.
const toMinorUnits = (amount: string | number): number =>
  Math.round(Number(amount) * 100);

// Core answered with an error status (for Confirm: transaction_complete, a mismatched
// setup_verification; for capture: a decline). Not a network failure and not the app refusing its
// own request.
const isCoreRejection = (error: unknown): error is AxiosError =>
  error instanceof AxiosError && !!error.response && error.response.status < 500;

// An OffsitePurchase is already paid when Spreedly finalizes it; only an OffsiteAuthorization
// needs capturing. A capture Core refuses comes back as its (failed) transaction where Core sent one.
const captureIfNeeded = async (authorization: {
  transaction_type?: string;
  token?: string;
}): Promise<Record<string, unknown>> => {
  if (authorization.transaction_type === 'OffsitePurchase') {
    return authorization as Record<string, unknown>;
  }
  try {
    const response = await core.post(
      `/v1/transactions/${encodeURIComponent(authorization.token || '')}/capture.json`,
      { transaction: {} }
    );
    return response.data?.transaction;
  } catch (error) {
    const refused = isCoreRejection(error)
      ? (error.response?.data as { transaction?: Record<string, unknown> } | undefined)?.transaction
      : undefined;
    if (refused) return refused;
    throw error;
  }
};

interface OrderEntry {
  transactionToken: string;
  // Created by a native SDK (sdk_session: true): the app approves in PayPal's sheet, so the backend
  // finalizes with Confirm. Web popup orders are finalized by Spreedly's redirect leg instead.
  sdkSession: boolean;
  // Set once the capture of an authorization succeeded, so a retried capture answers from it.
  captureToken?: string;
}

const orderToTransaction = new OwnerStore<OrderEntry>({
  ttlMs: OWNER_TTL_MS,
  maxEntries: OWNER_MAX_ENTRIES,
});

// Mobile vault without purchase: PayPal setup token id → Spreedly verification token.
const setupTokenToTransaction = new OwnerStore<string>({
  ttlMs: OWNER_TTL_MS,
  maxEntries: OWNER_MAX_ENTRIES,
});

const assertGatewayConfigured = (): void => {
  if (!config.ppcpGatewayToken) {
    throw new Error(
      'PPCP_GATEWAY_TOKEN_NEW environment variable is required (a Spreedly paypal_commerce_platform gateway)'
    );
  }
};

const handleError = (error: unknown, res: Response): void => {
  if (error instanceof CoreRequestRefusedError) {
    sendCoreError(error, res);
    return;
  }
  const apiError = error as AxiosError;
  res
    .status(apiError.response?.status || 500)
    .json(apiError.response?.data || { error: (error as Error).message });
};

const approvalSessionId = (checkoutUrl: string): string | undefined => {
  try {
    return new URL(checkoutUrl).searchParams.get('approval_session_id') || undefined;
  } catch {
    return undefined;
  }
};

const PPCP_RETURN_PAGE = '/ppcp/return/';

// Only paypal and venmo are distinct wallet types. Pay Later and PayPal Credit are funding
// sources on a PayPal account, so they transact as paypal.
const PAYMENT_METHOD_TYPES = ['paypal', 'venmo'] as const;
type SpreedlyWalletType = (typeof PAYMENT_METHOD_TYPES)[number];

// authorize holds the funds and needs a capture; purchase takes them when Spreedly finalizes.
const TRANSACTION_TYPES = ['authorize', 'purchase'] as const;
type SpreedlyTransactionType = (typeof TRANSACTION_TYPES)[number];

// The funding sources the native mobile SDKs send. PAYPAL, PAY_LATER and CREDIT are one PayPal flow
// (Core maps funding_source to payment_method_selected); VENMO is its own payment method type.
type FundingSource = 'PAYPAL' | 'PAY_LATER' | 'CREDIT' | 'VENMO';
const FUNDING_SOURCES: readonly FundingSource[] = ['PAYPAL', 'PAY_LATER', 'CREDIT', 'VENMO'];

// Trimmed and uppercased; anything outside the allowlist counts as absent.
export const fundingSource = (value: unknown): FundingSource | null => {
  if (typeof value !== 'string') return null;
  const upper = value.trim().toUpperCase();
  return (FUNDING_SOURCES as readonly string[]).includes(upper) ? (upper as FundingSource) : null;
};

// Return a literal, never the caller's value — transactionType goes into the Spreedly URL.
// intent (the mobile SDKs' Orders v2 name) wins over transaction_type (the web page's).
export const resolveTransactionType = (
  intent: unknown,
  requested: unknown
): SpreedlyTransactionType => {
  if (typeof intent === 'string') {
    const upper = intent.trim().toUpperCase();
    if (upper === 'CAPTURE') return 'purchase';
    if (upper === 'AUTHORIZE') return 'authorize';
  }
  return requested === 'purchase' ? 'purchase' : 'authorize';
};

// funding_source wins over payment_method_type (the web page's field).
export const resolvePaymentMethodType = (
  source: FundingSource | null,
  requested: unknown
): SpreedlyWalletType => {
  if (source) return source === 'VENMO' ? 'venmo' : 'paypal';
  return requested === 'venmo' ? 'venmo' : 'paypal';
};

// The PayPal-Client-Metadata-Id the mobile SDKs collect. A short opaque token or nothing: an invalid
// value is dropped without failing the order.
const CLIENT_METADATA_ID = /^[A-Za-z0-9_-]{1,64}$/;
export const clientMetadataId = (value: unknown): string | undefined =>
  typeof value === 'string' && CLIENT_METADATA_ID.test(value) ? value : undefined;

// The paypal_commerce_platform GSF block for purchase.json / authorize.json, or undefined for a plain
// web order. The vault field is merged with the SDK fields, never overwritten.
export const orderGatewaySpecificFields = (input: {
  sdkSession: boolean;
  fundingSource: FundingSource | null;
  clientMetadataId?: string | undefined;
  returnUrl?: string | undefined;
  cancelUrl?: string | undefined;
  storeInVault: boolean;
}): Record<string, unknown> | undefined => {
  const fields: Record<string, unknown> = {};
  if (input.sdkSession) fields.sdk_session = true;
  // Venmo is a payment method type, not a PayPal funding source: no funding_source GSF.
  if (input.fundingSource && input.fundingSource !== 'VENMO') {
    fields.funding_source = input.fundingSource;
  }
  if (input.clientMetadataId) fields.client_metadata_id = input.clientMetadataId;
  if (input.returnUrl) fields.return_url = input.returnUrl;
  if (input.cancelUrl) fields.cancel_url = input.cancelUrl;
  // Vault WITH purchase. ON_SUCCESS = only vault if the payment goes through.
  if (input.storeInVault) {
    fields.vault = { store_in_vault: 'ON_SUCCESS', usage_type: 'MERCHANT' };
  }
  return Object.keys(fields).length ? { paypal_commerce_platform: fields } : undefined;
};

// `refused: true` only when the transaction ended `failed`: Spreedly's state for a gateway that
// answered with a decline. `gateway_processing_failed` (gateway error or timeout), `pending` and
// anything else are not a definitive refusal, so the app keeps the order for reconciliation.
export const isRefused = (transaction: { state?: unknown } | null | undefined): boolean =>
  transaction?.state === 'failed';

const notPaidBody = (
  error: string,
  transaction: { state?: unknown; message?: unknown } | null | undefined
) => ({
  error,
  succeeded: false as const,
  refused: isRefused(transaction),
  state: transaction?.state,
  message: transaction?.message,
});

// PayPal order ids and setup token ids are letters and digits.
const isPayPalId = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9]{1,64}$/.test(value);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const readTransaction = async (token: string): Promise<any> =>
  (await core.get(`/v1/transactions/${encodeURIComponent(token)}.json`)).data?.transaction;

// Confirm a pending offsite transaction the native SDK approved (or the buyer cancelled), then
// re-read it. Core refuses Confirm on a transaction that already left `pending`
// (transaction_complete) — a concurrent retry got there first — so a rejection just means
// "read the state again".
const confirmAndReread = async (
  token: string,
  body: { state: 'Successful' | 'Cancelled'; setup_verification?: string }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> => {
  try {
    await core.post(`/v1/transactions/${encodeURIComponent(token)}/confirm.json`, body);
  } catch (error) {
    if (!isCoreRejection(error)) throw error;
  }
  return readTransaction(token);
};

// POST /api/v1/ppcp/spreedly/orders
// Creates the PayPal order through Spreedly and returns its id. The web SDK's createOrder() and the
// native PayPal / Venmo SDKs only need `id`.
export const createSpreedlyPPCPOrder = async (
  req: Request,
  res: Response
): Promise<void> => {
  const {
    amount = '10.00',
    currency_code = 'USD',
    redirect_url,
    // Vault WITH purchase: save the wallet as part of taking the payment. One offsite flow, not two.
    store_in_vault = false,
  } = req.body || {};
  const sdkSession = req.body?.sdk_session === true;
  const source = fundingSource(req.body?.funding_source);
  const paymentMethodType = resolvePaymentMethodType(source, req.body?.payment_method_type);
  const transactionType = resolveTransactionType(req.body?.intent, req.body?.transaction_type);
  // A caller (the web page or the mobile app) may name its own return page, but only on this app.
  // With sdk_session PayPal never sees it, but Spreedly still wants an https value.
  const redirect = checkRedirectUrl(redirect_url, PPCP_RETURN_PAGE);
  if (!redirect.ok) {
    res.status(400).json(INVALID_REDIRECT_URL);
    return;
  }
  // The app's own return URLs, as GSFs (never redirect_url). Venmo's SDK takes no URL config, so
  // for Venmo they are the only way back to the app and are required.
  const returnUrl = checkAppReturnUrl(req.body?.return_url);
  const cancelUrl = checkAppReturnUrl(req.body?.cancel_url);
  if (!returnUrl.ok || !cancelUrl.ok) {
    res.status(400).json(INVALID_APP_RETURN_URL);
    return;
  }
  const nativeVenmo = source === 'VENMO' || (sdkSession && paymentMethodType === 'venmo');
  if (nativeVenmo && (!returnUrl.url || !cancelUrl.url)) {
    res.status(400).json({ error: 'return_url and cancel_url are required for Venmo orders' });
    return;
  }
  // PayPal's Venmo mobile SDK is one-time checkout only. (Web Venmo can still vault.)
  if (nativeVenmo && store_in_vault) {
    res.status(400).json({
      error: 'Venmo orders from the mobile SDKs cannot be saved (store_in_vault)',
    });
    return;
  }
  try {
    assertGatewayConfigured();

    // The offsite transaction needs a payment method even though the buyer's wallet identity
    // only materializes at approval.
    const paymentMethodResponse = await core.post('/v1/payment_methods.json', {
      payment_method: { payment_method_type: paymentMethodType },
    });
    const paymentMethodToken =
      paymentMethodResponse.data?.transaction?.payment_method?.token ||
      paymentMethodResponse.data?.payment_method?.token;
    if (!paymentMethodToken) {
      res.status(502).json({ error: 'Spreedly did not return a payment method token' });
      return;
    }

    const gatewaySpecificFields = orderGatewaySpecificFields({
      sdkSession,
      fundingSource: source,
      clientMetadataId: clientMetadataId(req.body?.client_metadata_id),
      returnUrl: returnUrl.url,
      cancelUrl: cancelUrl.url,
      storeInVault: !!store_in_vault,
    });

    const transactionResponse = await core.post(
      `/v1/gateways/${config.ppcpGatewayToken}/${transactionType}.json`,
      {
        transaction: {
          payment_method_token: paymentMethodToken,
          amount: toMinorUnits(amount),
          currency_code,
          // Where Spreedly lands the buyer, with ?transaction_token= appended.
          redirect_url: redirect.url,
          // Spreedly posts state changes here, for web popup orders as well as native ones.
          callback_url: serverCallbackUrl(),
          // Without retain_on_success the payment method lands in storage_state 'used'.
          retain_on_success: true,
          ...(gatewaySpecificFields ? { gateway_specific_fields: gatewaySpecificFields } : {}),
        },
      }
    );

    const transaction = transactionResponse.data?.transaction;
    const orderId = transaction?.setup_verification;
    if (!orderId) {
      res.status(502).json({
        error: 'Spreedly did not return a PayPal order id (setup_verification)',
        state: transaction?.state,
        message: transaction?.message,
      });
      return;
    }

    orderToTransaction.record(orderId, visitorIdOf(res), {
      transactionToken: transaction.token,
      sdkSession,
    });
    recordOwnedTransaction(res, transaction);

    res.json({
      id: orderId,
      status: transaction.state,
      // For a mobile app to reconcile after process death.
      transaction_token: transaction.token,
      payment_method_type: paymentMethodType,
      transaction_type: transaction.transaction_type,
      checkout_url: transaction.response?.checkout_url,
    });
  } catch (error) {
    handleError(error, res);
  }
};

// POST /api/v1/ppcp/spreedly/orders/:orderId/capture
// Finalizes an approved order. 200 only means paid; 422 means not paid, with `refused` telling a
// definitive decline (true) from a state worth reconciling later (false).
//   - Native SDK order (sdk_session) still pending: Confirm (Successful, setup_verification = the
//     order id) runs the PayPal capture or authorize through Spreedly, then an authorization is
//     captured. Confirm only runs on a pending transaction, so a retried call is safe.
//   - Web popup order still pending: 409. Spreedly finalizes it on its redirect leg; confirming it
//     before the buyer approves would make PayPal reject the capture.
export const captureSpreedlyPPCPOrder = async (
  req: Request,
  res: Response
): Promise<void> => {
  const orderId = req.params.orderId || '';
  if (!/^[a-zA-Z0-9]+$/.test(orderId)) {
    res.status(400).json({ error: 'Invalid order id format' });
    return;
  }
  const entry = orderToTransaction.get(orderId, visitorIdOf(res));
  if (!entry) {
    res.status(404).json({ error: 'No Spreedly transaction for that order id' });
    return;
  }
  // One capture per order at a time: a concurrent retry waits for the first and gets its answer.
  const key = `${visitorIdOf(res)}:${orderId}`;
  let pending = capturesInFlight.get(key);
  if (!pending) {
    pending = runCapture(res, orderId, entry).finally(() => capturesInFlight.delete(key));
    capturesInFlight.set(key, pending);
  }
  try {
    const outcome = await pending;
    res.status(outcome.status).json(outcome.body);
  } catch (error) {
    handleError(error, res);
  }
};

interface CaptureOutcome {
  status: number;
  body: unknown;
}

const capturesInFlight = new Map<string, Promise<CaptureOutcome>>();

const paidBody = (
  orderId: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  authorization: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  transaction: any,
  saved: SpreedlyVaultedToken | null
) => ({
  id: orderId,
  savedPaymentMethod: savedPaymentMethodPayload(saved),
  status: transaction?.state,
  succeeded: true,
  message: transaction?.message,
  transaction_token: authorization?.token,
  capture_id: transaction?.gateway_transaction_id,
  payer: authorization?.gateway_specific_response_fields?.paypal_commerce_platform?.payer,
  transaction,
});

const runCapture = async (
  res: Response,
  orderId: string,
  entry: OrderEntry
): Promise<CaptureOutcome> => {
  // A retry after a successful capture of an authorization: answer from that capture.
  if (entry.captureToken) {
    const [authorization, capture] = await Promise.all([
      readTransaction(entry.transactionToken),
      readTransaction(entry.captureToken),
    ]);
    if (capture?.succeeded) {
      const saved = await recordVaultedWalletByToken(res, authorization?.payment_method?.token);
      return { status: 200, body: paidBody(orderId, authorization, capture, saved) };
    }
  }

  let authorization = await readTransaction(entry.transactionToken);
  if (entry.sdkSession && authorization?.state === 'pending') {
    authorization = await confirmAndReread(entry.transactionToken, {
      state: 'Successful',
      setup_verification: orderId,
    });
  }

  if (!authorization?.succeeded) {
    if (!entry.sdkSession) {
      return {
        status: 409,
        body: {
          error: 'The transaction has not been approved yet, so there is nothing to capture.',
          detail:
            'Complete the PayPal approval first (click a PPCP button and approve in the popup, ' +
            'or open the checkout_url). Spreedly finalizes the transaction on its own once the ' +
            'buyer approves; it then moves to state "succeeded".',
          state: authorization?.state,
          checkout_url: authorization?.response?.checkout_url,
        },
      };
    }
    return {
      status: 422,
      body: {
        ...notPaidBody(
          authorization?.state === 'pending'
            ? 'The order is not finalized yet'
            : 'The payment did not go through',
          authorization
        ),
        transaction_token: entry.transactionToken,
      },
    };
  }

  const transaction = await captureIfNeeded(authorization);
  if (!transaction?.succeeded) {
    return {
      status: 422,
      body: {
        ...notPaidBody('The capture did not go through', transaction),
        transaction_token: authorization.token,
      },
    };
  }
  if (typeof transaction.token === 'string' && transaction.token !== authorization.token) {
    entry.captureToken = transaction.token;
  }
  const savedByOrder = await recordVaultedWalletByToken(
    res,
    (authorization?.payment_method as { token?: string } | undefined)?.token
  );
  return { status: 200, body: paidBody(orderId, authorization, transaction, savedByOrder) };
};

// POST /api/v1/ppcp/spreedly/orders/:orderId/cancel
// The buyer backed out: the app's PayPal / Venmo sheet, or the web popup's onCancel. Confirms
// Cancelled while the order is still pending, native or web; otherwise answers with the state it
// is in and changes nothing. Call it only when PayPal reports a cancel: a web order the buyer has
// approved stays pending until Spreedly's redirect leg finalizes it.
export const cancelSpreedlyPPCPOrder = async (req: Request, res: Response): Promise<void> => {
  const orderId = req.params.orderId || '';
  if (!/^[a-zA-Z0-9]+$/.test(orderId)) {
    res.status(400).json({ error: 'Invalid order id format' });
    return;
  }
  const entry = orderToTransaction.get(orderId, visitorIdOf(res));
  if (!entry) {
    res.status(404).json({ error: 'No Spreedly transaction for that order id' });
    return;
  }
  try {
    let transaction = await readTransaction(entry.transactionToken);
    let cancelled = false;
    if (transaction?.state === 'pending') {
      transaction = await confirmAndReread(entry.transactionToken, { state: 'Cancelled' });
      cancelled = transaction?.state !== 'pending' && !transaction?.succeeded;
    }
    res.json({
      id: orderId,
      cancelled,
      state: transaction?.state,
      transaction_token: entry.transactionToken,
    });
  } catch (error) {
    handleError(error, res);
  }
};

// POST /api/v1/ppcp/spreedly/transactions/:transactionToken/capture
// Captures by Spreedly transaction token, for the redirect flow — the buyer navigates away, so
// ?transaction_token= on the return URL is the only handle the landing page has. Check that token
// against your own order record before capturing.
export const captureSpreedlyPPCPByTransaction = async (
  req: Request,
  res: Response
): Promise<void> => {
  const transactionToken = req.params.transactionToken || '';
  if (!/^[a-zA-Z0-9]+$/.test(transactionToken)) {
    res.status(400).json({ error: 'Invalid transaction token format' });
    return;
  }
  try {
    const current = await core.get(`/v1/transactions/${transactionToken}.json`);
    const authorization = current.data?.transaction;

    if (!authorization?.succeeded) {
      res.status(409).json({
        error: 'The transaction is not in a succeeded state, so there is nothing to capture.',
        state: authorization?.state,
        message: authorization?.message,
      });
      return;
    }

    const capture = (await captureIfNeeded(authorization)) as Record<string, string | undefined>;
    if (!capture?.succeeded) {
      res.status(422).json({
        ...notPaidBody('The capture did not go through', capture),
        authorizationToken: transactionToken,
      });
      return;
    }
    const savedByTransaction = await recordVaultedWalletByToken(
      res,
      (authorization?.payment_method as { token?: string } | undefined)?.token
    );
    const paypal = authorization.gateway_specific_response_fields?.paypal_commerce_platform || {};
    res.json({
      status: capture?.state,
      succeeded: capture?.succeeded,
      message: capture?.message,
      amount: capture?.amount,
      currency_code: capture?.currency_code,
      transactionType: authorization.transaction_type,
      authorizationToken: transactionToken,
      captureToken: capture?.token,
      paypalOrderId: authorization.setup_verification,
      paypalAuthorizationId: authorization.gateway_transaction_id,
      paypalCaptureId: capture?.gateway_transaction_id,
      payer: paypal.payer,
      savedPaymentMethod: savedPaymentMethodPayload(savedByTransaction),
    });
  } catch (error) {
    handleError(error, res);
  }
};

// GET /api/v1/ppcp/spreedly/orders/:orderId
export const getSpreedlyPPCPTransaction = async (
  req: Request,
  res: Response
): Promise<void> => {
  const entry = orderToTransaction.get(req.params.orderId || '', visitorIdOf(res));
  if (!entry) {
    res.status(404).json({ error: 'No Spreedly transaction for that order id' });
    return;
  }
  try {
    const response = await core.get(
      `/v1/transactions/${encodeURIComponent(entry.transactionToken)}.json`
    );
    res.json(response.data);
  } catch (error) {
    handleError(error, res);
  }
};

// ── Vault / recurring via Spreedly ────────────────────────────────────────────
// A vaulted wallet keeps payment_method_type 'paypal' and gains reference 'vault#<id>'. Charging
// it uses the Spreedly payment method token, not the vault id — Spreedly resolves that itself.
interface SpreedlyVaultedToken {
  // The handle clients list, charge and delete by. Never reused, so a stale ref can't reach
  // another wallet after the list changes. A number, so existing clients keep working.
  ref: number;
  paymentMethodToken: string;
  createdAt: string;
  label?: string;
  details?: Record<string, string>;
}
const vaultedTokensByVisitor = new OwnerStore<SpreedlyVaultedToken[]>({
  ttlMs: SESSION_LIFETIME_MS,
  maxEntries: 10_000,
});

let nextVaultedRef = 1;

// The saved wallet behind a ref from the list, or undefined.
const vaultedTokenByRef = (res: Response, ref: unknown): SpreedlyVaultedToken | undefined => {
  const wanted = typeof ref === 'string' && /^\d{1,15}$/.test(ref) ? Number(ref) : ref;
  if (!Number.isSafeInteger(wanted)) return undefined;
  return vaultedTokensOf(res).find(t => t.ref === wanted);
};

const vaultedTokensOf = (res: Response): SpreedlyVaultedToken[] => {
  const visitorId = visitorIdOf(res);
  const tokens = vaultedTokensByVisitor.get(visitorId, visitorId) || [];
  vaultedTokensByVisitor.record(visitorId, visitorId, tokens);
  return tokens;
};

// A wallet counts as vaulted only once Spreedly gives it a `vault#…` reference.
const recordVaultedWallet = (
  res: Response,
  paymentMethod: SpreedlyPaymentMethod | undefined
): SpreedlyVaultedToken | null => {
  const spreedlyVaultedTokens = vaultedTokensOf(res);
  const reference = paymentMethod?.reference;
  if (!paymentMethod?.token || !reference || !reference.startsWith('vault#')) return null;
  const already = spreedlyVaultedTokens.find(t => t.paymentMethodToken === paymentMethod.token);
  if (already) return already;
  const saved: SpreedlyVaultedToken = {
    ref: nextVaultedRef++,
    paymentMethodToken: paymentMethod.token,
    createdAt: new Date().toISOString(),
    ...(paymentMethod.email ? { label: paymentMethod.email } : {}),
    details: {
      reference,
      payment_method_type: paymentMethod.payment_method_type || '',
      storage_state: paymentMethod.storage_state || '',
    },
  };
  spreedlyVaultedTokens.unshift(saved);
  return saved;
};

// The `payment_method` inside a transaction response is a snapshot from when the transaction was
// CREATED — before approval — so its `reference` is still null. Re-read the payment method.
const recordVaultedWalletByToken = async (
  res: Response,
  paymentMethodToken: string | undefined
): Promise<SpreedlyVaultedToken | null> => {
  if (!paymentMethodToken) return null;
  try {
    const response = await core.get(`/v1/payment_methods/${encodeURIComponent(paymentMethodToken)}.json`);
    return recordVaultedWallet(res, response.data?.payment_method);
  } catch {
    return null;
  }
};

const savedPaymentMethodPayload = (saved: SpreedlyVaultedToken | null) =>
  saved
    ? {
        label: saved.label || 'PayPal account',
        reference: saved.details?.reference,
        payment_method_type: saved.details?.payment_method_type,
        storage_state: saved.details?.storage_state,
      }
    : null;

interface SpreedlyPaymentMethod {
  token?: string;
  reference?: string;
  email?: string;
  payment_method_type?: string;
  storage_state?: string;
}

// Vault without a purchase.
// Web: answers with checkout_url / approval_session_id for Spreedly's redirect flow.
// Native SDK (sdk_session: true): answers with setupToken for the SDK's vault(...) call.
export const createSpreedlyPPCPVaultSetup = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { redirect_url } = req.body || {};
  const sdkSession = req.body?.sdk_session === true;
  const redirect = checkRedirectUrl(redirect_url, PPCP_RETURN_PAGE);
  if (!redirect.ok) {
    res.status(400).json(INVALID_REDIRECT_URL);
    return;
  }
  const returnUrl = checkAppReturnUrl(req.body?.return_url);
  const cancelUrl = checkAppReturnUrl(req.body?.cancel_url);
  if (!returnUrl.ok || !cancelUrl.ok) {
    res.status(400).json(INVALID_APP_RETURN_URL);
    return;
  }
  try {
    assertGatewayConfigured();

    const pmResponse = await core.post('/v1/payment_methods.json', {
      payment_method: { payment_method_type: 'paypal', retained: true },
    });
  
    const paymentMethodToken =
      pmResponse.data?.transaction?.payment_method?.token ||
      pmResponse.data?.payment_method?.token;
    if (!paymentMethodToken) {
      res.status(502).json({ error: 'Spreedly did not return a payment method token' });
      return;
    }

    const verifyResponse = await core.post(
      `/v1/gateways/${config.ppcpGatewayToken}/verify.json`,
      {
        transaction: {
          payment_method_token: paymentMethodToken,
          redirect_url: redirect.url,
          callback_url: serverCallbackUrl(),
          retain_on_success: true,
          gateway_specific_fields: {
            paypal_commerce_platform: {
              application_context: {
                brand_name: 'Spreedly PPCP Demo',
                shipping_preference: 'NO_SHIPPING',
                user_action: 'CONTINUE',
              },
              // Needs Core C1: with sdk_session Core leaves its own https URLs off the setup token
              // and uses the app's, when given.
              ...(sdkSession ? { sdk_session: true } : {}),
              ...(returnUrl.url ? { return_url: returnUrl.url } : {}),
              ...(cancelUrl.url ? { cancel_url: cancelUrl.url } : {}),
            },
          },
        },
      }
    );
    const transaction = verifyResponse.data?.transaction;

    if (sdkSession) {
      const setupToken = transaction?.setup_verification;
      if (!isPayPalId(setupToken) || !transaction?.token) {
        res.status(502).json({
          error: 'Spreedly did not return a PayPal setup token (setup_verification)',
          state: transaction?.state,
          message: transaction?.message,
        });
        return;
      }
      setupTokenToTransaction.record(setupToken, visitorIdOf(res), transaction.token);
      recordOwnedTransaction(res, transaction);
      res.json({ setupToken, transaction_token: transaction.token, state: transaction.state });
      return;
    }

    const checkoutUrl = transaction?.checkout_url || transaction?.response?.checkout_url;
    if (!checkoutUrl) {
      res.status(502).json({ error: 'Spreedly did not return a checkout_url', transaction });
      return;
    }

    recordOwnedTransaction(res, transaction);
    res.json({
      // PayPal's SDK save session takes this where it documents a Vault v3 setup token
      approval_session_id: approvalSessionId(checkoutUrl),
      checkout_url: checkoutUrl,
      transaction_token: transaction.token,
      state: transaction.state,
      transaction_type: transaction.transaction_type,
      payment_method_token: paymentMethodToken,
    });
  } catch (error) {
    handleError(error, res);
  }
};

// POST /api/v1/ppcp/spreedly/vault/complete
// body: { transactionToken } (web) or { vaultSetupToken } (native SDK)
// Web: records a verification the buyer already approved. Spreedly finalizes on its own redirect leg
// before landing the buyer, so the wallet is vaulted by the time this runs.
export const completeSpreedlyPPCPVaultSetup = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (req.body?.vaultSetupToken !== undefined) {
    await completeSpreedlyPPCPVaultSetupForSdk(res, req.body.vaultSetupToken);
    return;
  }
  const transactionToken = req.body?.transactionToken;
  if (!transactionToken) {
    res.status(400).json({ error: 'transactionToken or vaultSetupToken is required' });
    return;
  }
  if (!isSpreedlyToken(transactionToken)) {
    res.status(400).json(INVALID_TOKEN);
    return;
  }
  if (!ownsTransaction(res, transactionToken)) {
    res.status(404).json({ error: 'Not found' });
    return;
  }

  try {
    const after = await core.get(`/v1/transactions/${encodeURIComponent(transactionToken)}.json`);
    const transaction = after.data?.transaction;
    if (!transaction?.succeeded || !transaction.payment_method?.token) {
      res.status(502).json({
        error: 'Verification did not succeed',
        state: transaction?.state,
        message: transaction?.message,
      });
      return;
    }

    const saved = await recordVaultedWalletByToken(res, transaction.payment_method.token);
    if (!saved) {
      res.status(502).json({
        error: 'Verification succeeded but the payment method has no vault reference',
      });
      return;
    }

    res.json({ status: 'SUCCESS', ...savedPaymentMethodPayload(saved) });
  } catch (error) {
    handleError(error, res);
  }
};

// Native SDK: the app's vault sheet approved the setup token. Confirm the verification, then record
// the vault#… reference. Same 422 refused / not-refused split as capture.
const completeSpreedlyPPCPVaultSetupForSdk = async (
  res: Response,
  vaultSetupToken: unknown
): Promise<void> => {
  if (!isPayPalId(vaultSetupToken)) {
    res.status(400).json({ error: 'Invalid vaultSetupToken format' });
    return;
  }
  const transactionToken = setupTokenToTransaction.get(vaultSetupToken, visitorIdOf(res));
  if (!transactionToken) {
    res.status(404).json({ error: 'No Spreedly verification for that setup token' });
    return;
  }
  try {
    let transaction = await readTransaction(transactionToken);
    if (transaction?.state === 'pending') {
      transaction = await confirmAndReread(transactionToken, {
        state: 'Successful',
        setup_verification: vaultSetupToken,
      });
    }
    if (!transaction?.succeeded || !transaction.payment_method?.token) {
      res.status(422).json({
        ...notPaidBody('Verification did not succeed', transaction),
        transaction_token: transactionToken,
      });
      return;
    }
    const saved = await recordVaultedWalletByToken(res, transaction.payment_method.token);
    if (!saved) {
      res.status(422).json({
        error: 'Verification succeeded but the payment method has no vault reference yet',
        succeeded: false,
        refused: false,
        state: transaction.state,
        transaction_token: transactionToken,
      });
      return;
    }
    res.json({
      status: 'SUCCESS',
      transaction_token: transactionToken,
      ...savedPaymentMethodPayload(saved),
    });
  } catch (error) {
    handleError(error, res);
  }
};

// GET /api/v1/ppcp/spreedly/transactions/:transactionToken
// Lets a return page tell a payment to capture from a verification to record.
export const getSpreedlyPPCPTransactionByToken = async (
  req: Request,
  res: Response
): Promise<void> => {
  const transactionToken = req.params.transactionToken;
  if (!transactionToken) {
    res.status(400).json({ error: 'transactionToken is required' });
    return;
  }
  if (!isSpreedlyToken(transactionToken)) {
    res.status(400).json(INVALID_TOKEN);
    return;
  }
  try {
    const response = await core.get(`/v1/transactions/${encodeURIComponent(transactionToken)}.json`);
    const transaction = response.data?.transaction;
    res.json({
      token: transaction?.token,
      transaction_type: transaction?.transaction_type,
      state: transaction?.state,
      succeeded: transaction?.succeeded,
      message: transaction?.message,
      payment_method_type: transaction?.payment_method?.payment_method_type,
      // Not payment_method.reference — that is a pre-approval snapshot, always null here.
      vault_reference: transaction?.gateway_transaction_id,
    });
  } catch (error) {
    handleError(error, res);
  }
};

// saved methods list.
export const listSpreedlyPPCPVaultTokens = async (_req: Request, res: Response): Promise<void> => {
  res.json({
    tokens: vaultedTokensOf(res).map(t => ({
      ref: t.ref,
      createdAt: t.createdAt,
      label: t.label || 'PayPal account',
      details: t.details || {},
    })),
  });
};

// DELETE /api/v1/ppcp/spreedly/vault/tokens/:ref
// Forgets a saved wallet from the demo list only. The payment method stays retained in Spreedly
// and vaulted at PayPal — redact it in Spreedly if it should be unusable too.
export const deleteSpreedlyPPCPVaultToken = (req: Request, res: Response): void => {
  const spreedlyVaultedTokens = vaultedTokensOf(res);
  const target = vaultedTokenByRef(res, req.params.ref);
  const index = target ? spreedlyVaultedTokens.indexOf(target) : -1;
  const removed = index >= 0 ? spreedlyVaultedTokens.splice(index, 1)[0] : undefined;
  if (!removed) {
    res.status(404).json({ error: 'No saved payment method for that ref' });
    return;
  }
  res.json({
    removed: {
      label: removed.label || 'PayPal account',
      reference: removed.details?.reference,
    },
  });
};

// Charge a saved method through Spreedly. initiator 'CUSTOMER' = buyer present
// 'MERCHANT' (default) = buyer absent (recurring MIT).
export const chargeSpreedlyPPCPVaultToken = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { ref, amount = '10.00', currency_code = 'USD', initiator = 'MERCHANT' } = req.body || {};
  const token = vaultedTokenByRef(res, ref);
  if (!token) {
    res.status(404).json({ error: 'No saved payment method for that ref' });
    return;
  }
  const buyerPresent = initiator === 'CUSTOMER';
  try {
    assertGatewayConfigured();
    const response = await core.post(
      `/v1/gateways/${config.ppcpGatewayToken}/purchase.json`,
      {
        transaction: {
          payment_method_token: token.paymentMethodToken,
          amount: toMinorUnits(amount),
          currency_code,
          stored_credential_initiator: buyerPresent ? 'cardholder' : 'merchant',
          stored_credential_reason_type: buyerPresent ? 'unscheduled' : 'recurring',
        },
      }
    );
    const transaction = response.data?.transaction;
    recordOwnedTransaction(res, transaction);
    res.json({
      id: transaction?.token,
      status: transaction?.state,
      succeeded: !!transaction?.succeeded,
      message: transaction?.message,
      amount: transaction?.amount,
      currency_code: transaction?.currency_code,
      initiator: buyerPresent ? 'CUSTOMER' : 'MERCHANT',
      scenario: buyerPresent ? 'one-click (buyer present)' : 'recurring MIT (buyer not present)',
      gatewayTransactionId: transaction?.gateway_transaction_id,
      storedCredentialInitiator: transaction?.stored_credential_initiator,
      storedCredentialReasonType: transaction?.stored_credential_reason_type,
    });
  } catch (error) {
    handleError(error, res);
  }
};
