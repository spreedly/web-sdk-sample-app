# Afterpay Integration Guide

This guide covers accepting Afterpay (buy now, pay later) with the Spreedly Web SDK.

## Overview

`SpreedlyAfterpay` adds the Afterpay checkout button and Afterpay's installment messaging ("or 4
interest-free payments of $12.50 with Afterpay") to your page, so you don't build either yourself.
The payment runs on Spreedly's Afterpay gateway: the customer approves it on Afterpay's hosted
checkout and returns to your site.

```
1. Your page      await SpreedlyAfterpay.load({ environmentKey, getAuthDetails, getAfterpayConfig, amount })
2. Your backend   getAfterpayConfig → your Afterpay settings from Afterpay's GET /v2/configuration
3. Your page      the SDK shows Afterpay's messaging and the Afterpay button
4. Customer       clicks the button → the SDK creates an `afterpay` payment method
5. Your backend   createCheckout(token) → POST /v1/gateways/{afterpay_gateway}/purchase.json
                    └─► Spreedly returns { state: "pending", checkout_url }
6. Your page      the SDK redirects the customer to checkout_url to approve on Afterpay
7. Afterpay       redirects back to your redirect_url?transaction_token=...
8. Your backend   GET /v1/transactions/{token}.json → the purchase is `processing` (approved)
9. Your backend   POST /v1/transactions/{token}/capture.json → the capture is the payment outcome
```

Your backend does three things: it returns your Afterpay settings, creates the purchase, and
captures the payment. Your Afterpay credentials and Spreedly access secret stay on your server.

## Prerequisites

- A US Afterpay merchant account (USD). `SpreedlyAfterpay` doesn't offer Afterpay in other
  currencies yet (see [Supported countries and currencies](#supported-countries-and-currencies)).
- A Spreedly account with an **Afterpay gateway** (`gateway_type: afterpay`), configured with your
  Afterpay merchant ID and secret key. Use `sandbox: true` while testing. Your backend also uses
  that merchant ID and secret key in Step 1.
- Your Spreedly environment key and access secret, on your backend.
- An endpoint on your backend that returns fresh Spreedly authentication details
  (`environment_key`, `certificate_token`, `nonce`, `timestamp`, `signature`). See the
  [General Offsite guide](../general/INTEGRATION_GUIDE.md), Step 2.

### Create the Afterpay gateway (one time, from your backend)

```javascript
const response = await fetch('https://core.spreedly.com/v1/gateways.json', {
  method: 'POST',
  headers: {
    'Authorization': 'Basic ' + btoa(`${ENVIRONMENT_KEY}:${ACCESS_SECRET}`),
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    gateway: {
      gateway_type: 'afterpay',
      merchant_id: AFTERPAY_MERCHANT_ID,
      secret_key: AFTERPAY_SECRET_KEY,
      sandbox: true
    }
  })
});

const { gateway } = await response.json();
// Keep gateway.token. You use it for every Afterpay purchase.
```

Keep the secret key on your backend. Never put it in page code.

---

## Step 1: Return your Afterpay settings (backend)

Afterpay's messaging needs your merchant identifier (MPID), and the button needs your order limits.
Afterpay's `GET /v2/configuration` returns both. It needs your Afterpay merchant ID and secret key
(HTTP Basic auth) and a `User-Agent` header, so call it from your backend. Cache the answer for
about a day, as Afterpay recommends, and return only these public values:

```javascript
// Node/Express. Keep AFTERPAY_MERCHANT_ID and AFTERPAY_SECRET_KEY on the server only.
const AFTERPAY_API = 'https://global-api-sandbox.afterpay.com'; // production: https://global-api.afterpay.com
const ENVIRONMENT = 'sandbox';                                    // 'production' with the production URL
let cached = null;

app.get('/api/afterpay-config', async (req, res) => {
  if (!cached || Date.now() - cached.at > 24 * 60 * 60 * 1000) {
    const response = await fetch(
      `${AFTERPAY_API}/v2/configuration?include=publicid&include=paybyinstallment`,
      {
        headers: {
          Authorization:
            'Basic ' + Buffer.from(`${AFTERPAY_MERCHANT_ID}:${AFTERPAY_SECRET_KEY}`).toString('base64'),
          'User-Agent': `YourStore/1.0 (Merchant/${AFTERPAY_MERCHANT_ID})`,
          Accept: 'application/json'
        }
      }
    );
    if (!response.ok) return res.status(502).json({ error: 'Afterpay configuration unavailable' });
    const c = await response.json();
    // Pay-in-4 limits when Afterpay returns them; the top-level maximum can be the Pay Monthly one.
    const limits = c.payByInstallment ?? c;
    cached = {
      at: Date.now(),
      body: {
        environment: ENVIRONMENT,
        mpid: c.publicId,
        currency: c.maximumAmount.currency,
        minAmount: limits.minimumAmount?.amount,
        maxAmount: limits.maximumAmount?.amount
        // placementIds: { product: '...' }  // optional, see "Where to show messaging"
      }
    };
  }
  res.json(cached.body); // never the secret key
});
```

| Field | Value |
|-------|-------|
| `environment` | `'sandbox'` or `'production'`: the Afterpay API you called. It must match the MPID. |
| `mpid` | `publicId` (needs `include=publicid`). |
| `currency` | `maximumAmount.currency`: your Afterpay account's currency. |
| `minAmount`, `maxAmount` | `payByInstallment.minimumAmount.amount` and `maximumAmount.amount` (needs `include=paybyinstallment`), otherwise the top-level `minimumAmount` and `maximumAmount`. `minimumAmount` can be absent. |
| `placementIds` | Optional. Your Business Hub placement ID for product pages: `{ product }`. |

## Step 2: Create the purchase (backend)

When the customer clicks the Afterpay button, the SDK creates the payment method and calls your
`createCheckout` with its token. Create a purchase on your Afterpay gateway for your own order
total and return its `checkout_url`. Take the amount from your order on the server: anything the
page sends, such as an amount, can be changed by the shopper.

```javascript
app.post('/api/afterpay-purchase', async (req, res) => {
  const { payment_method_token, orderId } = req.body;
  const order = await findOrder(orderId); // your own order lookup

  const response = await fetch(
    `https://core.spreedly.com/v1/gateways/${AFTERPAY_GATEWAY_TOKEN}/purchase.json`,
    {
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + btoa(`${ENVIRONMENT_KEY}:${ACCESS_SECRET}`),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        transaction: {
          payment_method_token,
          amount: order.amountInCents,  // minor units, for example 5000 = 50.00
          currency_code: 'USD',
          order_id: order.id,
          description: 'Afterpay purchase',
          email: order.email,
          redirect_url: 'https://yoursite.com/afterpay/return',
          callback_url: 'https://yoursite.com/api/afterpay-callback'
        }
      })
    }
  );

  const { transaction } = await response.json();

  // Only send the customer on if the purchase ran on your Afterpay gateway.
  if (transaction.gateway_type !== 'afterpay') {
    return res.status(502).json({ error: 'Purchase was not handled by the Afterpay gateway' });
  }

  res.json({ checkout_url: transaction.checkout_url, transaction_token: transaction.token });
});
```

Spreedly returns the transaction as `pending` with a `checkout_url`:

```json
{
  "transaction": {
    "token": "ExampleTransactionToken123",
    "state": "pending",
    "succeeded": false,
    "gateway_type": "afterpay",
    "checkout_url": "https://..."
  }
}
```

| Field | Description |
|-------|-------------|
| `transaction.token` | Transaction token. Use it for status checks, capture, void and refund. |
| `transaction.state` | `pending` until the customer approves |
| `transaction.checkout_url` | Afterpay's hosted checkout. The SDK redirects the customer here. |

- `order_id` is passed to Afterpay as your reference for the order.
- `redirect_url` and `callback_url` must be public `https` URLs. Spreedly rejects
  `http://localhost`. To test from your own machine, use a deployed host or an HTTPS tunnel such
  as `ngrok http 3000`.
- The `gateway_type` check matters: a missing or wrong gateway token can run the purchase on
  another gateway.

## Step 3: Add the Afterpay button and messaging (page)

Load the Spreedly SDK. Both bundles expose `window.SpreedlyAfterpay`.

```html
<script src="https://core.spreedly.com/checkout/sdk/{version}/index.js"></script>
```

`SpreedlyAfterpay.load(config)` resolves with a new instance. With the Hosted Fields bundle, the
first call downloads the Afterpay code (`afterpay.js`) from the same place as `index.js`. It
rejects, naming the field, when the config is invalid, or when that download fails.

```javascript
const afterpay = await SpreedlyAfterpay.load({
  environmentKey: 'your_environment_key',
  getAuthDetails: () => fetch('/api/spreedly/auth-params').then(res => res.json()),
  getAfterpayConfig: () => fetch('/api/afterpay-config').then(res => res.json()),   // Step 1
  amount: '50.00'
});

afterpay.on('afterpayError', ({ code, message }) => console.error(code, message));
afterpay.on('afterpayUnavailable', ({ reason, min, max }) => { /* explain, or offer another payment option */ });

// Right below the product price.
await afterpay.mountMessaging('afterpay-messaging', { pageType: 'product' });

await afterpay.mountButton('afterpay-button', {
  buttonType: 'checkout',   // optional: 'checkout' (default), 'continue', 'pay' or 'buy'
  buttonColor: 'black',     // optional: 'black' (default) or 'green'
  // Called on click. Return details you already have; the SDK shows no form.
  // country: AU, CA, GB, NZ or US.
  getCustomer: () => ({ fullName: 'Jane Shopper', email: 'jane@example.com', country: 'US' }),
  // Called with the payment method token. Create the purchase (Step 2) and return its
  // checkout_url; the SDK then redirects the customer.
  createCheckout: token =>
    fetch('/api/afterpay-purchase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_method_token: token, orderId: 'ORDER-123' })
    }).then(res => res.json())   // { checkout_url } or { checkoutUrl }
});

// When the price changes (variant or quantity):
afterpay.setAmount('45.00');
```

### Configuration

| Option | Description |
|--------|-------------|
| `environmentKey` | Required. Your Spreedly environment key. |
| `getAuthDetails` | Required. Returns fresh Spreedly auth details. Called on each click, because each set of auth details can be used once. |
| `getAfterpayConfig` | Required for Afterpay's messaging and your order limits. Returns your Afterpay settings from your backend (Step 1). Called once per instance. |
| `amount` | Required. Order total or product price in major units: a number, or a string of digits such as `'50.00'`. |
| `currency` | Optional. ISO 4217 code of `amount`. Defaults to your Afterpay account's currency. Another currency hides the button and messaging (`CURRENCY_NOT_SUPPORTED`). |

If `getAfterpayConfig` is missing, fails or doesn't answer within 30 seconds, the button still works
without your order limits, and `mountMessaging` resolves `{ defaultMessage: true }` with a standard
installment message (nothing for an item marked ineligible). The SDK doesn't show the text of your
error. `CONFIG_INVALID` is reported when the result has no `environment`, `mpid` or `currency`, has a
`minAmount` or `maxAmount` that isn't a non-negative number (or a string of digits), has a minimum
above the maximum, or uses a currency Afterpay doesn't support. An account in a currency other than
USD gets `CURRENCY_NOT_SUPPORTED`.

The SDK waits 10 seconds for `getCustomer`, 20 seconds for `getAuthDetails` and 30 seconds for
`createCheckout`. A callback that doesn't answer in time reports `CUSTOMER_TIMEOUT`,
`AUTH_DETAILS_TIMEOUT` or `CHECKOUT_TIMEOUT`, and the button can be clicked again.

### Methods

| Method | Description |
|--------|-------------|
| `mountButton(containerId, { getCustomer, createCheckout?, buttonType?, buttonColor? })` | Shows the Afterpay button (see [The Afterpay button](#the-afterpay-button)). An unknown `buttonType` or `buttonColor` reports `MOUNT_FAILED`. Resolves `{}`, `{ unavailable }` (amount outside your limits, or another currency) or `{ error }`. |
| `mountMessaging(containerId, { pageType, itemSkus?, itemCategories?, isEligible?, cartIsEligible? })` | Shows Afterpay's messaging. `pageType` is `'product'` (see [Where to show messaging](#where-to-show-messaging)). Call it again for more placements. Resolves `{}`, `{ defaultMessage: true }`, `{ unavailable: 'CURRENCY_NOT_SUPPORTED' }` or `{ error }`. |
| `setAmount(amount)` | Updates the messaging, and hides the button outside your limits or shows it again. |
| `redirectToCheckout(url)` | Sends the customer to an `https` `checkout_url`. Use it when you listen for `afterpayTokenGenerated` and create the purchase yourself instead of passing `createCheckout`. |
| `resetButton()` | Makes the button clickable again. Without `createCheckout`, the button stays busy after `afterpayTokenGenerated` until you call `redirectToCheckout()`, so call this if you couldn't create the purchase. |
| `destroy()` | Removes the button and all messaging. |
| `on(event, callback)` | See the events below. |

### Events

| Event | Payload |
|-------|---------|
| `afterpayReady` | none. The button is on the page. |
| `afterpayUnavailable` | `{ reason: 'AMOUNT_OUT_OF_RANGE', min?, max? }` or `{ reason: 'CURRENCY_NOT_SUPPORTED', currency }`. The button is hidden. Fired for the button; `mountMessaging` returns the reason instead. |
| `afterpayButtonClicked` | none |
| `afterpayTokenGenerated` | `{ token, paymentMethodType: 'afterpay' }` |
| `afterpayMessagingReady` | none. The messaging element is on the page; Afterpay's script fills it in. |
| `afterpayError`, `afterpayMessagingError` | `{ code, message }` |

`afterpayError` codes: `CONFIG_UNAVAILABLE`, `CONFIG_INVALID`, `AUTH_DETAILS_FAILED`,
`AUTH_DETAILS_TIMEOUT`, `SCRIPT_LOAD_FAILED`, `MOUNT_FAILED`, `BUTTON_IMAGE_FAILED`,
`CUSTOMER_INVALID`, `CUSTOMER_TIMEOUT`, `TOKENIZATION_FAILED`, `CHECKOUT_FAILED`,
`CHECKOUT_TIMEOUT` and `INVALID_CHECKOUT_URL`. Messages never include the customer's details or
the text of an error thrown by your `getCustomer` or `createCheckout`.

### Where to show messaging

Show the messaging right below the product price, with `pageType: 'product'` and `amount` set to the
product price. Call `mountMessaging` again for more placements on the page.

To style the messaging (logo, text size, theme), create a Product placement in Afterpay's Business
Hub (On-Site Messaging) and return its ID from your settings endpoint as `placementIds: { product }`.
Without a placement ID, Afterpay's default look is used.

The messaging language follows your Afterpay account's currency: `en-US` for USD. There's nothing to
set.

### The Afterpay button

The button shows Afterpay's official button image, loaded from `https://static.afterpaycdn.com`.
It uses Afterpay's US (Cash App Afterpay) artwork, which is why `SpreedlyAfterpay` is USD only for now.

| `buttonType` | Button |
|--------------|--------|
| `'checkout'` (default) | Checkout with Afterpay |
| `'continue'` | Continue with Afterpay |
| `'pay'` | Pay with Afterpay |
| `'buy'` | Buy with Afterpay |

| `buttonColor` | Button |
|---------------|--------|
| `'black'` (default) | Black background with Afterpay's colored logo |
| `'green'` | Afterpay green background with a black logo |

The button is a real `<button>` (Tab, Enter and Space work) whose accessible name matches its
wording, for example "Pay with Afterpay". It shows Afterpay's artwork at 48px high, as in Afterpay's
own embed code, and keeps its shape. Don't resize, recolor or restyle it: Afterpay's merchant
guidelines govern how it looks.

After a click the button is dimmed and stays that way while the customer is sent to Afterpay, so a
second click can't start a second checkout. It becomes clickable again if something fails, or if the
customer comes back to the page from the browser's cache.

If the image can't load (for example because your Content Security Policy blocks it), the button is
hidden and `afterpayError` reports `BUTTON_IMAGE_FAILED`, because Afterpay asks for its artwork to be
used as supplied.

Outside your Afterpay limits the button is hidden, because Afterpay rejects those checkouts. Listen
for `afterpayUnavailable` to tell the customer why.

### Content Security Policy

Allow Afterpay's resources in your Content Security Policy:

| Directive | Source | For |
|-----------|--------|-----|
| `script-src` | The Spreedly SDK directory, not just `index.js` | With Hosted Fields, `afterpay.js` next to `index.js` |
| `img-src` | `https://static.afterpaycdn.com` | The Afterpay button image |
| `script-src` | `https://js.squarecdn.com` (production), `https://js-sandbox.squarecdn.com` (sandbox) | Afterpay's messaging, plus the hosts that script uses |

If Afterpay's messaging script doesn't load within 10 seconds, `mountMessaging` reports
`SCRIPT_LOAD_FAILED`.

Afterpay's script reads your settings once per page load. If your MPID or currency changes (for
example a new Afterpay account), reload the page.

## Step 4: Handle the return

The customer approves or cancels on Afterpay, then returns to your `redirect_url` with the
transaction token:

```
https://yoursite.com/afterpay/return?transaction_token=ExampleTransactionToken123
```

Always check the result with Spreedly from your backend. Don't rely on the redirect alone.

After the customer approves, the purchase is `processing`, not `succeeded`. Show a "payment is
being processed" state and capture the payment from your backend (see
[After the purchase](#after-the-purchase-capture-void-and-refund)).

```javascript
app.get('/api/transactions/:transactionToken', async (req, res) => {
  const response = await fetch(
    `https://core.spreedly.com/v1/transactions/${req.params.transactionToken}.json`,
    { headers: { 'Authorization': 'Basic ' + btoa(`${ENVIRONMENT_KEY}:${ACCESS_SECRET}`) } }
  );

  const { transaction } = await response.json();
  res.json({ state: transaction.state, succeeded: transaction.succeeded, message: transaction.message });
});
```

## Step 5: Handle callbacks

Spreedly also POSTs to your `callback_url` when the transaction state changes. Use it as the source
of truth for the order, because the customer can close the browser before the redirect. Respond
with `200 OK` quickly, verify the signed fields or fetch the transaction from Spreedly, and handle
repeated callbacks idempotently. See the [General Offsite guide](../general/INTEGRATION_GUIDE.md),
Step 8.

---

## After the purchase: capture, void and refund

Manage the Afterpay transaction from your backend with the transaction token.

An approved purchase stays `processing` until you capture it. Capture creates a separate
transaction, and the purchase itself stays `processing`, so the **capture response** is the outcome
of the payment. A declined capture is a `422` that still carries the capture transaction. Don't
retry automatically, because a repeated capture can create a second capture record.

| Action | Request |
|--------|---------|
| Capture | `POST /v1/transactions/{token}/capture.json` (optional `amount` for a partial capture) |
| Void | `POST /v1/transactions/{token}/void.json` |
| Refund | `POST /v1/transactions/{token}/credit.json` (omit `amount` for a full refund) |

All amounts are in minor units. For a refund you can send
`gateway_specific_fields.afterpay.request_id` so a retried request doesn't refund twice.

Afterpay authorizations expire 13 days after approval and are then voided automatically. A voided
order can't be reopened. Create a new purchase instead.

## Supported countries and currencies

`SpreedlyAfterpay` offers Afterpay for US merchant accounts in USD. Afterpay hosts button artwork
for the US only, and its other regions use a different brand (Clearpay in the UK) and wording, so
for an account in AUD, NZD, CAD or GBP the button and messaging stay hidden
(`CURRENCY_NOT_SUPPORTED`).

The customer's `country` must be AU, CA, GB, NZ or US; anything else is reported as
`CUSTOMER_INVALID` before Spreedly is called. A customer whose Afterpay account is in a different
country than your Afterpay account can be rejected by Afterpay.

## Error handling

- **On the page:** `afterpayError` reports problems with your settings, the payment method,
  `createCheckout`, or a callback that didn't answer in time (see [Events](#events)).
  `afterpayUnavailable` means Afterpay can't be offered for this amount or currency.
- **On your backend:** errors creating the purchase, and declined, expired or invalid checkouts,
  come from Spreedly's API. Check `transaction.state` and `transaction.message`.

## Testing

Create the gateway with `sandbox: true`, use your Afterpay sandbox credentials for Step 1, and set
`environment: 'sandbox'`. Click the Afterpay button, approve the order on Afterpay's sandbox
checkout, and capture it from your backend.

The Spreedly Web SDK sample app has a working Afterpay page with the backend endpoints from this
guide.

## What this guide does not cover

- **Cash App Pay.** It runs on the same Afterpay gateway but is a separate flow; see the
  [Cash App Pay Integration Guide](../../cash-app-pay/INTEGRATION_GUIDE.md).
- **A popup checkout.** Spreedly returns a `checkout_url` for a full-page redirect.
