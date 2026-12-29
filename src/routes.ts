import { Router } from 'express';
import config from './config';
import { authParamsRateLimits, defaultRateLimit, purchaseRateLimit } from './rateLimits';
import { recordsCreatedTransaction, requireOwnedTransaction } from './transactionOwners';
import { createSessionHandler, requireVisitorSession } from './visitorSession';
import { publicTransactionResponses } from './publicTransaction';
import { getAuthParams } from './controllers/auth';
import { getAfterpayMerchantConfig } from './controllers/afterpay-config';
import { 
  retainPaymentMethod, 
  createPurchaseTransaction, 
  createPurchaseWith3DS, 
  createPurchaseWith3DSGatewaySpecific, 
  createSimplePurchase,
  createStripeRadarPurchase,
  completeTransaction,
  createOffsitePurchase,
  getTransaction,
  captureAfterpayTransaction,
  handleOffsiteCallback,
  createStripeAPMPurchase,
  createPurchase,
  createBraintreePurchase,
  confirmTransaction,
  createAchPurchase,
  createPazePaymentMethod,
} from './controllers/payments';
import { getPazeWebConfig } from './controllers/paze-web-config';
import {
  completePazeSession,
  createPazeSession,
  pazeCreateSessionRateLimit,
  pazeSessionStepRateLimit,
  reviewPazeSession,
} from './controllers/paze-sessions';
import {
  createCashAppPayPurchase,
  getCashAppPayConfig,
} from './controllers/cash-app-pay';
import {
  applePayValidateRateLimit,
  createApplePayPurchase,
  getApplePayConfig,
  validateApplePayMerchant,
} from './controllers/apple-pay';
import {
  getPPCPConfig,
  createPPCPOrder,
  capturePPCPOrder,
  createPPCPVaultSetupToken,
  createPPCPVaultPaymentToken,
  listPPCPVaultTokens,
  chargePPCPVaultToken,
  createPPCPVaultPurchaseOrder,
  capturePPCPVaultPurchaseOrder,
} from './controllers/ppcp';
import {
  createSpreedlyPPCPVaultSetup,
  completeSpreedlyPPCPVaultSetup,
  getSpreedlyPPCPTransactionByToken,
  createSpreedlyPPCPOrder,
  captureSpreedlyPPCPOrder,
  cancelSpreedlyPPCPOrder,
  captureSpreedlyPPCPByTransaction,
  getSpreedlyPPCPTransaction,
  listSpreedlyPPCPVaultTokens,
  deleteSpreedlyPPCPVaultToken,
  chargeSpreedlyPPCPVaultToken,
} from './controllers/ppcp-spreedly';

const router = Router();

// Every /api/v1 route, per IP. Routes that create a transaction add purchaseRateLimit.
router.use(defaultRateLimit);

// Every `transaction` in a response goes out through an allowlist: never the gateway token, the
// callback and redirect URLs or the full payment method record.
router.use(publicTransactionResponses);

const createsTransaction = [purchaseRateLimit, recordsCreatedTransaction];

/**
 * @swagger
 * /api/v1/session:
 *   post:
 *     description: >
 *       Starts a visitor session for a client that can't keep cookies (the mobile examples). Send
 *       the returned value in the X-Visitor-Session header on every later call. Web pages get the
 *       same session as an HttpOnly cookie when they load and don't call this.
 *     tags: [Authentication]
 *     produces:
 *       - application/json
 *     responses:
 *       200:
 *         description: A new visitor session
 *         schema:
 *           type: object
 *           properties:
 *             session:
 *               type: string
 *             header:
 *               type: string
 *               example: X-Visitor-Session
 *             expiresIn:
 *               type: number
 *               description: Seconds until the session expires
 *       429:
 *         description: Too many requests
 */
router.post('/session', purchaseRateLimit, createSessionHandler(config.visitorSessionSecret));

/**
 * @swagger
 * /api/v1/auth/params:
 *   get:
 *     description: Generate authentication parameters including nonce, timestamp, signature, and certificate token for Spreedly integration
 *     tags: [Authentication]
 *     produces:
 *       - application/json
 *     responses:
 *       200:
 *         description: Authentication parameters generated successfully
 *         schema:
 *           type: object
 *           properties:
 *             nonce:
 *               type: string
 *               description: Unique identifier (UUID)
 *             timestamp:
 *               type: number
 *               description: Unix timestamp in seconds
 *             signature:
 *               type: string
 *               description: Base64-encoded SHA256 signature
 *             certificateToken:
 *               type: string
 *               description: Certificate token for authentication
 *       401:
 *         description: No visitor session (cookie or X-Visitor-Session header)
 *       429:
 *         description: Too many requests
 *       500:
 *         description: Error generating authentication parameters
 */
router.get('/auth/params', requireVisitorSession, ...authParamsRateLimits, getAuthParams);

/**
 * @swagger
 * /api/v1/payment_methods/{paymentMethodToken}/retain:
 *   put:
 *     description: Retain a payment method to prevent automatic deletion. Only the browser tab that created it can retain it.
 *     tags: [Payment Methods]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: paymentMethodToken
 *         description: The unique token identifying the payment method
 *         in: path
 *         required: true
 *         type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [owner_secret]
 *             properties:
 *               owner_secret:
 *                 type: string
 *                 description: The tab's secret. The payment method's sample_app_owner metadata must be its SHA-256 (hex).
 *     responses:
 *       200:
 *         description: Payment method retained successfully
 *       400:
 *         description: Invalid payment method token format
 *       403:
 *         description: Missing owner_secret, or the payment method was not created with it
 *       500:
 *         description: Error retaining payment method
 */
router.put('/payment_methods/:paymentMethodToken/retain', retainPaymentMethod);

/**
 * @swagger
 * /api/v1/purchase:
 *   post:
 *     description: Create a purchase transaction using a payment method token with SCA authentication
 *     tags: [Transactions]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         description: Purchase transaction details
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           required:
 *             - amount
 *             - currency_code
 *             - payment_method_token
 *           properties:
 *             amount:
 *               type: number
 *               description: Transaction amount in dollars
 *             currency_code:
 *               type: string
 *               description: ISO 4217 currency code (e.g., USD, EUR)
 *             payment_method_token:
 *               type: string
 *               description: The token identifying the payment method to use
 *             attempt_3dsecure:
 *               type: boolean
 *               description: If true, uses gateway-specific 3DS instead of sca_provider_key
 *             sca_provider_type:
 *               type: string
 *               enum: [forter, test]
 *               description: >
 *                 Which SCA provider to use for 3DS Global. Defaults to the Forter provider.
 *                 Set to "test" to use Spreedly's test SCA provider, which returns no
 *                 managed_order_token. Ignored when attempt_3dsecure is true.
 *             test_scenario:
 *               type: string
 *               enum: [authenticated, challenge, not_authenticated]
 *               description: >
 *                 Outcome to simulate. Only applies when sca_provider_type is "test".
 *     responses:
 *       200:
 *         description: Purchase transaction created successfully
 *       400:
 *         description: Invalid test_scenario value
 *       500:
 *         description: Error creating purchase transaction
 */
router.post('/purchase', ...createsTransaction, createPurchaseTransaction);


/**
 * @swagger
 * /api/v1/create-purchase-with-3ds:
 *   post:
 *     description: Create a purchase with 3DS (sca_provider_key is read from server config)
 *     tags: [Transactions]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         description: Purchase details
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           properties:
 *             payment_method_token:
 *               type: string
 *             amount:
 *               type: number
 *             currency_code:
 *               type: string
 *             browser_info:
 *               type: string
 *             sca_provider_type:
 *               type: string
 *               enum: [forter, test]
 *               description: >
 *                 Which SCA provider to use. Defaults to the Forter provider. Set to "test"
 *                 to use Spreedly's test SCA provider, which returns no managed_order_token.
 *             test_scenario:
 *               type: string
 *               enum: [authenticated, challenge, not_authenticated]
 *               description: >
 *                 Outcome to simulate. Only applies when sca_provider_type is "test".
 *     responses:
 *       200:
 *         description: Purchase processed successfully
 *       400:
 *         description: Invalid test_scenario value
 *       500:
 *         description: Error processing purchase
 */
router.post('/create-purchase-with-3ds', ...createsTransaction, createPurchaseWith3DS);

/**
 * @swagger
 * /api/v1/create-purchase-with-3ds-gateway-specific:
 *   post:
 *     description: Create a purchase with Gateway Specific 3DS (uses three_ds_version=2 and attempt_3dsecure=true)
 *     tags: [Transactions]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         description: Purchase details
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           properties:
 *             payment_method_token:
 *               type: string
 *             amount:
 *               type: number
 *             currency_code:
 *               type: string
 *             browser_info:
 *               type: string
 *             gateway:
 *               type: string
 *               description: Gateway to use (spreedly, paypal, ebanx, stripe, braintree). Defaults to spreedly. Afterpay purchases use /api/v1/create-purchase.
 *     responses:
 *       200:
 *         description: Purchase processed successfully
 *       500:
 *         description: Error processing purchase
 */
router.post('/create-purchase-with-3ds-gateway-specific', ...createsTransaction, createPurchaseWith3DSGatewaySpecific);

/**
 * @swagger
 * /api/v1/simple-purchase:
 *   post:
 *     description: Create a simple purchase transaction
 *     tags: [Transactions]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         description: Purchase details
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           properties:
 *             payment_method_token:
 *               type: string
 *             amount:
 *               type: number
 *             currency_code:
 *               type: string
 *     responses:
 *       200:
 *         description: Purchase processed successfully
 *       500:
 *         description: Error processing purchase
 */
router.post('/simple-purchase', ...createsTransaction, createSimplePurchase);

/**
 * @swagger
 * /api/v1/stripe-radar-purchase:
 *   post:
 *     description: Purchase through the Stripe Payment Intents gateway, forwarding a Stripe Radar session id via gateway_specific_fields.stripe_payment_intents.radar_session_id
 *     tags: [Transactions]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           properties:
 *             payment_method_token:
 *               type: string
 *             amount:
 *               type: number
 *               description: Amount in minor units (cents)
 *             currency_code:
 *               type: string
 *             radar_session_id:
 *               type: string
 *               description: Stripe Radar session id from sdk.stripeRadar()
 *     responses:
 *       200:
 *         description: Purchase processed (see radar_session_forwarded flag)
 *       500:
 *         description: Error processing purchase
 */
router.post('/stripe-radar-purchase', ...createsTransaction, createStripeRadarPurchase);

/**
 * @swagger
 * /api/v1/transactions/{transactionToken}/complete:
 *   post:
 *     description: Complete a 3DS transaction (Gateway Specific). Called after device fingerprint or challenge.
 *     tags: [Transactions]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: transactionToken
 *         description: The unique token identifying the transaction
 *         in: path
 *         required: true
 *         type: string
 *     responses:
 *       200:
 *         description: Transaction completed successfully
 *       400:
 *         description: Invalid transaction token format
 *       500:
 *         description: Error completing transaction
 */
router.post('/transactions/:transactionToken/complete', requireOwnedTransaction(), completeTransaction);

/**
 * @swagger
 * /api/v1/transactions/{transactionToken}:
 *   get:
 *     description: Get transaction details by token
 *     tags: [Transactions]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: transactionToken
 *         description: The unique token identifying the transaction
 *         in: path
 *         required: true
 *         type: string
 *     responses:
 *       200:
 *         description: Transaction details retrieved successfully
 *       400:
 *         description: Invalid transaction token format
 *       500:
 *         description: Error retrieving transaction
 */
router.get('/transactions/:transactionToken', requireOwnedTransaction(), getTransaction);

/**
 * @swagger
 * /api/v1/transactions/{transactionToken}/capture:
 *   post:
 *     description: Capture an approved Afterpay purchase (full amount). Refuses a transaction on any other gateway.
 *     tags: [Transactions]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: transactionToken
 *         description: Token of the Afterpay purchase
 *         in: path
 *         required: true
 *         type: string
 *     responses:
 *       200:
 *         description: Capture transaction returned by Spreedly
 *       400:
 *         description: Invalid transaction token format, or the transaction is not on the Afterpay gateway
 *       404:
 *         description: This visitor didn't create the transaction
 *       409:
 *         description: A capture was already sent for this purchase
 *       422:
 *         description: Spreedly declined the capture (the response carries the capture transaction)
 *       429:
 *         description: Too many requests
 *       503:
 *         description: The Afterpay gateway token is not configured on the server
 */
router.post(
  '/transactions/:transactionToken/capture',
  requireOwnedTransaction(),
  purchaseRateLimit,
  captureAfterpayTransaction
);

/**
 * @swagger
 * /api/v1/offsite-purchase:
 *   post:
 *     description: Create an offsite purchase that redirects customer to payment provider
 *     tags: [Offsite Payments]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         description: Purchase details
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           required:
 *             - payment_method_token
 *             - amount
 *             - redirect_url
 *             - callback_url
 *           properties:
 *             gateway:
 *               type: string
 *               description: Gateway to use (spreedly, paypal, ebanx, stripe, braintree). Defaults to spreedly. Afterpay purchases use /api/v1/create-purchase.
 *             payment_method_token:
 *               type: string
 *               description: Token of the offsite payment method
 *             amount:
 *               type: number
 *               description: Transaction amount in cents
 *             currency_code:
 *               type: string
 *               description: ISO 4217 currency code (default USD)
 *             redirect_url:
 *               type: string
 *               description: URL to redirect customer after payment
 *             callback_url:
 *               type: string
 *               description: URL for Spreedly callbacks
 *     responses:
 *       200:
 *         description: Purchase initiated, includes checkout_url for redirect
 *       400:
 *         description: Missing required parameters
 *       500:
 *         description: Error creating purchase
 */
router.post('/offsite-purchase', ...createsTransaction, createOffsitePurchase);

/**
 * @swagger
 * /api/v1/offsite-callback:
 *   post:
 *     description: Webhook endpoint for receiving offsite payment callbacks from Spreedly
 *     tags: [Offsite Payments]
 *     produces:
 *       - application/json
 *     responses:
 *       200:
 *         description: Callback received and acknowledged
 */
router.post('/offsite-callback', handleOffsiteCallback);

/**
 * @swagger
 * /api/v1/stripe-apm-purchase:
 *   post:
 *     description: Create a pending Stripe APM purchase. Returns client_secret for Payment Element.
 *     tags: [Stripe APM]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         description: Purchase details
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           properties:
 *             amount:
 *               type: number
 *               description: Transaction amount in cents (default 1000)
 *             currency_code:
 *               type: string
 *               description: ISO 4217 currency code (default EUR)
 *             apm_types:
 *               type: array
 *               items:
 *                 type: string
 *               description: Array of APM types to accept (e.g., ["ideal", "bancontact"])
 *             redirect_url:
 *               type: string
 *               description: URL to redirect customer after payment
 *             callback_url:
 *               type: string
 *               description: URL for Spreedly callbacks
 *     responses:
 *       200:
 *         description: Pending purchase created, includes client_secret for Payment Element
 *         schema:
 *           type: object
 *           properties:
 *             success:
 *               type: boolean
 *             transaction:
 *               type: object
 *               properties:
 *                 token:
 *                   type: string
 *                 state:
 *                   type: string
 *             client_secret:
 *               type: string
 *               description: Stripe client_secret for Payment Element
 *       500:
 *         description: Error creating pending purchase
 */
router.post('/stripe-apm-purchase', ...createsTransaction, createStripeAPMPurchase);

/**
 * @swagger
 * /api/v1/create-purchase:
 *   post:
 *     description: Create a purchase transaction. Supports multiple gateways (spreedly, paypal, ebanx, afterpay, stripe).
 *     tags: [Transactions]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         description: Purchase details following Spreedly's purchase API format
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           properties:
 *             gateway:
 *               type: string
 *               description: Gateway to use (spreedly, paypal, ebanx, afterpay, stripe)
 *             transaction:
 *               type: object
 *               properties:
 *                 payment_method_token:
 *                   type: string
 *                 amount:
 *                   type: number
 *                 currency_code:
 *                   type: string
 *                 redirect_url:
 *                   type: string
 *                 callback_url:
 *                   type: string
 *                 gateway_specific_fields:
 *                   type: object
 *                   description: Only afterpay.popup_origin_url, for Afterpay's in-app checkout. It must be https://static.afterpay.com.
 *     responses:
 *       200:
 *         description: Purchase transaction created successfully
 *       400:
 *         description: redirect_url is not a page on this app, or popup_origin_url is not an allowed origin
 *       422:
 *         description: An Afterpay amount that isn't 1–20500 cents, or a currency other than USD
 *       500:
 *         description: Error creating purchase
 *       503:
 *         description: The gateway's token is not configured on the server
 */
router.post('/create-purchase', ...createsTransaction, createPurchase);

/**
 * @swagger
 * /api/v1/braintree-purchase:
 *   post:
 *     description: Create a pending Braintree PayPal/Venmo purchase. Returns client_token for frontend use. Note - payment_method_type is hardcoded to 'paypal' and paypal_flow_type is hardcoded to 'checkout'.
 *     tags: [Braintree]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         description: Purchase details
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           properties:
 *             amount:
 *               type: number
 *               description: Transaction amount in cents (default 1000)
 *             currency_code:
 *               type: string
 *               description: ISO 4217 currency code (default USD)
 *             redirect_url:
 *               type: string
 *               description: URL to redirect customer after payment
 *             callback_url:
 *               type: string
 *               description: URL for Spreedly callbacks
 *     responses:
 *       200:
 *         description: Pending purchase created, includes client_token for Braintree SDK
 *         schema:
 *           type: object
 *           properties:
 *             success:
 *               type: boolean
 *             transaction:
 *               type: object
 *               properties:
 *                 token:
 *                   type: string
 *                 state:
 *                   type: string
 *                 client_token:
 *                   type: string
 *       500:
 *         description: Error creating pending purchase
 */
router.post('/braintree-purchase', ...createsTransaction, createBraintreePurchase);

/**
 * @swagger
 * /api/v1/transactions/{transactionToken}/confirm:
 *   post:
 *     description: Confirm a Braintree/Stripe-apm transaction with the nonce from PayPal/Venmo
 *     tags: [Braintree, Stripe-apm]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: transactionToken
 *         description: The unique token identifying the transaction
 *         in: path
 *         required: true
 *         type: string
 *       - name: body
 *         description: Confirmation details
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           required:
 *             - nonce
 *             - payment_method_type
 *           properties:
 *             state:
 *               type: string
 *               description: State of the transaction (e.g., Successful, Cancelled, Failed)
 *             nonce:
 *               type: string
 *               description: Nonce received from Braintree PayPal/Venmo SDK
 *             payment_method_type:
 *               type: string
 *               description: Payment method type (e.g., paypal, venmo)
 *     responses:
 *       200:
 *         description: Transaction confirmed successfully
 *       400:
 *         description: Invalid parameters
 *       500:
 *         description: Error confirming transaction
 */
router.post('/transactions/:transactionToken/confirm', requireOwnedTransaction(), confirmTransaction);

/**
 * @swagger
 * /api/v1/ach-purchase:
 *   post:
 *     description: Create a purchase transaction against an ACH (bank_account) payment method using the Spreedly Test gateway
 *     tags: [ACH Payments]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         description: Purchase details
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           required:
 *             - payment_method_token
 *             - amount
 *           properties:
 *             payment_method_token:
 *               type: string
 *               description: Token of the bank_account payment method
 *             amount:
 *               type: number
 *               description: Transaction amount in cents
 *             currency_code:
 *               type: string
 *               description: ISO 4217 currency code (default USD)
 *     responses:
 *       200:
 *         description: ACH purchase created successfully
 *       400:
 *         description: Missing required parameters
 *       500:
 *         description: Error creating purchase
 */
router.post('/ach-purchase', ...createsTransaction, createAchPurchase);

/**
 * @swagger
 * /api/v1/ppcp/config:
 *   get:
 *     description: Public PayPal client ID for initialising the JS SDK v6 (createInstance({ clientId })), and spreedlyUrl, the origin of the Spreedly Core this backend uses (SPREEDLY_URL). The web page sends the buyer to {spreedlyUrl}/transaction/{token}/redirect after a popup approval, so it must be the Core that holds the transaction. Static and browser-safe — a real merchant would inline them; this exists because the demo keeps them in .env.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     responses:
 *       200:
 *         description: "{ clientId, environmentKey, spreedlyUrl }"
 *       500:
 *         description: Client ID not configured
 */
router.get('/ppcp/config', getPPCPConfig);

/**
 * @swagger
 * /api/v1/ppcp/orders:
 *   post:
 *     description: >
 *       (PPCP interim spike) Create a PayPal order via Orders V2 (sandbox, direct). Returns PayPal's
 *       create-order response unchanged, including id.
 *       Web clients send no funding_source and get the same order as before.
 *       The iOS and Android SDK demos send funding_source. VENMO gets payment_source.venmo with
 *       the app's return_url and cancel_url and app_switch_context source NATIVE_APP.
 *       PAYPAL, PAY_LATER and CREDIT get payment_source.paypal with payment_method_selected
 *       (PAYPAL, PAYPAL_PAY_LATER or PAYPAL_CREDIT); PayPal then answers PAYER_ACTION_REQUIRED
 *       rather than CREATED. Orders with one of these four funding_source values get a new
 *       PayPal-Request-Id; any other value gets none.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         description: Order details
 *         in: body
 *         required: false
 *         schema:
 *           type: object
 *           properties:
 *             amount:
 *               type: string
 *               description: Decimal amount string, e.g. "10.00" (default "10.00")
 *             currency_code:
 *               type: string
 *               description: ISO 4217 currency code (default USD)
 *             intent:
 *               type: string
 *               description: CAPTURE or AUTHORIZE (default CAPTURE)
 *             redirect:
 *               type: boolean
 *               description: True when the buyer will be navigated away, so PayPal needs somewhere to send them back to (default false)
 *             return_url:
 *               type: string
 *               description: >
 *                 Where PayPal sends the buyer after approval. Any absolute URL, including a mobile
 *                 deep link such as myapp://paypalreturn. Supplying it also turns on the redirect
 *                 behaviour. Defaults to this app's spike page.
 *                 For VENMO it's required: a valid absolute URL (not javascript:, data:, vbscript:
 *                 or file:), passed to PayPal as sent, with no default. Guidance, not checked by
 *                 the server: on iOS an https Universal Link on the app's verified Associated
 *                 Domain; on Android the <applicationId>.paypal:// scheme or an https App Link on
 *                 the app's verified host.
 *             cancel_url:
 *               type: string
 *               description: >
 *                 Where PayPal sends the buyer if they back out. Falls back to return_url when only
 *                 that is given, then to this app's spike page.
 *                 For VENMO it's required, with the same rules as return_url and no fallback.
 *             funding_source:
 *               type: string
 *               enum: [PAYPAL, PAY_LATER, CREDIT, VENMO]
 *               description: >
 *                 Sent by the mobile SDK demos; web clients leave it out. Matched in any case,
 *                 after trimming. VENMO builds a Venmo order. PAYPAL, PAY_LATER and CREDIT set
 *                 payment_method_selected to PAYPAL, PAYPAL_PAY_LATER and PAYPAL_CREDIT. Any other
 *                 value is treated as absent.
 *             client_metadata_id:
 *               type: string
 *               pattern: '^[A-Za-z0-9_-]{1,64}$'
 *               description: >
 *                 The device Client Metadata ID the mobile SDK collected. Sent to PayPal as the
 *                 PayPal-Client-Metadata-Id header, for every funding source. A value that doesn't
 *                 match the pattern is dropped and the order still goes ahead.
 *             sdk_session:
 *               type: boolean
 *               description: Sent by the mobile SDK demos. Accepted and ignored.
 *     responses:
 *       200:
 *         description: Order created
 *       400:
 *         description: >
 *           A VENMO order with a missing, empty, invalid or unsafe return_url or cancel_url.
 *           PayPal isn't called.
 *       500:
 *         description: Error creating order
 */
router.post('/ppcp/orders', purchaseRateLimit, createPPCPOrder);

/**
 * @swagger
 * /api/v1/ppcp/orders/{orderId}/capture:
 *   post:
 *     description: >
 *       (PPCP interim spike) Capture an approved PayPal order via Orders V2 (sandbox, direct). Works
 *       the same for every funding source. Each call sends PayPal a new PayPal-Request-Id; a
 *       repeated capture of the same order fails at PayPal with ORDER_ALREADY_CAPTURED.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: orderId
 *         description: PayPal order id
 *         in: path
 *         required: true
 *         type: string
 *     responses:
 *       200:
 *         description: Order captured
 *       400:
 *         description: Invalid order id
 *       500:
 *         description: Error capturing order
 */
router.post('/ppcp/orders/:orderId/capture', capturePPCPOrder);

/**
 * @swagger
 * /api/v1/ppcp/spreedly/orders:
 *   post:
 *     description: (PPCP via Spreedly) Create a PayPal order through Spreedly's paypal_commerce_platform gateway. Spreedly calls PayPal server-side; the response id is the PayPal order id, the only value the web SDK's createOrder() and the native PayPal / Venmo SDKs need. The web page sends payment_method_type and transaction_type; the iOS and Android demos send the native SDK fields (intent, funding_source, sdk_session, client_metadata_id, return_url, cancel_url), which go to Spreedly as paypal_commerce_platform gateway specific fields.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         description: Order details
 *         in: body
 *         required: false
 *         schema:
 *           type: object
 *           properties:
 *             amount:
 *               type: string
 *               description: Decimal amount string, e.g. "10.00" (default "10.00"); converted to minor units for Spreedly
 *             currency_code:
 *               type: string
 *               description: ISO 4217 currency code (default USD)
 *             redirect_url:
 *               type: string
 *               description: Where Spreedly sends the buyer after approval. Spreedly validates this itself and rejects anything that is not a public https URL, so a custom scheme comes back as errors.invalid_url. Defaults to this app's /ppcp/return/ page.
 *             payment_method_type:
 *               type: string
 *               enum: [paypal, venmo]
 *               description: Web page field. Ignored when funding_source is sent.
 *             transaction_type:
 *               type: string
 *               enum: [authorize, purchase]
 *               description: Web page field (default authorize). Ignored when intent is sent.
 *             intent:
 *               type: string
 *               enum: [CAPTURE, AUTHORIZE]
 *               description: Native SDK field. CAPTURE runs purchase.json, AUTHORIZE runs authorize.json (capture later via /capture). Wins over transaction_type.
 *             funding_source:
 *               type: string
 *               enum: [PAYPAL, PAY_LATER, CREDIT, VENMO]
 *               description: Native SDK field, trimmed and uppercased; anything else counts as absent. VENMO creates a venmo payment method and requires return_url and cancel_url. The others create a paypal payment method and send the funding_source GSF, which Spreedly maps to PayPal's payment_method_selected.
 *             sdk_session:
 *               type: boolean
 *               description: True for orders from a native SDK. Sent as the sdk_session GSF (Spreedly leaves its own return URLs off the PayPal order), adds callback_url, and makes /capture finalize the order with Confirm.
 *             client_metadata_id:
 *               type: string
 *               description: PayPal-Client-Metadata-Id from the SDK's device data collector. Sent as a GSF when it matches ^[A-Za-z0-9_-]{1,64}$, otherwise dropped without failing the order.
 *             return_url:
 *               type: string
 *               description: The app's return URL, sent as a GSF (never as redirect_url). Required for Venmo, optional otherwise. Must be on PPCP_APP_RETURN_URLS (https entries match host and path; custom-scheme entries match on prefix) or an https page on this app, else 400.
 *             cancel_url:
 *               type: string
 *               description: The app's cancel URL. Same rules as return_url.
 *             store_in_vault:
 *               type: boolean
 *               description: Vault with purchase. Adds the vault GSF (store_in_vault ON_SUCCESS, usage_type MERCHANT), merged with the fields above.
 *     responses:
 *       200:
 *         description: Order created (id = PayPal order id, status = Spreedly transaction state, transaction_token = Spreedly transaction token for reconciliation)
 *       400:
 *         description: redirect_url not on this app, or return_url / cancel_url missing (Venmo) or not allowed. Spreedly is not called.
 *       500:
 *         description: Error creating order
 *       502:
 *         description: Spreedly did not return a PayPal order id
 */
router.post('/ppcp/spreedly/orders', purchaseRateLimit, createSpreedlyPPCPOrder);

/**
 * @swagger
 * /api/v1/ppcp/spreedly/orders/{orderId}/capture:
 *   post:
 *     description: (PPCP via Spreedly) Finalize an approved order. The Spreedly transaction token is resolved server-side from the PayPal order id. For a native SDK order (sdk_session) still pending, calls Confirm (state Successful, setup_verification = order id), which runs the PayPal capture or authorize; then captures an authorization. A retried call is safe. Web popup orders are finalized by Spreedly's redirect leg and get 409 while pending.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: orderId
 *         description: PayPal order id (as returned by POST /ppcp/spreedly/orders)
 *         in: path
 *         required: true
 *         type: string
 *     responses:
 *       200:
 *         description: Paid. { id, succeeded true, status, transaction_token, capture_id, payer, savedPaymentMethod }
 *       400:
 *         description: Invalid order id
 *       404:
 *         description: No Spreedly transaction for that order id, or not this visitor's
 *       409:
 *         description: Web popup order not approved yet
 *       422:
 *         description: Not paid. { error, succeeded false, refused, state, message }. refused true only when the transaction ended failed (a decline; the order is done). refused false for pending, gateway_processing_failed or anything unclear (keep the order for reconciliation).
 *       500:
 *         description: Error capturing transaction
 */
router.post('/ppcp/spreedly/orders/:orderId/capture', captureSpreedlyPPCPOrder);

/**
 * @swagger
 * /api/v1/ppcp/spreedly/orders/{orderId}/cancel:
 *   post:
 *     description: (PPCP via Spreedly) The buyer backed out - the app's PayPal / Venmo sheet, or PayPal's onCancel on the web. For an order still pending (native or web), calls Confirm with state Cancelled. Otherwise changes nothing and answers with the current state. Call it only when PayPal reports a cancel - an approved web order stays pending until Spreedly's redirect leg finalizes it.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: orderId
 *         description: PayPal order id (as returned by POST /ppcp/spreedly/orders)
 *         in: path
 *         required: true
 *         type: string
 *     responses:
 *       200:
 *         description: "{ id, cancelled, state, transaction_token }"
 *       400:
 *         description: Invalid order id
 *       404:
 *         description: No Spreedly transaction for that order id, or not this visitor's
 */
router.post('/ppcp/spreedly/orders/:orderId/cancel', cancelSpreedlyPPCPOrder);

/**
 * @swagger
 * /api/v1/ppcp/spreedly/orders/{orderId}:
 *   get:
 *     description: (PPCP via Spreedly) Inspect the underlying Spreedly transaction — state, payer details, PayPal order/authorization/capture ids.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: orderId
 *         description: PayPal order id
 *         in: path
 *         required: true
 *         type: string
 *     responses:
 *       200:
 *         description: The Spreedly transaction
 *       404:
 *         description: No Spreedly transaction for that order id
 */
router.get('/ppcp/spreedly/orders/:orderId', getSpreedlyPPCPTransaction);

/**
 * @swagger
 * /api/v1/ppcp/spreedly/vault/setup:
 *   post:
 *     description: (PPCP via Spreedly) Start vaulting a PayPal wallet without a payment. Creates an unvaulted paypal payment method and runs gateway verify. Web - returns the PayPal approval URL to send the buyer to. Native SDK (sdk_session true) - returns setupToken (the verification's setup_verification) for the SDK's vault call; needs Spreedly Core to honour sdk_session on verify (Core item C1). Venmo has no vault (PayPal's Venmo SDK is one-time checkout only).
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         description: Where Spreedly returns the buyer. Omit both on web.
 *         in: body
 *         required: false
 *         schema:
 *           type: object
 *           properties:
 *             redirect_url:
 *               type: string
 *               description: Spreedly validates this and rejects anything that is not a public https URL. Defaults to this app's /ppcp/return/ page.
 *             sdk_session:
 *               type: boolean
 *               description: True from a native SDK. Sent as the sdk_session GSF on verify.json.
 *             return_url:
 *               type: string
 *               description: Optional app return URL for the setup token, sent as a GSF. Same allowlist as POST /ppcp/spreedly/orders.
 *             cancel_url:
 *               type: string
 *               description: Optional app cancel URL. Same rules as return_url.
 *     responses:
 *       200:
 *         description: "Web - pending OffsiteVerification with checkout_url and transaction_token. Native SDK - { setupToken, transaction_token, state }"
 *       400:
 *         description: redirect_url, return_url or cancel_url not allowed
 *       500:
 *         description: Error starting the verification
 *       502:
 *         description: Spreedly did not return a payment method or checkout_url
 */
router.post('/ppcp/spreedly/vault/setup', purchaseRateLimit, createSpreedlyPPCPVaultSetup);

/**
 * @swagger
 * /api/v1/ppcp/spreedly/vault/complete:
 *   post:
 *     description: (PPCP via Spreedly) Record a vaulted wallet. Web (transactionToken) - Spreedly finalized on its own redirect leg, so this reads the transaction back and files the vaulted payment method. Native SDK (vaultSetupToken) - confirms the pending verification (state Successful, setup_verification = setup token), then files the payment method's vault#… reference.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           properties:
 *             transactionToken:
 *               type: string
 *               description: Web - the Spreedly transaction token, from ?transaction_token on the return URL.
 *             vaultSetupToken:
 *               type: string
 *               description: Native SDK - the setupToken from POST /ppcp/spreedly/vault/setup.
 *     responses:
 *       200:
 *         description: Vaulted; the payment method keeps type paypal and gains reference vault#<id>
 *       400:
 *         description: Neither token sent, or a malformed one
 *       404:
 *         description: Unknown token, or not this visitor's
 *       422:
 *         description: Native SDK - not vaulted. { error, succeeded false, refused, state }, same refused rule as capture.
 *       502:
 *         description: Web - verification did not succeed
 */
router.post('/ppcp/spreedly/vault/complete', completeSpreedlyPPCPVaultSetup);

/**
 * @swagger
 * /api/v1/ppcp/spreedly/vault/tokens:
 *   get:
 *     description: (PPCP via Spreedly) Saved payment methods imported into Spreedly. Each has a numeric ref that keeps naming the same wallet and is never reused, so removing one never moves another wallet under an old ref.
 *     tags: [PPCP]
 *     responses:
 *       200: { description: "Saved methods: { tokens: [{ ref, createdAt, label, details }] }" }
 */
router.get('/ppcp/spreedly/vault/tokens', listSpreedlyPPCPVaultTokens);

/**
 * @swagger
 * /api/v1/ppcp/spreedly/vault/tokens/{ref}:
 *   delete:
 *     description: (PPCP via Spreedly) Remove a saved method from the demo list. Does not redact the payment method in Spreedly or unvault it at PayPal.
 *     tags: [PPCP]
 *     parameters:
 *       - name: ref
 *         in: path
 *         required: true
 *         description: The ref from GET /ppcp/spreedly/vault/tokens (an integer, never reused)
 *     responses:
 *       200: { description: Removed from the list }
 *       404: { description: No saved payment method for that ref }
 */
router.delete('/ppcp/spreedly/vault/tokens/:ref', deleteSpreedlyPPCPVaultToken);

/**
 * @swagger
 * /api/v1/ppcp/spreedly/vault/charge:
 *   post:
 *     description: (PPCP via Spreedly) Charge a saved method through Spreedly using flat stored-credential fields. initiator CUSTOMER = one-click (cardholder/unscheduled); MERCHANT = recurring MIT (merchant/recurring).
 *     tags: [PPCP]
 *     parameters:
 *       - name: body
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           properties:
 *             ref: { type: integer }
 *             amount: { type: string }
 *             initiator: { type: string, description: CUSTOMER or MERCHANT }
 *     responses:
 *       200: { description: Charge attempted }
 *       404: { description: No saved payment method for that ref }
 */
router.post('/ppcp/spreedly/vault/charge', purchaseRateLimit, chargeSpreedlyPPCPVaultToken);

/**
 * @swagger
 * /api/v1/ppcp/spreedly/transactions/{transactionToken}:
 *   get:
 *     description: (PPCP via Spreedly) What kind of transaction a return URL is landing from. Spreedly puts only transaction_token on the URL, so a return page cannot otherwise tell an OffsitePurchase to capture from an OffsiteVerification to record.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: transactionToken
 *         description: Spreedly transaction token from the return URL's transaction_token param
 *         in: path
 *         required: true
 *         type: string
 *     responses:
 *       200:
 *         description: Transaction type, state and vault reference
 *       500:
 *         description: Error reading the transaction
 */
router.get(
  '/ppcp/spreedly/transactions/:transactionToken',
  requireOwnedTransaction(),
  getSpreedlyPPCPTransactionByToken
);


/**
 * @swagger
 * /api/v1/ppcp/spreedly/transactions/{transactionToken}/capture:
 *   post:
 *     description: (PPCP via Spreedly, redirect flow) Capture by SPREEDLY transaction token. presentationMode 'redirect' navigates the buyer away, so the landing page only has the ?transaction_token= Spreedly appends to the return URL — not the PayPal order id.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: transactionToken
 *         description: Spreedly transaction token from the return URL's transaction_token param
 *         in: path
 *         required: true
 *         type: string
 *     responses:
 *       200:
 *         description: Captured
 *       400:
 *         description: Invalid transaction token
 *       409:
 *         description: Authorization is not in a succeeded state
 *       500:
 *         description: Error capturing transaction
 */
router.post(
  '/ppcp/spreedly/transactions/:transactionToken/capture',
  requireOwnedTransaction(),
  captureSpreedlyPPCPByTransaction
);

/**
 * @swagger
 * /api/v1/ppcp/vault/setup-token:
 *   post:
 *     description: (PPCP interim spike) Create a PayPal vault setup token (buyer approves via the JS SDK). Returns { setupToken }.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         description: Where PayPal returns the buyer after approving the save. Omit both on web.
 *         in: body
 *         required: false
 *         schema:
 *           type: object
 *           properties:
 *             return_url:
 *               type: string
 *               description: Any absolute URL, including a mobile deep link such as myapp://paypalreturn. Defaults to this app's /ppcp/ page, which strands a mobile buyer in a browser.
 *             cancel_url:
 *               type: string
 *               description: Falls back to return_url when only that is given, then to this app's /ppcp/ page.
 *     responses:
 *       200:
 *         description: Setup token created
 *       500:
 *         description: Error creating setup token
 */
router.post('/ppcp/vault/setup-token', purchaseRateLimit, createPPCPVaultSetupToken);

/**
 * @swagger
 * /api/v1/ppcp/vault/payment-token:
 *   post:
 *     description: (PPCP interim spike) Exchange an approved setup token for a long-lived payment token; stored server-side.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           required:
 *             - vaultSetupToken
 *           properties:
 *             vaultSetupToken:
 *               type: string
 *     responses:
 *       200:
 *         description: Payment token created and stored
 *       400:
 *         description: Missing vaultSetupToken
 *       500:
 *         description: Error creating payment token
 */
router.post('/ppcp/vault/payment-token', purchaseRateLimit, createPPCPVaultPaymentToken);

/**
 * @swagger
 * /api/v1/ppcp/vault/tokens:
 *   get:
 *     description: (PPCP interim spike) List saved payment methods (demo only; raw token ids stay server-side).
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     responses:
 *       200:
 *         description: List of saved payment methods
 */
router.get('/ppcp/vault/tokens', listPPCPVaultTokens);

/**
 * @swagger
 * /api/v1/ppcp/vault/charge:
 *   post:
 *     description: (PPCP interim spike) Charge a saved payment token as a merchant-initiated recurring payment (buyer not present).
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         in: body
 *         required: true
 *         schema:
 *           type: object
 *           required:
 *             - ref
 *           properties:
 *             ref:
 *               type: integer
 *               description: Opaque handle from GET /ppcp/vault/tokens
 *             amount:
 *               type: string
 *               description: Decimal amount string (default "10.00")
 *             currency_code:
 *               type: string
 *               description: ISO 4217 currency (default USD)
 *             initiator:
 *               type: string
 *               enum: [MERCHANT, CUSTOMER]
 *               description: MERCHANT (default) = recurring MIT, buyer not present (scenario 4); CUSTOMER = return buyer present, one-click (scenario 3)
 *     responses:
 *       200:
 *         description: Charge processed
 *       404:
 *         description: No saved token for that ref
 *       500:
 *         description: Error charging saved token
 */
router.post('/ppcp/vault/charge', purchaseRateLimit, chargePPCPVaultToken);

/**
 * @swagger
 * /api/v1/ppcp/vault/purchase-order:
 *   post:
 *     description: (PPCP interim spike) Scenario 2 — create a checkout order that also vaults the PayPal on a successful capture.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: body
 *         in: body
 *         schema:
 *           type: object
 *           properties:
 *             amount:
 *               type: string
 *               description: Decimal amount string (default "10.00")
 *             currency_code:
 *               type: string
 *               description: ISO 4217 currency (default USD)
 *             return_url:
 *               type: string
 *               description: Where PayPal sends the buyer after approval. Any absolute URL, including a mobile deep link such as myapp://paypalreturn. Defaults to this app's /ppcp/ page.
 *             cancel_url:
 *               type: string
 *               description: Falls back to return_url when only that is given, then to this app's /ppcp/ page.
 *             user_action:
 *               type: string
 *               enum: [PAY_NOW, CONTINUE]
 *               description: Wording on PayPal's final button — PAY_NOW renders "Pay", CONTINUE renders "Review Order". The Orders-API twin of the JS SDK's `commit`; send the two in agreement or PayPal is told both at once. Anything other than CONTINUE is treated as PAY_NOW, which is also what `commit` defaults to.
 *     responses:
 *       200:
 *         description: Order created (approve via the JS SDK checkout session)
 *       500:
 *         description: Error creating order
 */
router.post('/ppcp/vault/purchase-order', purchaseRateLimit, createPPCPVaultPurchaseOrder);

/**
 * @swagger
 * /api/v1/ppcp/vault/purchase-order/{orderId}/capture:
 *   post:
 *     description: (PPCP interim spike) Scenario 2 — capture a vault-with-purchase order and store the vaulted PayPal token.
 *     tags: [PPCP]
 *     produces:
 *       - application/json
 *     parameters:
 *       - name: orderId
 *         description: PayPal order id
 *         in: path
 *         required: true
 *         type: string
 *     responses:
 *       200:
 *         description: Order captured; PayPal vaulted
 *       400:
 *         description: Invalid order id
 *       500:
 *         description: Error capturing order
 */
router.post('/ppcp/vault/purchase-order/:orderId/capture', capturePPCPVaultPurchaseOrder);

/**
 * @swagger
 * /api/v1/paze-payment-method:
 *   post:
 *     description: Create a Paze payment method from securedPayload via third_party_network_token
 *     tags: [Paze Payments]
 *     produces:
 *       - application/json
 *     responses:
 *       200:
 *         description: Paze payment method created successfully
 *       400:
 *         description: Missing required parameters
 *       500:
 *         description: Error creating payment method
 */
router.post('/paze-payment-method', purchaseRateLimit, createPazePaymentMethod);

/**
 * @swagger
 * components:
 *   parameters:
 *     PazeDemoApiKey:
 *       in: header
 *       name: X-Demo-Api-Key
 *       required: true
 *       schema:
 *         type: string
 *       description: Shared demo key (PAZE_DEMO_API_KEY)
 *     PazeShopperSession:
 *       in: header
 *       name: X-Shopper-Session
 *       required: true
 *       schema:
 *         type: string
 *         pattern: '^[A-Za-z0-9._:-]{16,128}$'
 *       description: Stands in for the shopper's authenticated app session. Review and complete only work with the value that created the session.
 *     PazeSessionId:
 *       in: path
 *       name: sessionId
 *       required: true
 *       schema:
 *         type: string
 *         pattern: '^[A-Za-z0-9]{24}$'
 *   schemas:
 *     PazeTransactionValue:
 *       type: object
 *       properties:
 *         transactionCurrency: { type: string, example: USD, description: "ISO 4217. Paze's session API name (the web SDK's checkout() calls it transactionCurrencyCode)" }
 *         transactionAmount: { type: string, example: '10.00' }
 *     PazeError:
 *       oneOf:
 *         - type: object
 *           description: Paze failed. Its status and body are passed through unchanged.
 *           properties:
 *             source: { type: string, enum: [paze] }
 *             pazeStatusCode: { type: integer }
 *             pazeError: { type: object }
 *         - type: object
 *           description: The backend failed. A Spreedly failure (502) also carries spreedlyStatusCode and spreedlyError.
 *           properties:
 *             source: { type: string, enum: [backend] }
 *             message: { type: string }
 *             spreedlyStatusCode: { type: integer }
 *             spreedlyError: { type: object }
 */

/**
 * @swagger
 * /api/v1/paze/sessions:
 *   post:
 *     description: Starts a backend-mediated Paze checkout for the mobile SDK. The backend generates sessionId, derives clientContext, mints the checkout's one Paze access token (bound to sessionId) and calls Paze sessions/create. Review and complete reuse that token, which never leaves the backend. Every response has Cache-Control no-store. Each of the three routes finishes within 25 s. On staging the app also sends the staging Basic Auth header (Authorization), or every route answers 401.
 *     tags: [Paze Payments]
 *     parameters:
 *       - $ref: '#/components/parameters/PazeDemoApiKey'
 *       - $ref: '#/components/parameters/PazeShopperSession'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [callbackURLScheme, intent]
 *             properties:
 *               callbackURLScheme: { type: string, example: com.example.merchant.paze, pattern: '^[A-Za-z][A-Za-z0-9+.-]{0,63}$', description: 'The app scheme the wallet redirects back to, sent to Paze as given' }
 *               intent: { type: string, enum: [REVIEW_AND_PAY, EXPRESS_CHECKOUT, ADD_CARD] }
 *               transactionType: { type: string, enum: [PURCHASE, CARD_ON_FILE, BOTH], default: PURCHASE }
 *               transactionValue: { $ref: '#/components/schemas/PazeTransactionValue' }
 *               emailAddress: { type: string, example: shopper@example.com, description: Trimmed and lowercased before it is sent to Paze }
 *               phoneNumber: { type: string, nullable: true }
 *               shippingPreference: { type: string, default: ALL }
 *               billingPreference: { type: string, default: ALL }
 *     responses:
 *       200:
 *         description: '{"sessionId": string, "checkoutUrl": string}'
 *       400:
 *         description: Invalid request
 *       401:
 *         description: Wrong demo key or missing X-Shopper-Session
 *       429:
 *         description: More than 10 creates a minute from this IP, or Paze's own 429
 *       502:
 *         description: Paze rejected the request or answered with something unusable
 *       503:
 *         description: Paze is unavailable, or the Paze session settings are missing (not_configured)
 */
router.post('/paze/sessions', pazeCreateSessionRateLimit, createPazeSession);

/**
 * @swagger
 * /api/v1/paze/sessions/{sessionId}/review:
 *   post:
 *     description: Calls Paze sessions/review with the code from the wallet redirect and returns Paze's body for the confirmation screen (REVIEW_AND_PAY only), without the masked card's PAR and expiry.
 *     tags: [Paze Payments]
 *     parameters:
 *       - $ref: '#/components/parameters/PazeDemoApiKey'
 *       - $ref: '#/components/parameters/PazeShopperSession'
 *       - $ref: '#/components/parameters/PazeSessionId'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [code]
 *             properties:
 *               code: { type: string }
 *     responses:
 *       200:
 *         description: '{"sessionId", "pazeResponse": {...Paze sessions/review body, without maskedCard paymentAccountReference, panExpirationMonth/Year or expirationMonth/Year...}}'
 *       404:
 *         description: Unknown session, or one another caller created
 *       409:
 *         description: The session is already completing, completed or failed
 */
router.post('/paze/sessions/:sessionId/review', pazeSessionStepRateLimit, reviewPazeSession);

/**
 * @swagger
 * /api/v1/paze/sessions/{sessionId}/complete:
 *   post:
 *     description: Calls Paze sessions/complete, creates the Spreedly payment method from securedPayload (third_party_network_token, source paze) and returns display-safe fields with the payment method token. securedPayload never leaves the backend. A repeated complete returns the stored result.
 *     tags: [Paze Payments]
 *     parameters:
 *       - $ref: '#/components/parameters/PazeDemoApiKey'
 *       - $ref: '#/components/parameters/PazeShopperSession'
 *       - $ref: '#/components/parameters/PazeSessionId'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [code]
 *             properties:
 *               code: { type: string }
 *               transactionType: { type: string, enum: [PURCHASE, CARD_ON_FILE, BOTH] }
 *               transactionValue: { $ref: '#/components/schemas/PazeTransactionValue' }
 *               billingPreference: { type: string }
 *               merchantCategoryCode: { type: string, nullable: true, pattern: '^[0-9]{4}$', default: '5999' }
 *               retained: { type: boolean, default: false, description: 'Retain the Spreedly payment method and provision a network token for it (payment_method.retained and provision_network_token), as the web flow does. A retried complete keeps the first value.' }
 *     responses:
 *       200:
 *         description: '{"sessionId", "paymentMethodToken", "paymentCardNetwork", "lastFour", "consumer", "billingAddress", "shippingAddress"}. The shipping address is also sent to Spreedly as the shipping_* fields.'
 *       400:
 *         description: Invalid request, or transactionType/transactionValue differs from the order
 *       404:
 *         description: Unknown session, or one another caller created
 *       409:
 *         description: The session failed and can't be completed (Paze answered the complete with an error, so the code is spent)
 *       429:
 *         description: Paze's 429. The session is unchanged; retry complete with the same code
 *       502:
 *         description: Paze failed, or the Spreedly payment method couldn't be created (retry complete; Paze isn't called again). A Spreedly error carries spreedlyStatusCode
 *       503:
 *         description: Paze was unreachable or the route ran out of time. Unless Paze answered, the session is unchanged and complete can be retried
 */
router.post('/paze/sessions/:sessionId/complete', pazeSessionStepRateLimit, completePazeSession);

/**
 * @swagger
 * /api/v1/apple-pay/validate:
 *   post:
 *     description: Requests an Apple Pay merchant session from Apple over mutual TLS with the Merchant Identity Certificate. Always calls Apple's fixed host for APPLE_PAY_ENVIRONMENT; the browser's validationURL is never fetched.
 *     tags: [Apple Pay]
 *     produces:
 *       - application/json
 *     responses:
 *       200:
 *         description: Apple's merchant session object, unchanged (single use, expires after 5 minutes)
 *       429:
 *         description: More than 10 requests a minute from this caller ({"error":"rate_limited"})
 *       502:
 *         description: Apple rejected the request ({"error":"upstream_rejected"})
 *       503:
 *         description: Apple timed out or failed ({"error":"upstream_unavailable"}), or the Apple Pay settings are missing ({"error":"not_configured"})
 */
router.post('/apple-pay/validate', applePayValidateRateLimit, validateApplePayMerchant);

/**
 * @swagger
 * /api/v1/apple-pay/config:
 *   get:
 *     description: Apple Pay settings the demo page needs. The merchant ID isn't secret.
 *     tags: [Apple Pay]
 *     produces:
 *       - application/json
 *     responses:
 *       200:
 *         description: '{"merchantIdentifier": string | null, "environment": "sandbox" | "production", "configured": boolean}'
 */
router.get('/apple-pay/config', getApplePayConfig);

/**
 * @swagger
 * /api/v1/paze/web-config:
 *   get:
 *     description: Paze client settings and wallet host for the web demo page, from PAZE_ENVIRONMENT and PAZE_CLIENT_ID / PAZE_CLIENT_NAME / PAZE_PROFILE_ID. If any is missing or PAZE_ENVIRONMENT is invalid, it answers the built-in CAT client instead. None of them are secret.
 *     tags: [Paze Payments]
 *     produces:
 *       - application/json
 *     responses:
 *       200:
 *         description: '{"environment": "cat" | "uat" | "production", "checkoutHost": string, "clientConfig": {"id": string, "name": string, "profileId": string}}'
 */
router.get('/paze/web-config', getPazeWebConfig);

/**
 * @swagger
 * /api/v1/apple-pay/purchase:
 *   post:
 *     description: Charges an Apple Pay payment method on the configured gateway, like /simple-purchase, but only up to 1500 cents ($15.00 in USD).
 *     tags: [Apple Pay]
 *     consumes:
 *       - application/json
 *     produces:
 *       - application/json
 *     parameters:
 *       - in: body
 *         name: body
 *         schema:
 *           type: object
 *           required: [payment_method_token, amount]
 *           properties:
 *             payment_method_token:
 *               type: string
 *             amount:
 *               type: integer
 *               description: In cents, 1 to 1500
 *             currency_code:
 *               type: string
 *               default: USD
 *     responses:
 *       200:
 *         description: '{"success": boolean, "transaction": object}'
 *       400:
 *         description: Invalid token, amount (missing, not whole cents, or over 1500) or currency
 */
router.post('/apple-pay/purchase', ...createsTransaction, createApplePayPurchase);

/**
 * @swagger
 * /api/v1/cash-app-pay/config:
 *   get:
 *     description: The Pay Kit client ID and scope (Cash App merchant ID) for the demo page.
 *     tags: [Cash App Pay]
 *     produces:
 *       - application/json
 *     responses:
 *       200:
 *         description: '{"clientId": string | null, "merchantId": string | null, "configured": boolean}'
 */
router.get('/cash-app-pay/config', getCashAppPayConfig);

/**
 * @swagger
 * /api/v1/cash-app-pay-purchase:
 *   post:
 *     description: Purchase with a Cash App Pay payment method token on the Afterpay gateway. Sends the Cash App grant as gateway_specific_fields.afterpay.grant_id and this app's origin as popup_origin_url.
 *     tags: [Cash App Pay]
 *     produces:
 *       - application/json
 *     parameters:
 *       - in: body
 *         name: body
 *         required: true
 *         schema:
 *           type: object
 *           properties:
 *             payment_method_token:
 *               type: string
 *             grant_id:
 *               type: string
 *               description: grantId from the SDK's cashAppTokenGenerated event (GRG_…)
 *             amount:
 *               type: integer
 *               description: Amount in cents, from 1 to 20500
 *             currency_code:
 *               type: string
 *               description: USD only
 *             order_id:
 *               type: string
 *               description: Optional, at most 255 characters
 *     responses:
 *       200:
 *         description: '{"succeeded": boolean, "token": string, "state": string, "message": string, "amount": integer}'
 *       422:
 *         description: Missing token or grant ID, invalid amount or order ID, or non-USD currency. A purchase the gateway declines answers with Spreedly's status and the same fields as 200.
 *       503:
 *         description: The server has no Afterpay gateway configured ({"error":"not_configured"})
 */
router.post('/cash-app-pay-purchase', purchaseRateLimit, createCashAppPayPurchase);

/**
 * @swagger
 * /api/v1/afterpay/merchant-config:
 *   get:
 *     description: Your Afterpay settings for SpreedlyAfterpay's getAfterpayConfig. Calls Afterpay's GET /v2/configuration with AFTERPAY_MERCHANT_ID and AFTERPAY_SECRET_KEY (cached for a day) and returns only public values.
 *     tags: [Offsite Payments]
 *     produces:
 *       - application/json
 *     responses:
 *       200:
 *         description: '{"environment": "sandbox"|"production", "mpid", "currency", "minAmount"?, "maxAmount"?, "placementIds"?}'
 *       502:
 *         description: Afterpay's API failed or returned no publicId or currency
 *       503:
 *         description: The Afterpay API credentials are not configured
 */
router.get('/afterpay/merchant-config', getAfterpayMerchantConfig);

export default router;
