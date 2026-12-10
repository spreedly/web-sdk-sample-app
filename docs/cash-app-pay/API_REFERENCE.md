# Cash App Pay — API Reference

`SpreedlyCashAppPay` is exposed as `window.SpreedlyCashAppPay` by both the Hosted Fields
(`index.js`) and Express Checkout (`express-checkout.js`) bundles. It is standalone: it doesn't
need a `SpreedlyHostedFields` or `SpreedlyExpressCheckout` instance. See the
[Integration Guide](./INTEGRATION_GUIDE.md) for the purchase your server runs.

## `SpreedlyCashAppPay.load(config)`

```javascript
SpreedlyCashAppPay.load(config: CashAppPayConfig): Promise<CashAppPayInstance>
```

Resolves to a new Cash App Pay instance. In the Hosted Fields bundle the first call downloads
`cashAppPay.js` from the same path as `index.js`; in Express Checkout the code is already in the
bundle. Rejects with an `Error` if the config is invalid (invalid `authDetails` reject before
anything is downloaded) or if the code can't be loaded. `SpreedlyCashAppPay` is not a
constructor.

TypeScript: `CashAppPayLoader` is the type of `window.SpreedlyCashAppPay`, and
`CashAppPayInstance` the type of the instance.

## Instance

### Methods

#### `on(event, callback)`

Registers a callback for one of the [events](#events). Unknown event names are ignored with a
logged warning.

#### `setup(): Promise<CashAppPaySetupResult>`

Waits (up to 10 s) for the merchant-loaded Pay Kit, calls `CashApp.pay({ clientId })`, starts
listening for Pay Kit events and emits `cashAppReady`. Resolves `{}` or `{ error }`. After a
success, calling it again returns the same result. After a failure (for example Pay Kit loaded
later than 10 s), calling it again tries again.

#### `beginCheckout(options): Promise<CashAppPayCheckoutResult>`

First call: creates the Pay Kit customer request and renders the button into `renderTarget`.
Later calls: update the amount / `referenceId` of the current request. Resolves `{}` or
`{ error }`. A call made while the first one is still creating the request resolves `{}`, and its
options are applied once the request exists (only the latest, if there are several); if Pay Kit
refuses them, `cashAppError` fires.

Pay Kit allows an update only until the shopper interacts. After that, `cashAppError` fires with
`UPDATE_REJECTED` and the call resolves `{ error }`; call `restart()` to start a new request. The
same happens while an approval is waiting for `tokenize()`, which is the case on the `redirectURL`
page after a mobile redirect: the approval arrives after `setup()`, so don't call `beginCheckout()`
there. This is a browser-side safeguard only: your server must still price the order itself. See
[Mobile redirect](./INTEGRATION_GUIDE.md#mobile-redirect) and
[A returning page can't change the request](./INTEGRATION_GUIDE.md#a-returning-page-cant-change-the-request).

After the shopper declines, after the request fails (`cashAppError` with
`CUSTOMER_REQUEST_FAILED`), and after a successful `tokenize()`, the next call creates a new
request; you don't need `restart()` first. A dismissed QR code keeps the request.

| Option | Type | Required | Description |
|--------|------|----------|-------------|
| `amount` | `number` | Yes | Positive integer in cents (`1234` = $12.34). |
| `currency` | `'USD'` | No | Defaults to USD, the only supported currency. |
| `referenceId` | `string` | No | Your order or cart ID, at most 1024 characters. Overrides the config value. |

#### `tokenize(approved, paymentMethod): Promise<CashAppPayTokenizeResult>`

Creates a Spreedly `cash_app_pay` payment method (`POST /v1/payment_methods.json` with your auth
details) for an approved request. Call it after `cashAppApproved`, with that event's payload. It
emits `cashAppTokenGenerated` or `cashAppError`, and resolves to the same
`{ token, grantId, paymentMethod }`, or to `{ error }`.

| Argument | Type | Description |
|----------|------|-------------|
| `approved` | `CashAppPayApprovedEvent` | The `cashAppApproved` payload. Its `grants.payment.grantId` must be the current request's grant, or you get `NOT_APPROVED`. |
| `paymentMethod` | `CashAppPayPaymentMethodData` | Required. Spreedly `payment_method` fields; `email` is required. See [Payment method fields](#payment-method-fields). |

Before any request, the SDK checks that `paymentMethod` is an object with a non-empty `email`, and
that `country`, if set, is `US`. Otherwise `cashAppError` fires with `INVALID_PAYMENT_METHOD`, the
call resolves `{ error }`, and your auth details aren't used, so you can fix the fields and call
again with the same approval. Spreedly validates the rest: a rejected field comes back as
`TOKENIZATION_FAILED` with Spreedly's `errors` in `details`. The top-level fields are copied
when you call `tokenize()`, so changing them afterwards doesn't affect the request. Nested objects such as `metadata` are shared, not copied, so don't change them until `tokenize()` resolves. The
grant is not sent to Spreedly.

A call made while another is still running resolves `{ error }` without a request or an event.
After a success, calling `tokenize()` again with the same approval (a handler bound twice, a
retry button) resolves to the same `{ token, grantId, paymentMethod }` without a request or an
event, so one grant never creates two payment methods.

`tokenize()` is separate from approval because a mobile redirect reloads your page and loses the
shopper's form data: you restore it and, once `cashAppApproved` fires again on the return page with
the same `grantId`, tokenize. As Cash App's documentation has you send the grant to your backend,
you can either call `tokenize()` and then your server for the purchase, or skip it and send the
`grantId` to your server, which creates the payment method and runs the purchase in one call. Take
the purchase amount from your own order record, not from the page. See
[Why `tokenize()` is a separate call](./INTEGRATION_GUIDE.md#why-tokenize-is-a-separate-call).

```javascript
cashApp.on('cashAppApproved', async approved => {
  const { token, grantId, error } = await cashApp.tokenize(approved, {
    email: 'shopper@example.com',
    first_name: 'Jane',
    last_name: 'Shopper',
    phone_number: '5555550100',
    metadata: { order_id: 'order-789' },
  });
  if (!error) await chargeOnServer(token, grantId);
});
```

##### `CashAppPayTokenizeResult`

The value `tokenize()` resolves to, not an event. `{ token?, grantId?, paymentMethod?, error? }`:
the `CashAppPayTokenGeneratedEvent` fields on success, or only `error` (a message) on failure.

##### Payment method fields

`CashAppPayPaymentMethodData` is a plain object of Spreedly `payment_method` fields in
Spreedly's snake_case names.

| Field | Required | Notes |
|-------|----------|-------|
| `email` | Yes | The shopper's email. Spreedly requires it for `cash_app_pay`. |
| `country` | No | `US`, the only supported value, and the default. |
| `first_name`, `last_name`, `full_name`, `address1`, `address2`, `city`, `state`, `zip`, `phone_number`, `metadata`, … | No | Stored on the payment method as given. Spreedly validates only `email` and `country` for `cash_app_pay`. |

For the full list of fields, see Spreedly's
[Create payment method](https://developer.spreedly.com/reference/create-payment-method)
reference. `payment_method_type` is always `cash_app_pay`; a different value you pass is
replaced. The SDK also adds its integration (`from`) and version (`v`) tags, as for Google Pay.

#### `restart(): void`

Clears the current customer request and the Pay Kit UI so `beginCheckout()` can start a new one.
The previous approval can't be tokenized afterwards. A `beginCheckout()` still creating a request
when you call it resolves `{ error }` without an event, and its request is dropped.

#### `updateAuthDetails(authDetails): void`

Replaces the auth details used by the next tokenization. Each set works for one request to
Spreedly, so after `TOKENIZATION_FAILED`, get new auth details from your backend, call this, then
call `tokenize()` again with the same approval while its grant is valid (`grants.payment.expiresAt`).
The shopper doesn't approve again. A tokenization already in flight keeps the details it started
with. Ignored after `destroy()`. Throws if a field is missing or `environment_key` /
`certificate_token` differ from the ones passed to `load()`.

```javascript
let result = await cashApp.tokenize(approved, paymentMethod);
if (result.error) {
  cashApp.updateAuthDetails(await fetchAuthDetailsFromYourBackend());
  result = await cashApp.tokenize(approved, correctedPaymentMethod);
}
```

#### `isInitialized(): boolean`

`true` after a successful `setup()` and before `destroy()`.

#### `destroy(): void`

Removes Pay Kit listeners and UI and drops all callbacks, including a request still being created. Later calls to `setup()`, `beginCheckout()` and `tokenize()` resolve `{ error }` without an event (no callbacks are left). `restart()` does nothing, `updateAuthDetails()` logs a warning and returns, and `isInitialized()` returns `false`.

## `CashAppPayConfig`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `authDetails` | `AuthDetails` | Yes | `{ environment_key, certificate_token, nonce, signature, timestamp }`, signed server-side. Copied and frozen; replace it with [`updateAuthDetails()`](#updateauthdetailsauthdetails-void) after a failed tokenization. A new checkout needs a new instance. |
| `clientId` | `string` | Yes | Cash App Client ID. A prefix that doesn't match `environment`, or a page that loads the other environment's Pay Kit script, logs a warning. |
| `scopeId` | `string` | Yes | Pay Kit payment `scopeId` — your Cash App Network API merchant ID or Cash App brand ID (`BRAND_…`). |
| `redirectURL` | `string` | Yes | Absolute `https` URL where mobile shoppers return. `http` only on localhost. |
| `renderTarget` | `string \| HTMLElement` | Yes | CSS selector or element for the button. |
| `environment` | `'sandbox' \| 'production'` | No | Default `'sandbox'`. Must match the Pay Kit script you load. |
| `referenceId` | `string` | No | Default reference for customer requests. |
| `button` | `CashAppPayButtonOptions` | No | Button presentation, below. |

### `CashAppPayButtonOptions`

| Field | Values |
|-------|------------------------|
| `label` | `cashAppPay` (default), `cashApp`, `pay`, `buy`, `cashOut`, `checkout`, `continue`, `connect` |
| `shape` | `round`, `semiround` |
| `size` | `medium`, `small` |
| `theme` | `dark`, `light` |
| `width` | `static`, `full` |

`label` sets the button text: `cashAppPay` is "Cash App Pay", `cashApp` is "Cash App", `pay` is "Pay with Cash App", `buy` is "Buy with Cash App", `cashOut` is "Cash out with Cash App", `checkout` is "Checkout with Cash App", `continue` is "Continue with Cash App" and `connect` is "Connect to Cash App".

`load()` rejects any other key or value. Block's Pay Kit also accepts the themes `monochromeDark`, `monochromeLight` and `green`; the SDK doesn't expose them yet.

## Express Checkout

`SpreedlyExpressCheckout` draws Cash App Pay above its card form when `expressCheckout()` gets a
`cashApp` option. Your page still loads Pay Kit. The events are the same ones as the standalone
class, fired on the Express Checkout instance. Card tokens still arrive on `tokenGenerated`.

| Method | Behavior |
|--------|----------|
| `expressCheckout({ cashApp })` | `ExpressCheckoutCashAppConfig`: a [`CashAppPayConfig`](#cashapppayconfig) without `authDetails` or `renderTarget`. `amount` (cents) is required. `currency` is `'USD'` when set. `button.width` defaults to `'full'`. Embedded mode only (`parentContainerId`): draws a wallet row above the iframe (the Pay Kit button, then a divider), shown once the button has rendered; `cashAppReady` fires then. On the `redirectURL` page, where Pay Kit reports the approval during setup, no button is drawn: `cashAppApproved` and `cashAppReady` fire, and you call `tokenizeCashApp()`. Dialog mode opens the card form without the row. An invalid option and dialog mode do not throw: the form mounts without the button, and `cashAppError` fires with `DEVELOPER_ERROR`. |
| `tokenizeCashApp(approved, paymentMethod)` | Same as [`tokenize()`](#tokenizeapproved-paymentmethod-promisecashapppaytokenizeresult). Resolves to `{ token, grantId, paymentMethod }` or `{ error }`. With no Cash App Pay instance (no `cashApp` option, or it was disabled), it resolves `{ error }` and fires `cashAppError` with `DEVELOPER_ERROR`. |
| `restartCashApp()` | Clears the current request and draws the button again for a new one with the current `cashApp` amount. The button is hidden until the new request is ready, and removed (with `cashAppError`) if it can't start. The card form stays. Logs a warning and does nothing without a `cashApp` option. |
| `updateAuthDetails(authDetails)` | Replaces the auth details of the card form and the Cash App Pay button together, and those used by the next `expressCheckout()` call. Call it after `cashAppError` with `TOKENIZATION_FAILED`. Throws if a field is missing or `environment_key` / `certificate_token` changed. |
| `close()` / `destroy()` | Removes the form and the wallet row and destroys the Cash App Pay button. The Cash App Pay request is cleared even when the container is already gone (for example after a single-page app unmounted it), so a later QR approval doesn't reach your page. |

`submitParams` and `updateSubmitParams()` apply to card tokens only. `googlePay` may be set on
the same `expressCheckout()` call: Google's button is drawn first, then the Cash App Pay button,
then one divider. A wallet that fails is removed from the row without taking the other one or
the card form with it.

## Events

| Event | Payload | When |
|-------|---------|------|
| `cashAppReady` | — | `setup()` succeeded. In Express Checkout: the button is visible (or, on the `redirectURL` page, setup succeeded). |
| `cashAppApproved` | [`CashAppPayApprovedEvent`](#cashapppayapprovedevent) | The shopper approved in Cash App. Call `tokenize()` next. |
| `cashAppTokenGenerated` | [`CashAppPayTokenGeneratedEvent`](#cashapppaytokengeneratedevent) | `tokenize()` created a Spreedly payment method. |
| `cashAppDeclined` | — | The shopper declined in Cash App. |
| `cashAppDismissed` | — | The shopper closed the QR code / Pay Kit UI. |
| `cashAppError` | [`CashAppPayError`](#cashapppayerror) | Any failure. |

`cashAppApproved` fires at most once per customer request, even when Pay Kit reports the approval
again. The SDK doesn't create a payment method until you call `tokenize()`. On the `redirectURL`
page in Express Checkout, `cashAppApproved` can fire before `cashAppReady`.

### `CashAppPayApprovedEvent`

Pay Kit's `CUSTOMER_REQUEST_APPROVED` data, passed on unmodified. Pass the whole object to
`tokenize()`. Fields Pay Kit documents:

| Field | Type | Description |
|-------|------|-------------|
| `grants.payment.grantId` | `string` | The single-use Cash App payment grant. Also in `cashAppTokenGenerated`. |
| `grants.payment.expiresAt` | `Date \| string` | When the payment grant expires. |
| `customerProfile.cashtag` | `string?` | The shopper's $Cashtag. |
| `customerProfile.id` | `string?` | The shopper's Cash App customer ID. |
| `referenceId` | `string?` | The request's `referenceId`. |

Treat the grant ID and customer ID like the token: send them only to your server, and don't log
them.

### `CashAppPayTokenGeneratedEvent`

| Field | Type | Description |
|-------|------|-------------|
| `token` | `string` | Spreedly payment method token (`payment_method_type: cash_app_pay`). |
| `grantId` | `string` | The Cash App payment grant. Your server sends it as `gateway_specific_fields.afterpay.grant_id` in the purchase. |
| `paymentMethod` | `object` | The payment method from Spreedly's `payment_methods.json` response (`transaction.payment_method`). |

Send `token` and `grantId` only to your server, and don't log them.

### `CashAppPayError`

`{ code: CashAppPayErrorCode, message: string, details?: unknown }`. Codes are listed in the
[Integration Guide](./INTEGRATION_GUIDE.md#errors). For `TOKENIZATION_FAILED`, `details` is
`{ message, status?, errors? }` from Spreedly's response; `errors` lists the `payment_method`
fields Spreedly rejected.
