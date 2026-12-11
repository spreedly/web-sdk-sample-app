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
import { checkRedirectUrl, INVALID_REDIRECT_URL, serverCallbackUrl } from '../returnUrls';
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

// An OffsitePurchase is already paid when Spreedly finalizes it; only an OffsiteAuthorization
// needs capturing.
const captureIfNeeded = async (authorization: {
  transaction_type?: string;
  token?: string;
}): Promise<Record<string, unknown>> => {
  if (authorization.transaction_type === 'OffsitePurchase') {
    return authorization as Record<string, unknown>;
  }
  const response = await core.post(`/v1/transactions/${authorization.token}/capture.json`, {
    transaction: {},
  });
  return response.data?.transaction;
};

const orderToTransaction = new OwnerStore<string>({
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

// Return a literal, never the caller's value — transactionType goes into the Spreedly URL.
const resolveTransactionType = (requested: unknown): SpreedlyTransactionType =>
  requested === 'purchase' ? 'purchase' : 'authorize';

const resolvePaymentMethodType = (requested: unknown): SpreedlyWalletType =>
  requested === 'venmo' ? 'venmo' : 'paypal';

// POST /api/v1/ppcp/spreedly/orders
// Creates the PayPal order through Spreedly and returns its id for the SDK's createOrder().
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
  const paymentMethodType = resolvePaymentMethodType(req.body?.payment_method_type);
  const transactionType = resolveTransactionType(req.body?.transaction_type);
  // A caller (the web page or the mobile app) may name its own return page, but only on this app.
  const redirect = checkRedirectUrl(redirect_url, PPCP_RETURN_PAGE);
  if (!redirect.ok) {
    res.status(400).json(INVALID_REDIRECT_URL);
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

    const transactionResponse = await core.post(
      `/v1/gateways/${config.ppcpGatewayToken}/${transactionType}.json`,
      {
        transaction: {
          payment_method_token: paymentMethodToken,
          amount: toMinorUnits(amount),
          currency_code,
          // Where Spreedly lands the buyer, with ?transaction_token= appended.
          redirect_url: redirect.url,
          // Without retain_on_success the payment method lands in storage_state 'used'.
          retain_on_success: true,
          // Vault WITH purchase. ON_SUCCESS = only vault if the payment goes through.
          ...(store_in_vault
            ? {
                gateway_specific_fields: {
                  paypal_commerce_platform: {
                    vault: { store_in_vault: 'ON_SUCCESS', usage_type: 'MERCHANT' },
                  },
                },
              }
            : {}),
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

    orderToTransaction.record(orderId, visitorIdOf(res), transaction.token);
    recordOwnedTransaction(res, transaction);

    res.json({
      id: orderId,
      status: transaction.state,
      payment_method_type: paymentMethodType,
      transaction_type: transaction.transaction_type,
      checkout_url: transaction.response?.checkout_url,
    });
  } catch (error) {
    handleError(error, res);
  }
};

// POST /api/v1/ppcp/spreedly/orders/:orderId/capture
// Captures the authorization Spreedly built when the buyer approved in the popup.
export const captureSpreedlyPPCPOrder = async (
  req: Request,
  res: Response
): Promise<void> => {
  const orderId = req.params.orderId || '';
  if (!/^[a-zA-Z0-9]+$/.test(orderId)) {
    res.status(400).json({ error: 'Invalid order id format' });
    return;
  }
  const transactionToken = orderToTransaction.get(orderId, visitorIdOf(res));
  if (!transactionToken) {
    res.status(404).json({ error: 'No Spreedly transaction for that order id' });
    return;
  }
  try {
    const current = await core.get(`/v1/transactions/${transactionToken}.json`);
    const authorization = current.data?.transaction;
    if (!authorization?.succeeded) {
      res.status(409).json({
        error: 'The transaction has not been approved yet, so there is nothing to capture.',
        detail:
          'Complete the PayPal approval first (click a PPCP button and approve in the popup, ' +
          'or open the checkout_url). Spreedly finalizes the transaction on its own once the ' +
          'buyer approves; it then moves to state "succeeded".',
        state: authorization?.state,
        checkout_url: authorization?.response?.checkout_url,
      });
      return;
    }

    const transaction = await captureIfNeeded(authorization);
    const savedByOrder = await recordVaultedWalletByToken(
      res,
      (authorization?.payment_method as { token?: string } | undefined)?.token
    );
    res.json({
      id: orderId,
      savedPaymentMethod: savedPaymentMethodPayload(savedByOrder),
      status: transaction?.state,
      succeeded: transaction?.succeeded,
      message: transaction?.message,
      transaction,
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
  const transactionToken = orderToTransaction.get(req.params.orderId || '', visitorIdOf(res));
  if (!transactionToken) {
    res.status(404).json({ error: 'No Spreedly transaction for that order id' });
    return;
  }
  try {
    const response = await core.get(`/v1/transactions/${transactionToken}.json`);
    res.json(response.data);
  } catch (error) {
    handleError(error, res);
  }
};

// ── Vault / recurring via Spreedly ────────────────────────────────────────────
// A vaulted wallet keeps payment_method_type 'paypal' and gains reference 'vault#<id>'. Charging
// it uses the Spreedly payment method token, not the vault id — Spreedly resolves that itself.
interface SpreedlyVaultedToken {
  paymentMethodToken: string;
  createdAt: string;
  label?: string;
  details?: Record<string, string>;
}
const vaultedTokensByVisitor = new OwnerStore<SpreedlyVaultedToken[]>({
  ttlMs: SESSION_LIFETIME_MS,
  maxEntries: 10_000,
});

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
export const createSpreedlyPPCPVaultSetup = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { redirect_url } = req.body || {};
  const redirect = checkRedirectUrl(redirect_url, PPCP_RETURN_PAGE);
  if (!redirect.ok) {
    res.status(400).json(INVALID_REDIRECT_URL);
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
            },
          },
        },
      }
    );
    const transaction = verifyResponse.data?.transaction;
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
// Records a verification the buyer already approved. Spreedly finalizes on its own redirect leg
// before landing the buyer, so the wallet is vaulted by the time this runs.
export const completeSpreedlyPPCPVaultSetup = async (
  req: Request,
  res: Response
): Promise<void> => {
  const transactionToken = req.body?.transactionToken;
  if (!transactionToken) {
    res.status(400).json({ error: 'transactionToken is required' });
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
    tokens: vaultedTokensOf(res).map((t, index) => ({
      ref: index,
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
  const index = Number(req.params.ref);
  if (!Number.isInteger(index) || index < 0 || index >= spreedlyVaultedTokens.length) {
    res.status(404).json({ error: 'No saved payment method for that ref' });
    return;
  }
  const removed = spreedlyVaultedTokens.splice(index, 1)[0];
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
  const token = vaultedTokensOf(res)[Number(ref)];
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
