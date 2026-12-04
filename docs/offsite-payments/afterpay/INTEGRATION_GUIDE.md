# Afterpay Integration Guide

Afterpay (buy now, pay later) is an offsite payment method. It uses the same SDK methods as PayPal and the EBANX local payment methods: `setupOffsitePayment()` and `submitOffsitePayment()`. There is no Afterpay SDK class and no Afterpay JavaScript to load. `afterpay` is just a `paymentMethodType`.

The demo is in `src/static/afterpay/`. It supports both `SpreedlyHostedFields` and `SpreedlyExpressCheckout` (`?sdk=express-checkout`) and is US / USD only.

## Flow

1. Initialize the SDK and register the `offsiteTokenGenerated` and `offsitePaymentError` listeners.
2. Call `setupOffsitePayment()` with `paymentMethodType: 'afterpay'`.
3. Call `submitOffsitePayment()`. The SDK creates the payment method and emits `offsiteTokenGenerated`.
4. From your backend, create a purchase on the Afterpay gateway with `redirect_url` and `callback_url`.
5. Redirect the customer to the `checkout_url` in the response.
6. Afterpay sends the customer back to `redirect_url`. Read the transaction to show the result.

## Client

```javascript
sdk.on('offsiteTokenGenerated', ({ token }) => createPurchase(token));
sdk.on('offsitePaymentError', (error) => console.error(error.message));

sdk.setupOffsitePayment({
  paymentMethodType: 'afterpay',
  fullName: 'Jane Afterpay',
  email: 'jane.afterpay@example.com',
  country: 'US',
});
sdk.submitOffsitePayment(); // no redirectUrl: the SDK uses the API flow
```

Do not pass `redirectUrl` to `setupOffsitePayment()`. Without it the SDK creates the payment method through the API and emits `offsiteTokenGenerated`.

## Purchase

The sample app's `POST /api/v1/create-purchase` maps `gateway: 'afterpay'` to the gateway token in `AFTERPAY_GATEWAY_TOKEN_NEW`.

```javascript
const { data } = await axios.post('/api/v1/create-purchase', {
  gateway: 'afterpay',
  transaction: {
    payment_method_token: token,
    amount: 5000, // cents
    currency_code: 'USD',
    // Optional. Must be a page on this app; when absent the server uses its own return page.
    redirect_url: 'https://your-app.example/offsite-payments/handle_redirect.html',
  },
});

if (data.transaction.gateway_type !== 'afterpay') throw new Error('Wrong gateway');
window.location.href = data.transaction.checkout_url; // only follow an https URL
```

The server builds the purchase from these named fields only. It sets `callback_url` itself (`PUBLIC_APP_ORIGIN` + `/api/v1/offsite-callback`) and refuses a `redirect_url` that is not on one of the app's origins (`400`).

The demo checks `gateway_type` because an unknown or misconfigured gateway identifier can land on another gateway, such as the Spreedly test gateway. It also refuses a `checkout_url` that is not `https`.

If `AFTERPAY_GATEWAY_TOKEN_NEW` is missing on the server, `create-purchase` answers `503` with `Gateway token for "afterpay" is not configured on the server.`

## Return and status

Spreedly rejects `http://localhost` as a return URL. A page on `localhost` therefore sends no `redirect_url` (`getRedirectOrigin()` in `shared/utils.js` returns an empty string there), and the server uses its default return page on `PUBLIC_APP_ORIGIN`. Other hosts send their own origin. That is the same approach as the EBANX page.

`offsite-payments/handle_redirect.html` reads `transaction_token` from the return URL, loads the transaction from `GET /api/v1/transactions/:token`, and shows success, pending, processing or failure. `POST /api/v1/offsite-callback` is a stub, so no asynchronous status updates are processed.

### Capture

An approved Afterpay purchase stays `processing` until it is captured. For an Afterpay transaction in `processing`, the return page shows a **Capture payment** button. It calls `POST /api/v1/transactions/:transactionToken/capture`, and the page then shows the capture transaction's state. The capture response is the outcome of the payment, because the purchase itself stays `processing`.

- The route checks the token with `isSpreedlyToken` (`400` otherwise), reads the transaction from Core, and answers `400` unless it is on the configured Afterpay gateway (`AFTERPAY_GATEWAY_TOKEN_NEW`; `503` when that is not set). It then calls `POST /v1/transactions/:token/capture.json` for the full amount and passes Core's status and body back.
- A declined capture is a `422` that still carries the capture transaction. The page shows it as "Capture Failed" with the transaction's `message`. Any other error leaves the purchase `processing` and the button available again.
- The button is disabled while the call runs, because a repeated capture can create a second capture record.
- Partial capture, void and refund are not part of the demo.

## Environment

The Afterpay page follows the other flows: it loads the SDK with `SpreedlyUtils.loadSDKScript()` (the origin comes from `SDK_BASE_URL`, production by default) and gets auth params from `SpreedlyUtils.fetchAuthParams()`. The SDK has no payment-method-type allowlist (`setupOffsitePayment` only requires a non-empty `paymentMethodType`), so every SDK version behaves the same for `afterpay`; Core validates the type.

The server only sends purchases to the gateways it is configured with (`purchaseGateways()` in `src/coreClient.ts`). `AFTERPAY_GATEWAY_TOKEN_NEW` must be set, or `create-purchase` answers `503`.

## Testing

`test/ui/testCases/afterpay.spec.ts` covers:

- The page and its config preview, with hosted fields and Express Checkout.
- Input validation (name, email, amount).
- How the page handles purchase responses (wrong gateway, no `gateway_type`, non-https `checkout_url`, unconfigured token), with the purchase call mocked.
- The return page for succeeded, pending, failed and missing transactions, with the transaction read mocked.
- Capture on the return page: a succeeded capture, a declined capture (`422`), a refused capture that leaves the purchase `processing`, and no button for a succeeded purchase or another gateway, with the capture call mocked.
- A live redirect to Afterpay's hosted checkout. It needs a working Afterpay gateway behind the app. Approving the order on Afterpay's sandbox pages is not automated.

A page on `localhost` loads the SDK from the SDK dev servers (`:5000` / `:5173`). To test against the released SDK, serve the app on another host name such as `http://127.0.0.1:3000` (add it to `FRONTEND_ORIGINS`) and point Playwright's `baseURL` at it.
