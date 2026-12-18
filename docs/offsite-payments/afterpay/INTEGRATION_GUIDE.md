# Afterpay

This page shows how to accept Afterpay (buy now, pay later) with the Spreedly Web SDK's
`SpreedlyAfterpay`. The SDK adds the Afterpay checkout button and Afterpay's installment messaging
to the page. The customer approves the payment on Afterpay's hosted checkout and comes back to the
app, which shows the result and captures the payment.

The page is `src/static/afterpay/` (`index.html` and `afterpay-spreedly.js`). It works with either
SDK bundle (`?sdk=express-checkout` for Express Checkout). The demo uses USD: `SpreedlyAfterpay`
supports US Afterpay accounts.

For the full integration, including the backend requests to Spreedly, see the Spreedly Web SDK
**Afterpay Integration Guide**.

## What you need

On the server:

- Your Spreedly Afterpay gateway token, to create purchases.
- Your Afterpay merchant ID and secret key, the same ones your Spreedly Afterpay gateway uses, to
  read your Afterpay settings. They stay on your server. Use sandbox credentials while testing.
- Optional: your Product placement ID from Afterpay's Business Hub (On-Site Messaging), if you
  styled your messaging there.

The [README](../../../README.md#setup) lists the settings to add to `.env`.

Without the Afterpay credentials the page still works: the button creates the payment and the SDK
shows a standard installment message instead of Afterpay's own messaging.

## How the page works

1. The page loads the Spreedly SDK and calls `SpreedlyAfterpay.load()` with your Spreedly environment
   key, fresh Spreedly auth details, `getAfterpayConfig` and the order amount. The gateway token
   stays on the server, which uses it to create the purchase.
2. `getAfterpayConfig` calls this app's `GET /api/v1/afterpay/merchant-config`, which returns your
   Afterpay settings (see below).
3. The SDK shows Afterpay's messaging below the order total (`mountMessaging` with
   `pageType: 'product'`) and the Afterpay button (`mountButton`) with the type and color chosen on the
   page. The button is hidden when the amount is outside your Afterpay limits.
4. When the customer clicks the button, the SDK creates the Afterpay payment method with the name,
   email and country from `getCustomer`.
5. The SDK calls `createCheckout` with the payment method token. It asks
   `POST /api/v1/create-purchase` for the purchase and returns its `checkout_url`, and the SDK
   sends the customer to Afterpay.
6. Afterpay sends the customer back to `offsite-payments/handle_redirect.html`, which shows the
   result and offers **Capture payment**.

```javascript
const afterpay = await SpreedlyAfterpay.load({
  environmentKey,
  getAuthDetails,                     // fresh Spreedly auth details, fetched on each click
  getAfterpayConfig: () => axios.get('/api/v1/afterpay/merchant-config').then(r => r.data),
  amount: '50.00',
});
await afterpay.mountMessaging('spreedly-afterpay-messaging', { pageType: 'product' });
await afterpay.mountButton('spreedly-afterpay-button', {
  getCustomer,
  createCheckout,
  buttonType: 'checkout',   // 'checkout', 'continue', 'pay' or 'buy'
  buttonColor: 'black',     // 'black' or 'green'
});
```

### Button type and color

The **Button type** and **Button color** pickers show Afterpay's official buttons ("Checkout with",
"Continue with", "Pay with", "Buy with", in black or green). Changing one draws the button again.
The button image loads from `https://static.afterpaycdn.com`, so allow it in your Content Security
Policy (`img-src`). If the image can't load, the button is hidden and the page shows that Afterpay
couldn't be loaded.

## Server routes

### `GET /api/v1/afterpay/merchant-config`

Calls Afterpay's `GET /v2/configuration?include=publicid&include=paybyinstallment` with your
Afterpay merchant ID and secret key, caches the answer for a day as Afterpay recommends, and
returns only public values:

```json
{ "environment": "sandbox", "mpid": "...", "currency": "USD", "minAmount": "1.00", "maxAmount": "2000.00" }
```

`placementIds` is added when you set a placement ID. Without credentials the route answers `503`. If Afterpay's API fails it answers `502`.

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
  origins (`400` otherwise). Without `redirect_url` it uses its own return page on this app's
  public origin.
- Spreedly rejects `http://localhost` return URLs, so on `localhost` the page leaves out
  `redirect_url` and the server's return page is used.
- The page checks `gateway_type`, because a wrong gateway token can run the purchase on another
  gateway.
- It only accepts a whole number of cents from 1 to 20500 in USD (`422` otherwise). Your own
  server should charge its order total, not an amount from the browser.
- Without your Afterpay gateway token the route answers `503`.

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

- A declined capture shows as "Capture Failed" with the capture transaction's message.
- Any other error leaves the purchase `processing` and the button available again.
- Capture each purchase only once. The server records every capture it sends and answers `409` to
  a repeat, and the page shows "Capture Already Sent" instead of the button. This includes a
  capture that timed out, because it may have gone through: check the transaction in Spreedly.
- The demo keeps this record in memory, so it is cleared when the server restarts. In your
  integration, store it with the order.
- Capture promptly: Afterpay voids an approved purchase automatically 13 days after approval, and
  a voided order can't be reopened.

The demo doesn't process Spreedly's callbacks, and it doesn't do partial captures, voids or
refunds. In your integration, handle callbacks as the source of truth for the order (see the
Afterpay Integration Guide).
