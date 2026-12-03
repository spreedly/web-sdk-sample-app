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
listening for Pay Kit events and emits `cashAppReady`. Resolves `{}` or `{ error }`. Calling it
again returns the same result.

#### `beginCheckout(options): Promise<CashAppPayCheckoutResult>`

First call: creates the Pay Kit customer request and renders the button into `renderTarget`.
Later calls: update the amount / `referenceId` of the current request. Resolves `{}` or
`{ error }`. Pay Kit allows an update only until the shopper interacts, and never on a page
reached through a mobile redirect return (Cash App adds `cash_request_id` to the URL). Otherwise
`cashAppError` fires with `UPDATE_REJECTED` and the call resolves `{ error }`; call `restart()` to
start a new request. This is a browser-side safeguard only: your server must still price the order
itself. See [Mobile redirect](./INTEGRATION_GUIDE.md#mobile-redirect) and
[A returning page can't change the request](./INTEGRATION_GUIDE.md#a-returning-page-cant-change-the-request).

| Option | Type | Required | Description |
|--------|------|----------|-------------|
| `amount` | `number` | Yes | Positive integer in cents (`1234` = $12.34). |
| `currency` | `'USD'` | No | Defaults to USD, the only supported currency. |
| `referenceId` | `string` | No | Your order or cart ID, at most 1024 characters. Overrides the config value. |

#### `tokenize(approved, paymentMethod?): Promise<CashAppPayTokenizeResult>`

Creates a Spreedly `cash_app_pay` payment method (`POST /v1/payment_methods.json` with your auth
details) for an approved request. Call it after `cashAppApproved`, with that event's payload. It
emits `cashAppTokenGenerated` or `cashAppError`, and resolves to the same
`{ token, grantId, paymentMethod }`, or to `{ error }`.

| Argument | Type | Description |
|----------|------|-------------|
| `approved` | `CashAppPayApprovedEvent` | The `cashAppApproved` payload. Its `grants.payment.grantId` must be the current request's grant, or you get `NOT_APPROVED`. |
| `paymentMethod` | `CashAppPayPaymentMethodData` | Optional. Spreedly `payment_method` fields, sent as given. See [Payment method fields](#payment-method-fields). |

`paymentMethod` is sent unchanged, so Spreedly, not the SDK, validates it: a rejected field
comes back as `TOKENIZATION_FAILED` with Spreedly's `errors` in `details`. The top-level fields are copied
when you call `tokenize()`, so changing them afterwards doesn't affect the request. Nested objects such as `metadata` are shared, not copied, so don't change them until `tokenize()` resolves. A call made while
another is still running resolves `{ error }` without a request or an event. The grant is not sent
to Spreedly.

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
Spreedly's snake_case names, for example `email`, `first_name`, `last_name`, `full_name`,
`address1`, `address2`, `city`, `state`, `zip`, `country`, `phone_number` and `metadata`. For
the full list and the rules for each field, see Spreedly's
[Create payment method](https://developer.spreedly.com/reference/create-payment-method)
reference.

The SDK changes two fields:

- `payment_method_type` is always `cash_app_pay`. A different value you pass is replaced.
- `country` defaults to `US`, because Cash App Pay is US-only. A value you pass is kept.

#### `restart(): void`

Clears the current customer request and the Pay Kit UI so `beginCheckout()` can start a new one.
The previous approval can't be tokenized afterwards.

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

Removes Pay Kit listeners and UI and drops all callbacks. Later calls to `setup()`, `beginCheckout()` and `tokenize()` resolve `{ error }`. `restart()` does nothing, `updateAuthDetails()` logs a warning and returns, and `isInitialized()` returns `false`.

## `CashAppPayConfig`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `authDetails` | `AuthDetails` | Yes | `{ environment_key, certificate_token, nonce, signature, timestamp }`, signed server-side. Copied and frozen; replace it with [`updateAuthDetails()`](#updateauthdetailsauthdetails-void) after a failed tokenization. A new checkout needs a new instance. |
| `clientId` | `string` | Yes | Cash App Client ID. A prefix that doesn't match `environment`, or a page that loads the other environment's Pay Kit script, logs a warning. |
| `merchantId` | `string` | One of | Cash App Network API merchant ID. Pay Kit payment `scopeId` when set. |
| `brandId` | `string` | One of | Cash App brand ID (`BRAND_…`). Pay Kit payment `scopeId` when `merchantId` is omitted. |
| `redirectURL` | `string` | Yes | Absolute `https` URL where mobile shoppers return. `http` only on localhost. |
| `renderTarget` | `string \| HTMLElement` | Yes | CSS selector or element for the button. |
| `environment` | `'sandbox' \| 'production'` | No | Default `'sandbox'`. Must match the Pay Kit script you load. |
| `referenceId` | `string` | No | Default reference for customer requests. |
| `button` | `CashAppPayButtonOptions` | No | Button presentation, below. |

Supply `merchantId` or `brandId`. `load()` rejects if neither is set. When both are set, `merchantId` is sent as Pay Kit's payment `scopeId`.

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
| `expressCheckout({ cashApp })` | `ExpressCheckoutCashAppConfig`: a [`CashAppPayConfig`](#cashapppayconfig) without `authDetails` or `renderTarget`. `amount` (cents) is required. `currency` is `'USD'` when set. `button.width` defaults to `'full'`. Embedded mode only (`parentContainerId`): draws a wallet row above the iframe (the Pay Kit button, then a divider), shown once the button has rendered. Dialog mode opens the card form without the row. An invalid option and dialog mode do not throw: the form mounts without the button, and `cashAppError` fires with `DEVELOPER_ERROR`. |
| `setCashAppCheckout({ amount, currency?, referenceId? })` | Same update as a later [`beginCheckout()`](#begincheckoutoptions-promisecashapppaycheckoutresult). Kept for the next `expressCheckout()` call. An invalid amount fires `cashAppError` with `DEVELOPER_ERROR` and leaves the previous amount. Logs a warning and does nothing without a `cashApp` option. |
| `tokenizeCashApp(approved, paymentMethod?)` | Same as [`tokenize()`](#tokenizeapproved-paymentmethod-promisecashapppaytokenizeresult). Resolves to `{ token, grantId, paymentMethod }` or `{ error }`. With no Cash App Pay instance (no `cashApp` option, or it was disabled), it resolves `{ error }` and fires `cashAppError` with `DEVELOPER_ERROR`. |
| `restartCashApp()` | Same as [`restart()`](#restart-void). The card form stays. Logs a warning and does nothing without a `cashApp` option. |
| `updateAuthDetails(authDetails)` | Replaces the auth details of the card form and the Cash App Pay button together, and those used by the next `expressCheckout()` call. Call it after `cashAppError` with `TOKENIZATION_FAILED`. Throws if a field is missing or `environment_key` / `certificate_token` changed. |
| `close()` / `destroy()` | Removes the form and the wallet row and destroys the Cash App Pay button. |

`submitParams` and `updateSubmitParams()` apply to card tokens only. `googlePay` may be set on
the same `expressCheckout()` call: Google's button is drawn first, then the Cash App Pay button,
then one divider. A wallet that fails is removed from the row without taking the other one or
the card form with it.

## Events

| Event | Payload | When |
|-------|---------|------|
| `cashAppReady` | — | `setup()` succeeded. |
| `cashAppApproved` | [`CashAppPayApprovedEvent`](#cashapppayapprovedevent) | The shopper approved in Cash App. Call `tokenize()` next. |
| `cashAppTokenGenerated` | [`CashAppPayTokenGeneratedEvent`](#cashapppaytokengeneratedevent) | `tokenize()` created a Spreedly payment method. |
| `cashAppDeclined` | — | The shopper declined in Cash App. |
| `cashAppDismissed` | — | The shopper closed the QR code / Pay Kit UI. |
| `cashAppError` | [`CashAppPayError`](#cashapppayerror) | Any failure. |

`cashAppApproved` fires at most once per customer request. The SDK doesn't create a payment
method until you call `tokenize()`.

### `CashAppPayApprovedEvent`

Pay Kit's `CUSTOMER_REQUEST_APPROVED` data, passed on unmodified. Pass the whole object to
`tokenize()`. Fields Pay Kit documents:

| Field | Type | Description |
|-------|------|-------------|
| `grants.payment.grantId` | `string` | The single-use Cash App payment grant. Also in `cashAppTokenGenerated`. |
| `grants.payment.expiresAt` | `Date \| string` | When the payment grant expires. |
| `grants.onFile` | `{ grantId: string, expiresAt?: Date \| string }`, optional | An on-file grant, if Pay Kit returns one. |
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
