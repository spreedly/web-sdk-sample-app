# Cash App Pay — Integration Guide

Add **Cash App Pay** (Block, Inc.) to your checkout with the Spreedly checkout SDK. The shopper
approves the payment in Cash App: by scanning a QR code on desktop, or in the Cash App app on
mobile. The SDK hands you the approval, which includes the Cash App **grant ID**. You then call
`tokenize()` with the shopper's details, and the SDK creates a **Spreedly payment method**
(`payment_method_type: cash_app_pay`) and gives you its token. Your server charges the token and
grant ID through your Afterpay gateway.

## What you'll need

- **Cash App Pay partner onboarding** — a Client ID (`CAS-CI_…` sandbox, `CA-CI_…` production)
  and the scope ID for the payment: your Merchant ID, or a Brand ID (`BRAND_…`). You pass it as
  `scopeId`.
- **Spreedly auth details** (`environment_key`, `certificate_token`, `nonce`, `signature`,
  `timestamp`), signed on your server, the same as for Hosted Fields or Express Checkout.
- The **shopper's details** for the payment method, which you pass to `tokenize()`: `email` is
  required; name, address and other fields are optional. Spreedly stores them on the payment
  method.
- An **Afterpay gateway** in your Spreedly environment, and a **server endpoint** that runs the
  purchase (see [Charge the token](#6-charge-the-token)).

## How the pieces fit

| Piece | Role |
|-------|------|
| **Pay Kit `pay.js`** | Block's client. **You load it**; the SDK drives `window.CashApp` |
| **Cash App Pay button / QR code** | Rendered by Pay Kit into your `renderTarget` |
| **`SpreedlyCashAppPay`** | `load(config)` gives you the instance you call: `setup`, `beginCheckout`, `tokenize`, `restart`, events. `tokenize()` creates the Spreedly payment method (`POST /v1/payment_methods.json`) |
| **Your server** | Signs auth details, then purchases with the token and grant ID (`POST /v1/gateways/{token}/purchase.json`) |

## Quick start

### 1. Load the scripts

Load Pay Kit, then a Spreedly bundle. Both the Hosted Fields and Express Checkout bundles expose
`window.SpreedlyCashAppPay`. Pay Kit must be loaded from Block's URL. The SDK doesn't bundle or host it.

The Cash App Pay code isn't part of the Hosted Fields `index.js`. `SpreedlyCashAppPay.load()`
downloads it on first use (`cashAppPay.js`, next to `index.js` on the same Spreedly host), so pages
that never call `load()` don't pay for it. If your Content Security Policy already allows
`index.js`, it allows this file too. `index.js` embeds the SHA-384 integrity hash for
`cashAppPay.js` and loads the chunk with `integrity` and `crossorigin="anonymous"`, so pinning
`index.js` with SRI (see [SECURITY.md](../../SECURITY.md#1-load-sdk-with-subresource-integrity-sri))
covers the chunk automatically — no extra hash is needed. Express Checkout has the same `load()`,
with the code already inside `express-checkout.js`.

```html
<!-- Sandbox -->
<script async src="https://sandbox.kit.cash.app/v1/pay.js"></script>
<!-- Production -->
<!-- <script async src="https://kit.cash.app/v1/pay.js"></script> -->

<script src="https://core.spreedly.com/checkout/sdk/{version}/index.js"></script>

<div id="cash-app-pay"></div>
```

`setup()` waits up to 10 seconds for `window.CashApp`, so an `async` tag is fine.

### 2. Load the instance and listen for events

```javascript
const cashApp = await SpreedlyCashAppPay.load({
  authDetails,                       // from your server
  clientId: 'CAS-CI_YOUR_CLIENT_ID',
  scopeId: 'YOUR_CASH_APP_MERCHANT_ID', // Cash App merchant ID or brand ID (BRAND_…)
  redirectURL: 'https://shop.example/checkout', // where mobile shoppers return
  renderTarget: '#cash-app-pay',
  environment: 'sandbox',
  button: { label: 'checkout', shape: 'semiround', width: 'full' }, // optional
});

cashApp.on('cashAppReady', () => {});
cashApp.on('cashAppApproved', approved => onApproved(approved)); // see step 4
cashApp.on('cashAppTokenGenerated', ({ token, grantId }) => {}); // also what tokenize() resolves to
cashApp.on('cashAppDeclined', () => {}); // to let the shopper retry, see step 4
cashApp.on('cashAppDismissed', () => {});
cashApp.on('cashAppError', ({ code, message }) => console.error(code, message));
```

`load()` rejects with an `Error` if the config is invalid or the Cash App Pay code can't be
downloaded. Each call resolves to a new instance.

Register handlers **before** `setup()`. See [Mobile redirect](#mobile-redirect).

### 3. Set up and begin checkout

```javascript
await cashApp.setup();
await cashApp.beginCheckout({ amount: 1234, currency: 'USD', referenceId: 'order-789' }); // $12.34
```

`amount` is an integer in **cents**. Only USD is supported. `beginCheckout()` creates the Cash
App customer request and renders the button.

If the cart total changes before the shopper interacts, call `beginCheckout()` again with the new
amount; the request is updated in place. A change that arrives while the first call is still
creating the request is applied once the request exists. Once the shopper has scanned the QR code
or been redirected, Pay Kit refuses changes and you get `cashAppError` / `UPDATE_REJECTED`. Call
`restart()` and then `beginCheckout()` to start over. Don't call `beginCheckout()` on the page the
shopper returns to after a mobile redirect; see [Mobile redirect](#mobile-redirect).

If `setup()` resolves `{ error }` (for example Pay Kit took longer than 10 seconds to load), you
can call it again.

### 4. The shopper approves

- **Desktop:** clicking the button shows a QR code. The shopper scans it with their phone and
  approves in Cash App.
- **Mobile:** the shopper is sent to the Cash App app, approves, and returns to `redirectURL`.

The SDK then emits `cashAppApproved` with Pay Kit's approval object, unmodified. The grant ID is
at `approved.grants.payment.grantId`, and the grant expires at `approved.grants.payment.expiresAt`.
The SDK doesn't create a payment method yet.

If the shopper declines instead (`cashAppDeclined`), or the request fails (`cashAppError` with
`CUSTOMER_REQUEST_FAILED`), call `beginCheckout()` again to let them retry: the SDK clears the
finished request and creates a new one, so you don't need `restart()` first. If they close the QR
code (`cashAppDismissed`), the request is still open and the button still works.

```javascript
cashApp.on('cashAppDeclined', async () => {
  const { error } = await cashApp.beginCheckout({ amount: 1234, currency: 'USD' });
  if (error) offerOtherPaymentMethods();
});
```

### 5. Tokenize

Call `tokenize(approved, paymentMethod)` with the approval and the shopper's details (`email` is
required). It creates the Spreedly payment method, emits `cashAppTokenGenerated`, and resolves to
`{ token, grantId, paymentMethod }`, or to `{ error }`:

```javascript
async function onApproved(approved) {
  const { token, grantId, error } = await cashApp.tokenize(approved, {
    email: emailInput.value,
    first_name: firstNameInput.value,
    last_name: lastNameInput.value,
  });
  if (!error) await chargeOnServer(token, grantId);
}
```

You can call it straight from the `cashAppApproved` handler, or later, for example when the
shopper presses your Pay button, as long as the grant hasn't expired. Once it has succeeded,
calling it again with the same approval (a handler bound twice, a retry button) resolves to the
same result without a request or an event, so one grant never creates two payment methods.

#### Why `tokenize()` is a separate call

The SDK doesn't create the payment method when the shopper approves. It hands you the approval
and waits for you to call `tokenize()`, for two reasons.

**The redirect flow loses your page state.** On mobile the shopper leaves your page for the Cash
App app and comes back to `redirectURL`, which loads the page again from scratch. Anything the
shopper typed into your form (email, name, address) is gone, and the SDK can't hold it for you
across a reload. If the SDK tokenized at approval time, it would have to do so with data it no
longer has. Because `tokenize()` is yours to call, you can restore the shopper's details after the
redirect (see [Mobile redirect](#mobile-redirect)), and use the `grantId` that Pay Kit reports
again on the return page, then ask for the payment method.

In short: approval gives you the `grantId`, and the `grantId` is all you need to carry across the
redirect. On the return page `cashAppApproved` fires again with the same grant, and only then do
you call `tokenize()` (or send the `grantId` to your server) with the details you restored.

**You choose how the payment is made.** Cash App's own documentation has you send the grant ID
(`grants.payment.grantId`) to your backend, which creates the payment once it has the grant. With
Spreedly that means a merchant can either call `tokenize()` and then their backend, or call their
backend once and have it do both. There are two ways:

1. **Tokenize in the browser, then purchase.** Call `tokenize()` to create the Spreedly payment
   method from the page, then send `token` and `grantId` to your server for the purchase (step 6).
   This is the flow this guide describes.
2. **Tokenize and purchase in one backend call.** Skip `tokenize()` and send only the `grantId`
   (plus the shopper's details) to one endpoint on your server. That endpoint creates the Spreedly
   payment method and then runs the purchase with the grant. The SDK doesn't do this for you: it is
   two Spreedly API calls that you make from your server, and the browser makes one request.

Either way the grant is used once and expires (`grants.payment.expiresAt`), so tokenize and charge
promptly.

A separate call also lets a failed tokenization be retried with the same approval, without
sending the shopper back to Cash App (see below).

`paymentMethod` takes Spreedly `payment_method` fields, in Spreedly's snake_case names. For
`cash_app_pay`, Spreedly requires two of them:

- `email` — required. You pass it.
- `country` — must be `US`, because Cash App Pay is US-only. The SDK sets it when you leave it out.

Everything else (`first_name`, `last_name`, `full_name`, `address1`, `city`, `state`, `zip`,
`phone_number`, `metadata` and so on) is optional and stored on the payment method as given;
Spreedly doesn't validate those fields for Cash App Pay. For the full list, see Spreedly's
[Create payment method](https://developer.spreedly.com/reference/create-payment-method) reference.
`payment_method_type` is always `cash_app_pay`.

The SDK checks `email` and `country` before it sends anything. A missing `email` or a `country`
other than `US` fails with `cashAppError` / `INVALID_PAYMENT_METHOD` and makes no request, so your
auth details aren't used up: fix the fields and call `tokenize()` again with the same approval. A
field Spreedly rejects comes back as `TOKENIZATION_FAILED` with Spreedly's `errors`.

The SDK creates the payment method from your page with your signed auth details:

```http
POST https://core.spreedly.com/v1/payment_methods.json

{
  "payment_method": {
    "email": "shopper@example.com",
    "first_name": "Jane",
    "last_name": "Shopper",
    "country": "US",
    "payment_method_type": "cash_app_pay",
    "from": "web/fields",
    "v": "…"
  },
  "environment_key": "…", "certificate_token": "…", "nonce": "…", "signature": "…", "timestamp": "…"
}
```

The grant isn't part of this request. `from` and `v` are the SDK's integration and version tags
(`web/fields` from Hosted Fields, `web/form` from Express Checkout), as for Google Pay.

If `tokenize()` fails with `TOKENIZATION_FAILED`, the request may have used the `nonce`. Fix the
fields Spreedly rejected, pass new auth details to `updateAuthDetails()`, and call `tokenize()`
again with the same approval. The shopper doesn't need to approve again while the grant is valid.

### 6. Charge the token

Send `token` and `grantId` to your server. Your server runs the purchase on your Afterpay gateway
with your Spreedly access secret, passing the grant in `gateway_specific_fields`:

```http
POST https://core.spreedly.com/v1/gateways/{afterpay_gateway_token}/purchase.json
Authorization: Basic base64(environment_key:access_secret)

{
  "transaction": {
    "payment_method_token": "{token}",
    "amount": 5000,
    "currency_code": "USD",
    "order_id": "order-789",
    "description": "Cash App Pay purchase",
    "gateway_specific_fields": {
      "afterpay": {
        "grant_id": "{grantId}",
        "popup_origin_url": "https://shop.example"
      }
    }
  }
}
```

`amount` is in cents and should match the amount the shopper approved. Take it from your own
order record on the server, not from the request your page sends, so a shopper can't change it
(see [A returning page can't change the request](#a-returning-page-cant-change-the-request)). `popup_origin_url` is the
origin of your checkout page. The grant is single-use and short-lived (`grants.payment.expiresAt`
on `cashAppApproved`), so tokenize and charge promptly. Treat the grant ID and the approval's
customer ID (`customerProfile.id`) like the token: send them only to your server, and don't log
them.

## Mobile redirect

On mobile the shopper leaves your page. When they come back to `redirectURL`, load an instance
again with the same config, register handlers, and call `setup()`. Pay Kit reports the approval
almost immediately after it initializes, and `cashAppApproved` fires without another
`beginCheckout()`. Tokenize from there as usual:

```javascript
// on the redirectURL page
const cashApp = await SpreedlyCashAppPay.load(sameConfig);
cashApp.on('cashAppApproved', async approved => {
  const { token, grantId, error } = await cashApp.tokenize(approved, shopperDetails);
  if (!error) await chargeOnServer(token, grantId);
});
await cashApp.setup();
// No beginCheckout() here: the shopper has already approved.
```

Don't call `beginCheckout()` on this page while the approval waits for `tokenize()`: it fails with
`cashAppError` / `UPDATE_REJECTED` and doesn't change the approved request. If your page shares
code with the checkout page, check for `cash_request_id` in the URL (or wait for
`cashAppApproved`) before you call it.

Pointing `redirectURL` at the checkout page itself works well: the same code handles both cases.
`redirectURL` must be `https` (http is allowed only on `localhost` for development).

### A returning page can't change the request

When Cash App sends the shopper back, it adds a `cash_request_id` query parameter to the URL.
Pay Kit reads it on initialization to tell whether this page load continues an earlier customer
request, and if so it reports that request's approval as soon as `setup()` has initialized it. The
request is already approved, so its `amount` and `referenceId` can't change: while that approval
waits for `tokenize()`, `beginCheckout()` fails with `cashAppError` / `UPDATE_REJECTED` and
resolves to `{ error }`, whether it comes from your page load or from a change to your cart.

So, on a return page:

- Don't call `beginCheckout()`, and don't let the shopper edit the total or reference. If they
  must, call `restart()` and then `beginCheckout()`, which creates a new request that the shopper
  has to approve again.
- To start a fresh checkout, load your page without `cash_request_id` in the URL. Reloading the page
  with the parameter still in it resumes the old request.
- Approval arrives as usual. Call `tokenize()` with it and the restored shopper details.

The SDK doesn't read `cash_request_id` itself; it refuses `beginCheckout()` because it holds an
approval that hasn't been tokenized.

#### Why this matters: the shopper comes back to your page

The return page is a fresh page load whose URL and `sessionStorage` the shopper can edit, so a
value you restore from them (an amount, a `referenceId`, a cart) can't be trusted. Pay Kit's
rule narrows this in one place: once a request is continued and approved, the SDK refuses to
change the `amount` or `referenceId` of that request and emits `cashAppError` / `UPDATE_REJECTED`. Treat that as
a safeguard in the browser, not as your only check:

- The SDK's rejection happens in the shopper's browser. It doesn't stop anyone from sending your
  server a different amount.
- Your server should price the order itself (from the cart or order it holds for this shopper) and
  charge that amount, not an `amount` or `referenceId` sent by the page. Compare it with the
  `referenceId` on `cashAppApproved` if you set one.
- Don't put the amount in the `redirectURL` or in anything else the shopper can edit on return.
- Handle `UPDATE_REJECTED` in your `cashAppError` handler: show the shopper the original total,
  or call `restart()` and `beginCheckout()` to start a new request.

## Cash App Pay inside Express Checkout

`SpreedlyExpressCheckout` draws the Cash App Pay button above its card form when
`expressCheckout()` is given a `cashApp` option. It takes the same configuration as
`SpreedlyCashAppPay.load()` except `authDetails`, which the form already has, and `renderTarget`,
which the form owns. `amount` is required, in cents, so the button is drawn by `expressCheckout()`
itself. `button.width` defaults to `'full'`.

Your page still loads Pay Kit. Pass `parentContainerId` so the form is embedded. Express Checkout's
own dialog mode (no `parentContainerId`) opens the card form without the button and fires
`cashAppError` with `DEVELOPER_ERROR`. For a modal, embed the form in your own dialog, and make
that container visible before `expressCheckout()`. Give it a height that fits the button row plus
the form.

```javascript
const checkout = new SpreedlyExpressCheckout(authDetails);

checkout.on('cashAppApproved', async approved => {
  const { token, grantId, error } = await checkout.tokenizeCashApp(approved, {
    email: 'shopper@example.com',
    first_name: 'Jane',
    last_name: 'Shopper',
  });
  if (!error) await chargeOnServer(token, grantId);
});
checkout.on('tokenGenerated', () => {
  // A card entered in the form. Not a Cash App payment method.
});

checkout.expressCheckout({
  parentContainerId: 'payment-container',
  uiConfig: { textConfig: { title: 'Payment details', submitBtnText: 'Pay $42.00' } },
  cashApp: {
    clientId: 'CAS-CI_YOUR_CLIENT_ID',
    scopeId: 'YOUR_CASH_APP_MERCHANT_ID',
    redirectURL: 'https://shop.example/checkout',
    amount: 4200, // cents
    currency: 'USD',
  },
});
```

The wallet row is on your page, above the card-form iframe: the Cash App Pay button, then
"or pay with card" (`walletDividerText`). It appears once Pay Kit has rendered the button, and
`cashAppReady` fires then. Cash App results arrive on the same `cashApp*` events; card tokens
still arrive on `tokenGenerated`. Register the listeners before `expressCheckout()`.

On a mobile redirect return, call `expressCheckout({ cashApp })` during page load, with the same
`cashApp` options. Pay Kit reports the approval as soon as it initializes, so Express Checkout
doesn't start a new request or draw the button: `cashAppApproved` fires (it can come before
`cashAppReady`), and you call `tokenizeCashApp()` with the restored shopper details.

The card form and the Cash App Pay button share one set of auth details, and each set works for
one request to Spreedly. Whichever tokenizes first, a card or Cash App, uses the `nonce`. If the
shopper then tries the other one, get new auth details from your backend and call
`updateAuthDetails()` first.

`googlePay` and `cashApp` can both be set. The row then has Google's button, then the Cash App
Pay button, then the one divider.

| Method | What it does |
|--------|----------------|
| `tokenizeCashApp(approved, paymentMethod)` | Same as [`tokenize()`](#5-tokenize). The card form's fields are not used. With no Cash App Pay instance (no `cashApp` option, or it was disabled), it resolves `{ error }` and fires `cashAppError` with `DEVELOPER_ERROR`. |
| `restartCashApp()` | Clears the current request and draws the button again for a new one, with the current `cashApp` amount. The button is hidden until the new request is ready and removed (with `cashAppError`) if it can't start. The card form stays. For example, call it on `cashAppDeclined` to let the shopper try again. |
| `updateAuthDetails(authDetails)` | Replaces the auth details of the card form and the Cash App Pay button together. Call it after `TOKENIZATION_FAILED`, then `tokenizeCashApp()` again with the same approval. |

An invalid `cashApp` option does not throw. The card form still mounts, and `cashAppError` fires
with `DEVELOPER_ERROR`. `close()`, a successful `setRecache()`, and another `expressCheckout()`
call remove the button. `close()` clears the Cash App Pay request even when your container is
already gone (a single-page app that unmounted it), so a QR code scanned later doesn't reach your
page.

## Single-page apps

Call `restart()` when the shopper navigates away from checkout, and `destroy()` when you no
longer need the instance. While a request is open, Pay Kit allows a new customer request only
after `restart()`; after a decline, a failed request or a successful `tokenize()`,
`beginCheckout()` starts a new one by itself.

## Content Security Policy

| Directive | Sandbox | Production |
|-----------|---------|------------|
| `script-src` | `https://sandbox.kit.cash.app` | `https://kit.cash.app` |
| `connect-src` | `https://sandbox.kit.cash.app` | `https://kit.cash.app` |
| `frame-src` | `https://sandbox.kit.cash.app` | `https://kit.cash.app` |

Confirm these hosts in your browser's network panel during sandbox testing, since Pay Kit may
call other Block hosts.

Pay Kit is a versionless third-party script on your payment page, so PCI DSS 6.4.3 and 11.6.1
apply to it and SRI is not an option. See
[Script inventory and change detection](../../SECURITY.md#script-inventory-and-change-detection) in
`SECURITY.md` for how to inventory and monitor it.

## Errors

`cashAppError` carries `{ code, message, details? }`. Methods also return `{ error?: string }`.
A few results come back as `{ error }` without `cashAppError`, because nothing failed: a
`tokenize()` while another is running, a `beginCheckout()` superseded by `restart()`, and any call
after `destroy()`.

| Code | Meaning |
|------|---------|
| `SDK_LOAD_FAILED` | `window.CashApp` didn't appear within 10 s. Check the Pay Kit script tag. |
| `INITIALIZATION_FAILED` | `CashApp.pay({ clientId })` rejected, e.g. an unknown Client ID. |
| `NOT_INITIALIZED` | `beginCheckout()` before a successful `setup()`. |
| `INVALID_CHECKOUT_OPTIONS` | `amount` isn't a positive integer, `currency` isn't USD, or `referenceId` is invalid. |
| `CUSTOMER_REQUEST_FAILED` | Pay Kit rejected the customer request, or reported the request failed. |
| `RENDER_FAILED` | Pay Kit couldn't render into `renderTarget`. |
| `UPDATE_REJECTED` | A later `beginCheckout()` couldn't update the request: Pay Kit refused it (`update()` returned false) or threw, or the shopper has already approved and the approval is waiting for `tokenize()` (for example on the page reached through a redirect return). Pay Kit allows updates only until the shopper interacts (scans the QR code, is redirected). Call `restart()`, then `beginCheckout()`, or tokenize the approval. `details` carries Pay Kit's error when it threw. |
| `NOT_APPROVED` | `tokenize()` was called without the current request's `cashAppApproved` payload: before any approval, after `restart()`, or with another approval. |
| `INVALID_PAYMENT_METHOD` | `tokenize()`'s `paymentMethod` is missing or isn't an object, `email` is missing or empty, or `country` is set to something other than `US`. No request is sent, so your auth details aren't used. |
| `TOKENIZATION_FAILED` | Spreedly didn't create the payment method (e.g. it rejected a `payment_method` field). `details` is `{ message, status?, errors? }` from Spreedly's response. The request may have used the `nonce`: fix the fields if needed, pass new auth details to `updateAuthDetails()`, then call `tokenize()` again with the same approval. |
| `DEVELOPER_ERROR` | Express Checkout only. The `cashApp` option was rejected before Pay Kit: dialog mode (no `parentContainerId`), or an `amount`, `currency` or `referenceId` the form will not mount. The card form still opens. `SpreedlyCashAppPay.load()` does not emit this; it rejects. |

Configuration mistakes (missing `clientId`, bad `redirectURL`, invalid auth details) make
`load()` reject. The same mistakes on `expressCheckout({ cashApp })` do not throw: the card form
mounts and `cashAppError` fires with `DEVELOPER_ERROR`.

See [API_REFERENCE.md](./API_REFERENCE.md) for the full surface.
