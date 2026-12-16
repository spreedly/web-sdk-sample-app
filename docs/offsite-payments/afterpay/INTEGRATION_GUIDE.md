# Afterpay

This page shows how to accept Afterpay (buy now, pay later) with the Spreedly Web SDK's
`SpreedlyAfterpay`. The SDK adds the Afterpay checkout button and Afterpay's installment messaging
to the page. The customer approves the payment on Afterpay's hosted checkout and comes back to the
app, which shows the result and captures the payment.

The page is `src/static/afterpay/` (`index.html` and `afterpay-spreedly.js`). It works with either
SDK bundle (`?sdk=express-checkout` for Express Checkout). The demo uses USD.

For the full integration, including the backend requests to Spreedly, see the Spreedly Web SDK
**Afterpay Integration Guide**.

## What you need

Set these on the server (for example in `.env`):

| Variable | Description |
|----------|-------------|
| `AFTERPAY_GATEWAY_TOKEN_NEW` | Token of your Spreedly Afterpay gateway. Required for purchases. |
| `AFTERPAY_MERCHANT_ID`, `AFTERPAY_SECRET_KEY` | Your Afterpay API credentials, the same ones your Spreedly Afterpay gateway uses. Used only on the server, to read your Afterpay settings. |
| `AFTERPAY_ENVIRONMENT` | `sandbox` (default) or `production`, matching those credentials. |
| `AFTERPAY_PLACEMENT_ID_PRODUCT`, `AFTERPAY_PLACEMENT_ID_CART` | Optional. Placement IDs from Afterpay's Business Hub (On-Site Messaging), if you styled your messaging there. |

Without the Afterpay credentials the page still works: the button creates the payment and the SDK
shows a standard installment message instead of Afterpay's own messaging.

## How the page works

1. The page loads the Spreedly SDK and creates `SpreedlyAfterpay` with your Afterpay gateway token,
   fresh Spreedly auth details, `getAfterpayConfig` and the order amount.
2. `getAfterpayConfig` calls this app's `GET /api/v1/afterpay/merchant-config`, which returns your
   Afterpay settings (see below).
3. The SDK shows Afterpay's messaging below the order total (`mountMessaging` with
   `pageType: 'cart'`) and the Afterpay button (`mountButton`) with the type and color chosen on the
   page. The button is hidden when the amount is outside your Afterpay limits.
4. When the customer clicks the button, the SDK creates the Afterpay payment method with the name,
   email and country from `getCustomer`.
5. The SDK calls `createCheckout` with the payment method token. It asks
   `POST /api/v1/create-purchase` for the purchase and returns its `checkout_url`, and the SDK
   sends the customer to Afterpay.
6. Afterpay sends the customer back to `offsite-payments/handle_redirect.html`, which shows the
   result and offers **Capture payment**.

```javascript
const afterpay = new SpreedlyAfterpay({
  environmentKey,
  gatewayToken,                       // GET /api/v1/afterpay/gateway
  getAuthDetails,                     // fresh Spreedly auth details for every request
  getAfterpayConfig: () => axios.get('/api/v1/afterpay/merchant-config').then(r => r.data),
  amount: '50.00',
});
await afterpay.mountMessaging('spreedly-afterpay-messaging', { pageType: 'cart' });
await afterpay.mountButton('spreedly-afterpay-button', {
  getCustomer,
  createCheckout,
  buttonType: 'checkout',   // 'checkout', 'continue', 'pay' or 'buy'
  buttonColor: 'black',     // 'black' or 'green'
});
```

On a product page you would use `pageType: 'product'` below the product price.

### Button type and color

The **Button type** and **Button color** pickers show Afterpay's official buttons ("Checkout with",
"Continue with", "Pay with", "Buy with", in black or green). Changing one draws the button again.
The button image loads from `https://static.afterpaycdn.com`, so allow it in your Content Security
Policy (`img-src`).

## Server routes

### `GET /api/v1/afterpay/merchant-config`

Calls Afterpay's `GET /v2/configuration?include=publicid&include=paybyinstallment` with
`AFTERPAY_MERCHANT_ID` and `AFTERPAY_SECRET_KEY`, caches the answer for a day as Afterpay
recommends, and returns only public values:

```json
{ "environment": "sandbox", "mpid": "...", "currency": "USD", "minAmount": "1.00", "maxAmount": "2000.00" }
```

`placementIds` is added when you set placement IDs. The secret key never leaves the server.
Without credentials the route answers `503`. If Afterpay's API fails it answers `502`.

### `GET /api/v1/afterpay/gateway`

Returns the Afterpay gateway token for the page. A gateway token identifies the gateway; it
doesn't authorize anything by itself.

### `POST /api/v1/create-purchase`

Creates the purchase on the Afterpay gateway:

```javascript
// Inside createCheckout(token)
const { data } = await axios.post('/api/v1/create-purchase', {
  gateway: 'afterpay',
  transaction: {
    payment_method_token: token,
    amount: 5000, // cents
    currency_code: 'USD',
    redirect_url: 'https://your-app.example/offsite-payments/handle_redirect.html', // optional
  },
});

if (data.transaction.gateway_type !== 'afterpay') throw new Error('Wrong gateway');
return data.transaction.checkout_url;
```

- The server sets `callback_url` itself and only accepts a `redirect_url` on one of this app's
  origins (`400` otherwise). Without `redirect_url` it uses its own return page on
  `PUBLIC_APP_ORIGIN`.
- Spreedly needs a return URL it can reach over `https`, so when the app runs on `http://localhost`
  the page leaves out `redirect_url` and the server's return page is used.
- The page checks `gateway_type` so a misconfigured gateway token can never send the customer
  somewhere other than Afterpay. The SDK only follows an `https` `checkout_url`.
- Without `AFTERPAY_GATEWAY_TOKEN_NEW` the route answers `503`.

### `POST /api/v1/transactions/:transactionToken/capture`

Captures the full amount of an Afterpay purchase. It only accepts transactions on the configured
Afterpay gateway (`400` otherwise).

## Return page and capture

`offsite-payments/handle_redirect.html` reads `transaction_token` from the URL, loads the
transaction from `GET /api/v1/transactions/:token`, and shows success, pending, processing or
failure.

An approved Afterpay purchase stays `processing` until it is captured. For an Afterpay purchase in
`processing`, the page shows **Capture payment**. The capture response is the outcome of the
payment, because the purchase itself stays `processing`.

- A declined capture shows as "Capture Failed" with the reason Afterpay gave.
- Any other error leaves the purchase `processing` and the button available again.
- The button is disabled while the capture runs, because a repeated capture can create a second
  capture record.

The demo doesn't process Spreedly's callbacks, and it doesn't do partial captures, voids or
refunds. In your integration, handle callbacks as the source of truth for the order (see the
Afterpay Integration Guide).

## Tests

`test/ui/testCases/afterpay.spec.ts` covers:

- The page with both SDK bundles, showing the button and the standard installment message when the
  server has no Afterpay credentials.
- Afterpay's messaging with your Afterpay settings, and the button hidden outside your limits.
- What happens when the purchase fails, runs on another gateway or returns a non-`https`
  `checkout_url`.
- The return page for succeeded, pending, failed and missing transactions.
- Capture: a succeeded capture, a declined capture, a failed capture that can be retried, and no
  capture for a succeeded purchase or another gateway.
- A real redirect to Afterpay's checkout, which needs a working Afterpay gateway. Approving the
  order on Afterpay's pages is not automated.

Most tests replace the server calls, so they don't need Afterpay credentials.
