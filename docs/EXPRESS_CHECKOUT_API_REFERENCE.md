# SpreedlyExpressCheckout

SpreedlyExpressCheckout — the SDK for Spreedly's prebuilt drop-in payment form.

This class provides a comprehensive interface for merchants to integrate
secure payment forms using Spreedly's hosted iframe solution. It supports
both dialog and embedded modes, dynamic UI configuration, and event-driven
callbacks for seamless integration.

## Contents

Methods are grouped into the sections below; type definitions follow.

| Section | What it covers |
| --- | --- |
| [Lifecycle](#lifecycle) | Create, mount, reload, and tear down the SDK instance, and subscribe to events. |
| [Form Configuration](#form-configuration) | Configure the prebuilt form — which fields to render, their labels/placeholders, the display text, and submit parameters. |
| [Validation](#validation) | Trigger client-side validation and configure what the `validation` / `fieldStateChange` events report. |
| [Recache](#recache) | Update the CVV on an already-retained (previously tokenized) payment method. |
| [Offsite Payments](#offsite-payments) | Redirect-style / alternative payment methods, inherited from the shared SDK — see the dedicated Offsite Payments reference. |
| [ACH (deprecated API)](#ach-deprecated-api) | The merchant-collected ACH methods, inherited from the shared SDK. Deprecated — use [SpreedlyACHForm](#spreedlyachform) instead. |
| [Stripe Radar](#stripe-radar) | Create a Stripe Radar fraud session and get its session id, inherited from the shared SDK — see the dedicated Stripe Radar guide. |
| [SpreedlyACHForm](#spreedlyachform) | A separate class for bank-account (ACH) collection: create it with `new SpreedlyACHForm(authDetails)`. Its constructor, methods and events. See also the [ACH API reference](ach-payments/ach-form/API_REFERENCE.md). |
| [Type Definitions](#type-definitions) | The parameter and return types used throughout the API. |

## Example

```javascript
const sdk = new SpreedlyExpressCheckout({
  environment_key: 'your_env_key',
  certificate_token: 'your_cert_token',
  nonce: 'your_nonce',
  signature: 'your_signature',
  timestamp: 'your_timestamp'
});

sdk.on('ready', () => console.log('SDK is ready'));
sdk.on('tokenGenerated', (token) => console.log('Token:', token));

sdk.expressCheckout({
  parentContainerId: 'payment-form-container'
});
```

## Properties

### AdditionalCardFormFields

> `static` **AdditionalCardFormFields**: `Readonly`\<\{ `Address1`: `"address1"`; `Address2`: `"address2"`; `City`: `"city"`; `Company`: `"company"`; `Country`: `"country"`; `Email`: `"email"`; `FullName`: `"full_name"`; `HouseNumberOrName`: `"house_number_or_name"`; `PhoneNumber`: `"phone_number"`; `PhoneNumberAreaCode`: `"phone_number_area_code"`; `PhoneNumberCountryCode`: `"phone_number_country_code"`; `ShippingAddress1`: `"shipping_address1"`; `ShippingAddress2`: `"shipping_address2"`; `ShippingCity`: `"shipping_city"`; `ShippingCountry`: `"shipping_country"`; `ShippingHouseNumberOrName`: `"shipping_house_number_or_name"`; `ShippingPhoneNumber`: `"shipping_phone_number"`; `ShippingPhoneNumberAreaCode`: `"shipping_phone_number_area_code"`; `ShippingPhoneNumberCountryCode`: `"shipping_phone_number_country_code"`; `ShippingState`: `"shipping_state"`; `ShippingStreet`: `"shipping_street"`; `ShippingStreetLine2`: `"shipping_street_line2"`; `ShippingZip`: `"shipping_zip"`; `State`: `"state"`; `Street`: `"street"`; `StreetLine2`: `"street_line2"`; `Zip`: `"zip"`; \}\>

Additional card form fields that can be added dynamically

***

### MandatoryCardFormFields

> `static` **MandatoryCardFormFields**: `Readonly`\<\{ `CardNumber`: `"number"`; `Cvv`: `"verification_value"`; `ExpiryMonth`: `"month"`; `ExpiryYear`: `"year"`; `FirstName`: `"first_name"`; `LastName`: `"last_name"`; \}\>

Mandatory card form fields required for payment processing

***

### SpreedlySDKCallbacks

> `static` **SpreedlySDKCallbacks**: `Readonly`\<\{ `ACHPaymentError`: `"achPaymentError"`; `ACHTokenGenerated`: `"achTokenGenerated"`; `ApplePayButtonClicked`: `"applePayButtonClicked"`; `ApplePayCancelled`: `"applePayCancelled"`; `ApplePayError`: `"applePayError"`; `ApplePayPaymentAuthorized`: `"applePayPaymentAuthorized"`; `ApplePayReady`: `"applePayReady"`; `ApplePaySheetClosedEarly`: `"applePaySheetClosedEarly"`; `ApplePayTokenGenerated`: `"applePayTokenGenerated"`; `ApplePayUnavailable`: `"applePayUnavailable"`; `C2PAddNewCard`: `"add-new-card"`; `C2PCheckoutCancelled`: `"checkout-cancelled"`; `C2PCheckoutDifferentPm`: `"checkout-different-pm"`; `C2PCheckoutError`: `"checkout-error"`; `C2PCheckoutWindowClose`: `"checkout-window-close"`; `C2PCheckoutWindowOpen`: `"checkout-window-open"`; `C2PDisplayCardsReady`: `"display-cards-ready"`; `C2PExistingUser`: `"c2p-existing-user"`; `C2PInitialized`: `"c2p-initialized"`; `C2PNewUser`: `"c2p-new-user"`; `C2POtpInitiated`: `"otp-initiated"`; `C2POtpNotYou`: `"otp-not-you"`; `C2POtpResend`: `"otp-resend"`; `C2POtpResponse`: `"otp-response"`; `C2PSessionDeleted`: `"c2p-session-deleted"`; `C2PVerifiedUser`: `"c2p-verified-user"`; `CashAppApproved`: `"cashAppApproved"`; `CashAppDeclined`: `"cashAppDeclined"`; `CashAppDismissed`: `"cashAppDismissed"`; `CashAppError`: `"cashAppError"`; `CashAppReady`: `"cashAppReady"`; `CashAppTokenGenerated`: `"cashAppTokenGenerated"`; `Close`: `"close"`; `ConsoleError`: `"consoleError"`; `Error`: `"error"`; `FieldStateChange`: `"fieldStateChange"`; `GooglePayButtonClicked`: `"googlePayButtonClicked"`; `GooglePayCancelled`: `"googlePayCancelled"`; `GooglePayError`: `"googlePayError"`; `GooglePayPaymentAuthorized`: `"googlePayPaymentAuthorized"`; `GooglePayReady`: `"googlePayReady"`; `GooglePayTokenGenerated`: `"googlePayTokenGenerated"`; `GooglePayUnavailable`: `"googlePayUnavailable"`; `OffsitePaymentError`: `"offsitePaymentError"`; `OffsiteTokenGenerated`: `"offsiteTokenGenerated"`; `PazeButtonClicked`: `"pazeButtonClicked"`; `PazeCheckoutComplete`: `"pazeCheckoutComplete"`; `PazeEligibilityChecked`: `"pazeEligibilityChecked"`; `PazeError`: `"pazeError"`; `PazeReady`: `"pazeReady"`; `PazeTokenGenerated`: `"pazeTokenGenerated"`; `Ready`: `"ready"`; `RecacheReady`: `"recacheReady"`; `RecacheSuccess`: `"recacheSuccess"`; `SubmitClick`: `"submitClick"`; `TokenGenerated`: `"tokenGenerated"`; `Validation`: `"validation"`; \}\>

Available SDK callback events that merchants can listen to

***

### TextElement

> `static` **TextElement**: `Readonly`\<\{ `FooterText`: `"footerText"`; `ProcessingText`: `"processingText"`; `SubmitBtnText`: `"submitBtnText"`; `Title`: `"title"`; `WalletDividerText`: `"walletDividerText"`; \}\>

Text elements that can be customized in the UI

***

### VERSION

> `static` **VERSION**: `string`

Current SDK version

## Methods

### Lifecycle

#### close()

> **close**(`hardDestroy?`): `void`

Closes and tears down the Express Checkout payment form, removing it from the DOM and cleaning up internal state. In dialog mode this removes the modal overlay; in embedded mode it removes the iframe (and the wallet row, if any) from its parent container. Apple Pay, Google Pay and Cash App Pay buttons drawn by the `applePay`, `googlePay` and `cashApp` options are destroyed too. Closing during an Apple Pay payment closes Apple's sheet, and no event fires for it; close only after `googlePayTokenGenerated` or `cashAppTokenGenerated` if the shopper may still be in Google's sheet. This is the same function returned as `destroy()` from `expressCheckout()`, and the SDK also calls it internally when the hosted form asks to close (e.g. after the shopper dismisses the dialog).

By default (`hardDestroy = false`) it performs a soft close: the form is removed but the global postMessage listener and your registered `on()` callbacks are preserved, so you can reopen the form by calling `expressCheckout()` again on the same instance. The reopened form keeps this instance's form config (text, added fields, CVV settings); create a new instance to start from the defaults. Pass `true` to fully destroy the instance — this additionally removes the window message listener and resets all callback queues, after which the instance should no longer be reused. If no form is currently open this is effectively a no-op (it logs a warning and returns without error).

##### Parameters

###### hardDestroy?

`boolean` = `false`

Whether to completely destroy the SDK instance. When `false`, only the form is closed and the instance can be reopened. When `true`, the message listener and all `on()` callback queues are also removed for a full teardown. Optional; defaults to `false`.

##### Returns

`void`

##### Example

```javascript
const sdk = new SpreedlyExpressCheckout(authDetails);

// Open the form, keeping a handle to close it later
const checkout = sdk.expressCheckout({ parentContainerId: 'payment-container' });

// Soft close - form is removed but the instance can be reopened
checkout.destroy();
// equivalent to:
sdk.close();

// Hard destroy - also removes listeners and callback queues (do not reuse after this)
sdk.close(true);
```

***

#### expressCheckout()

> **expressCheckout**(`checkoutPluginOpts?`): \{ `destroy`: (`hardDestroy?`) => `void`; \} \| `void`

Builds the Spreedly hosted checkout iframe and mounts it, rendering the prebuilt
credit-card form. Call this once your page is ready and you want to show the form:
pass `parentContainerId` to embed it inside that element, or omit it to open the form
as a full-screen modal dialog. Any `uiConfig` you pass is merged over this instance's
current form config (values you leave out keep their current value), `submitParams` over
the SDK defaults, and both are forwarded to the iframe once it signals `ready`; card data
(PAN/CVV) is entered and tokenized entirely inside the iframe and never passed here.
This is a no-op that returns `void` if `environment_key` is missing, or if
`parentContainerId` is given but no such element exists in the DOM.

With `applePay`, `googlePay` or `cashApp`, the SDK also draws the wallet buttons in a row above the
form, on your page (never inside the card-form iframe), followed by an "or pay with card"
divider: Apple Pay first, then Google Pay, then Cash App Pay. Each button appears once its wallet
can be offered; a wallet that cannot be shown is left out, and with none the row isn't shown.
Card tokens still arrive on `tokenGenerated`.

Apple Pay: your page loads Apple's `apple-pay-sdk.js`. Results arrive on the `applePay*` events
of this instance (e.g. `applePayTokenGenerated`). An invalid `applePay` config does not throw:
the form mounts without Apple's button, and `applePayError` and `applePayUnavailable` fire with
`DEVELOPER_ERROR`.

Google Pay: your page loads Google's `pay.js`; the button appears once Google's
`isReadyToPay()` passes. Results arrive on the `googlePay*` events of this instance (e.g.
`googlePayTokenGenerated`). An invalid `googlePay` config does not throw: the form mounts
without Google's button, and `googlePayError` and `googlePayUnavailable` fire with
`DEVELOPER_ERROR`. `googlePay` needs embedded mode (`parentContainerId`): in dialog mode the
form opens without Google's button, a warning is logged, and the same two events fire with
`DEVELOPER_ERROR`. For a modal, embed the form in your own dialog.

Cash App Pay: your page loads Block's Pay Kit. The button appears once Pay Kit has rendered it,
and results arrive on the `cashApp*` events of this instance. An invalid `cashApp` config does
not throw: the form mounts without that button and `cashAppError` fires with `DEVELOPER_ERROR`.
Like `googlePay`, `cashApp` needs embedded mode (`parentContainerId`): in dialog mode the form
opens without the button, a warning is logged, and `cashAppError` fires with `DEVELOPER_ERROR`.

##### Parameters

###### checkoutPluginOpts?

`Pick`\<[`SpreedlyCheckoutPluginOptions`](#spreedlycheckoutpluginoptions), `"cashApp"` \| `"className"` \| `"id"` \| `"submitParams"` \| `"applePay"` \| `"googlePay"` \| `"parentContainerId"`\> & `object`

Configuration for the checkout form. Optional; if omitted the previously configured/default options are used and the form renders as a dialog.
  - `id` {string} - ID attribute applied to the generated iframe element. Optional.
  - `className` {string} - CSS class added to the generated iframe element. Optional.
  - `parentContainerId` {string} - ID of an existing DOM element to embed the form into. Optional; when omitted the form opens as a modal dialog instead.
  - `submitParams` {SubmitParams} - Tokenization options sent with the payment; supported sub-fields: `metadata` (Record<string, string>, defaults to `{}`), `mandate` (opaque data owned by Spreedly Core, defaults to `{}`), `allow_expired_date`, `allow_blank_name`, `allow_blank_date`, and `retained` (all optional booleans, only forwarded when truthy). Card tokens only; Google Pay payment methods use `googlePay.metadata`. Optional.
  - `uiConfig` {Partial<UIConfig>} - Overrides for the form UI (e.g. `styles`, `textConfig`, `cardPaymentFormFields`, `twoDigitExpiry`, `showSaveCardCheckbox`). Optional; merged over this instance's current form config, which starts as `DEFAULT_UI_CONFIG`: values you leave out keep their current value, including ones set by an earlier `expressCheckout()` call or by `updateTextElement`, `addField` and the other form-config methods.
  - `applePay` {ExpressCheckoutApplePayConfig} - Shows Apple Pay above the form. The `SpreedlyApplePay` config without `environmentKey` (taken from this instance), **including `getAuthDetails`**: Apple Pay can't reuse this instance's auth, because Spreedly accepts each nonce once. `button.width` defaults to `'100%'`. Optional; when omitted no wallet row is drawn.
  - `googlePay` {ExpressCheckoutGooglePayConfig} - Shows Google Pay above the form. The `SpreedlyGooglePay` config without `authDetails`, which come from this instance: `environment`, `merchantInfo` and `transactionInfo` are required. `button.buttonSizeMode` defaults to `'fill'`. Embedded mode only: ignored (with `DEVELOPER_ERROR`) when `parentContainerId` is omitted. Optional; when omitted no wallet row is drawn.
  - `cashApp` {ExpressCheckoutCashAppConfig} - Shows Cash App Pay above the form. The `SpreedlyCashAppPay` config without `authDetails` and without `renderTarget`, which this form supplies: `clientId`, `scopeId`, `redirectURL`, and `amount` (cents) are required. `button.width` defaults to `'full'`. Your page loads Pay Kit. Embedded mode only. Optional; when omitted no Cash App Pay button is drawn.

##### Returns

An object whose `destroy` method (an alias for `close`) tears the form down and removes it from the DOM, or `void` if the form could not be mounted.

###### Type Literal

\{ `destroy`: (`hardDestroy?`) => `void`; \}

###### destroy

> **destroy**: (`hardDestroy?`) => `void`

Closes and tears down the Express Checkout payment form, removing it from the DOM and cleaning up internal state. In dialog mode this removes the modal overlay; in embedded mode it removes the iframe (and the wallet row, if any) from its parent container. Apple Pay, Google Pay and Cash App Pay buttons drawn by the `applePay`, `googlePay` and `cashApp` options are destroyed too. Closing during an Apple Pay payment closes Apple's sheet, and no event fires for it; close only after `googlePayTokenGenerated` or `cashAppTokenGenerated` if the shopper may still be in Google's sheet. This is the same function returned as `destroy()` from `expressCheckout()`, and the SDK also calls it internally when the hosted form asks to close (e.g. after the shopper dismisses the dialog).

By default (`hardDestroy = false`) it performs a soft close: the form is removed but the global postMessage listener and your registered `on()` callbacks are preserved, so you can reopen the form by calling `expressCheckout()` again on the same instance. The reopened form keeps this instance's form config (text, added fields, CVV settings); create a new instance to start from the defaults. Pass `true` to fully destroy the instance — this additionally removes the window message listener and resets all callback queues, after which the instance should no longer be reused. If no form is currently open this is effectively a no-op (it logs a warning and returns without error).

###### Parameters

###### hardDestroy?

`boolean` = `false`

Whether to completely destroy the SDK instance. When `false`, only the form is closed and the instance can be reopened. When `true`, the message listener and all `on()` callback queues are also removed for a full teardown. Optional; defaults to `false`.

###### Returns

`void`

###### Example

```javascript
const sdk = new SpreedlyExpressCheckout(authDetails);

// Open the form, keeping a handle to close it later
const checkout = sdk.expressCheckout({ parentContainerId: 'payment-container' });

// Soft close - form is removed but the instance can be reopened
checkout.destroy();
// equivalent to:
sdk.close();

// Hard destroy - also removes listeners and callback queues (do not reuse after this)
sdk.close(true);
```

***

`void`

##### Example

```javascript
const sdk = new SpreedlyExpressCheckout({
  environment_key: 'your_env_key',
  certificate_token: 'your_cert_token',
  nonce: 'your_nonce',
  signature: 'your_signature'
});

sdk.on('ready', () => console.log('Checkout form ready'));
sdk.on('tokenGenerated', (token) => console.log('Token:', token));

// Embedded mode
const checkout = sdk.expressCheckout({
  parentContainerId: 'payment-container',
  uiConfig: { textConfig: { title: 'Complete Payment' } },
  submitParams: { metadata: { orderId: '12345' } }
});

// Dialog mode (omit parentContainerId)
// const checkout = sdk.expressCheckout({ uiConfig: { textConfig: { submitBtnText: 'Pay Now' } } });

// Apple Pay above the form (load https://applepay.cdn-apple.com/jsapi/1.latest/apple-pay-sdk.js)
sdk.on('applePayTokenGenerated', ({ token }) => console.log(token));
// const checkout = sdk.expressCheckout({
//   parentContainerId: 'payment-container',
//   applePay: {
//     merchantIdentifier: 'merchant.com.example.shop',
//     countryCode: 'US',
//     currencyCode: 'USD',
//     total: { label: 'Example Shop', amount: '42.00' },
//     onValidateMerchant: ({ validationURL }) => requestMerchantSession(validationURL),
//     getAuthDetails: () => fetchFreshAuthDetails(),
//   },
// });

// Google Pay above the form (load https://pay.google.com/gp/p/js/pay.js on your page)
sdk.on('googlePayTokenGenerated', ({ token, googlePayType }) => console.log(token, googlePayType));
// const checkout = sdk.expressCheckout({
//   parentContainerId: 'payment-container',
//   googlePay: {
//     environment: 'TEST',
//     merchantInfo: { merchantName: 'Example Merchant' },
//     transactionInfo: { totalPrice: '42.00', currencyCode: 'USD', countryCode: 'US' },
//   },
// });

// Cash App Pay above the form (load https://sandbox.kit.cash.app/v1/pay.js on your page)
sdk.on('cashAppApproved', async (approved) => {
  const { token, grantId, error } = await sdk.tokenizeCashApp(approved, {
    email: 'shopper@example.com',
  });
  if (!error) console.log(token, grantId);
});
// const checkout = sdk.expressCheckout({
//   parentContainerId: 'payment-container',
//   cashApp: {
//     clientId: 'CAS-CI_YOUR_CLIENT_ID',
//     scopeId: 'YOUR_CASH_APP_MERCHANT_ID',
//     redirectURL: 'https://shop.example/checkout',
//     amount: 4200,
//     currency: 'USD',
//   },
// });

// Tear the form down when done
checkout?.destroy();
```

***

#### on()

> **on**(`event`, `callback`): `void`

Registers event callbacks for SDK events

Allows merchants to listen to various SDK events such as ready state,
errors, form closure, and token generation.

##### Parameters

###### event

`TSpreedlySDKCallbacks`

The event to listen for

###### callback

`SpreedlySDKCallback`

The callback function to execute when the event occurs

##### Returns

`void`

##### Example

```javascript
sdk.on('ready', () => {
  console.log('Payment form is ready');
});

sdk.on('tokenGenerated', (token) => {
  console.log('Payment token:', token);
  // Process the payment with the token
});

sdk.on('error', (error) => {
  console.error('Payment error:', error);
});

sdk.on('validation', (payload) => {
  console.log('Hosted fields validation snapshot:', payload);
});

sdk.on('submitClick', (formFields) => {
  // Hosted Fields only: required when inAppElements({ submit }) is mounted.
  // `formFields` is a read-only snapshot of what the shopper typed into the
  // mounted hosted fields. Do not pass it back to submit() — those values are
  // read from the iframes. Send only fields you did not mount as hosted fields.
  console.log('hosted fields filled:', Object.keys(formFields));
  sdk.submit({ email: document.getElementById('email').value });
});

sdk.on('close', () => {
  console.log('Payment form was closed');
});
```

***

#### removeHandlers()

> **removeHandlers**(): `void`

Removes all registered event listeners (legacy `Spreedly.removeHandlers()` parity).

Does not remove the window `message` listener — use `destroy()` on hosted fields or
`close(true)` on express checkout for full teardown.

##### Returns

`void`

***

#### updateAuthDetails()

> **updateAuthDetails**(`authDetails`): `void`

Replaces the auth details used by the next card, Google Pay or Cash App Pay tokenization, and
by recache and offsite payments. Each set works for one request to Spreedly, and the card form
and the wallet buttons share it. After a failed tokenization (an `error` event, a
`googlePayError` with `TOKENIZATION_FAILED` or `TOKENIZATION_TIMEOUT`, or a `cashAppError`
with `TOKENIZATION_FAILED`), get new auth details from your backend and call this before the
shopper tries again. The open form and the wallet buttons switch to them, and the next
`expressCheckout()` call uses them.

##### Parameters

###### authDetails

[`AuthDetails`](#authdetails)

New signed credentials. All five fields are required, and
  `environment_key` and `certificate_token` must be the same as the constructor's.

##### Returns

`void`

##### Throws

When a field is missing, or `environment_key` / `certificate_token` changed.

##### Example

```javascript
const refreshAuth = async () =>
  sdk.updateAuthDetails(await fetchAuthDetailsFromYourBackend());
sdk.on('error', refreshAuth);
sdk.on('googlePayError', ({ code }) => {
  if (code === 'TOKENIZATION_FAILED' || code === 'TOKENIZATION_TIMEOUT') refreshAuth();
});
sdk.on('cashAppError', ({ code }) => {
  if (code === 'TOKENIZATION_FAILED') refreshAuth();
});
```

### Form Configuration

#### addField()

> **addField**(`fieldName`, `config`): `void`

Adds one of the optional (non-mandatory) fields to the Express Checkout payment form.
Use this to collect extra details such as full name, email, company, billing address,
phone number, or shipping address alongside the card fields. Call it before
`expressCheckout()` to have the field present when the form first renders, or after the
form is open to add it live. If the form iframe is already mounted the change is pushed
to it immediately; otherwise the field is stored and applied when the form loads. Passing
an unrecognized field name is a no-op (a warning is logged and nothing changes), and after
the form is closed the field is retained in config but no live update is sent.

##### Parameters

###### fieldName

[`TCardAdditionalFormFields`](#tcardadditionalformfields)

The optional field to add. Required. One of:
  `'full_name'`, `'email'`, `'company'`, `'address1'`, `'address2'`, `'city'`, `'state'`,
  `'zip'`, `'country'`, `'phone_number'`, `'house_number_or_name'`, `'street'`,
  `'street_line2'`, `'phone_number_country_code'`, `'phone_number_area_code'`,
  `'shipping_address1'`, `'shipping_address2'`, `'shipping_city'`, `'shipping_state'`,
  `'shipping_zip'`, `'shipping_country'`, `'shipping_phone_number'`,
  `'shipping_house_number_or_name'`, `'shipping_street'`, `'shipping_street_line2'`,
  `'shipping_phone_number_country_code'`, `'shipping_phone_number_area_code'`.

###### config

`Partial`\<[`FormField`](#formfield)\>

Display configuration for the new field. Required (pass
  `{}` to accept all defaults). Any `fieldName` inside this object is ignored; the first
  argument determines the field.

##### Returns

`void`

##### Example

```javascript
const sdk = new SpreedlyExpressCheckout({
  environment_key: 'your_env_key',
  certificate_token: 'your_cert_token',
  nonce: 'your_nonce',
  signature: 'your_signature',
  timestamp: 'your_timestamp'
});

// Add optional fields before opening the form
sdk.addField('company', {
  label: 'Company Name',
  placeholder: 'Enter company name',
  isRequired: false
});

sdk.addField('phone_number', {
  label: 'Phone Number',
  placeholder: 'your_phone_number',
  isRequired: true,
  styles: { borderColor: '#28a745' }
});

sdk.expressCheckout({ parentContainerId: 'payment-container' });
```

***

#### removeField()

> **removeField**(`fieldName`): `void`

Removes a previously added optional field from the Express Checkout card form. Use this to
dynamically take back out any additional field you added with `addField` (for example
dropping a `company` or `shipping_*` field when it is no longer needed). Only the optional
additional fields can be removed — the mandatory fields (first name, last name, card number,
CVV, expiry month/year) are always present and cannot be removed. If `fieldName` is not a
recognized additional field, the call is ignored (a warning is logged and nothing changes).
The field is deleted from the in-memory UI config and the updated config is pushed to the
mounted iframe form; if the form has not been mounted yet, the change is kept in memory and
takes effect once the form renders.

##### Parameters

###### fieldName

[`TCardAdditionalFormFields`](#tcardadditionalformfields)

The additional field to remove. Required. One of
  the optional field identifiers: `'full_name'`, `'email'`, `'company'`, `'address1'`,
  `'address2'`, `'city'`, `'state'`, `'zip'`, `'country'`, `'phone_number'`,
  `'house_number_or_name'`, `'street'`, `'street_line2'`, `'phone_number_country_code'`,
  `'phone_number_area_code'`, `'shipping_address1'`, `'shipping_address2'`,
  `'shipping_city'`, `'shipping_state'`, `'shipping_zip'`, `'shipping_country'`,
  `'shipping_phone_number'`, `'shipping_house_number_or_name'`, `'shipping_street'`,
  `'shipping_street_line2'`, `'shipping_phone_number_country_code'`, or
  `'shipping_phone_number_area_code'`.

##### Returns

`void`

##### Example

```javascript
const sdk = new SpreedlyExpressCheckout(authDetails);

sdk.on('ready', () => {
  // Remove optional fields that are no longer required
  sdk.removeField('company');
  sdk.removeField('phone_number');
});
```

***

#### setCVVHidden()

> **setCVVHidden**(`hidden`): `void`

Hides (or shows) the CVV field. While hidden the field is not rendered, its validation is
skipped, and an empty cvv is send for tokenization. Showing it again restores the
field with its configured requirement state.

Can also be set at init time using
`uiConfig.cardPaymentFormFields.verification_value.isHidden: true` (shown by default).
The call is ignored (with a warning) if the form was initialized with
`verification_value.isRequired: false`. If both hidden and optional are set, hidden wins.
Recache always shows and requires a CVV.

##### Parameters

###### hidden

`boolean`

`true` to remove the CVV field from the form, `false` to show it
  again. Required.

##### Returns

`void`

##### Example

```javascript
const sdk = new SpreedlyExpressCheckout(authDetails);
sdk.expressCheckout({ parentContainerId: 'payment-form-container' });

sdk.on('ready', () => {
  sdk.setCVVHidden(true);   // no CVV field, like the legacy toggleCvv()
  sdk.setCVVHidden(false);  // bring it back
});
```

***

#### setCVVOptional()

> **setCVVOptional**(`optional`): `void`

Makes the CVV *value* optional (or required again). The field stays visible; its
label gains an "(optional)" suffix, an empty CVV passes validation, and tokenization sends
an empty cvv value. A typed CVV is still fully validated and sent for tokenization.

Can also be set at init time using
`uiConfig.cardPaymentFormFields.verification_value.isRequired: false` (required by default).
The call is ignored (with a warning) if the form was initialized with
`verification_value.isHidden: true`. Recache always requires a CVV. Passing
`verification_value.isRequired` or `verification_value.isHidden` to `expressCheckout()` again
resets that setting; otherwise the value set here is kept.

##### Parameters

###### optional

`boolean`

`true` to allow an empty CVV, `false` to require one again. Required.

##### Returns

`void`

##### Example

```javascript
const sdk = new SpreedlyExpressCheckout(authDetails);
sdk.expressCheckout({ parentContainerId: 'payment-form-container' });

sdk.on('ready', () => {
  // The downstream processor does not require a CVV
  sdk.setCVVOptional(true);
});
```

***

#### setFieldConfig()

> **setFieldConfig**(`fieldName`, `config`): `void`

Updates the configuration of a single field in the Express Checkout card form. Call it to
dynamically change a field's label, placeholder, required state, size, masking, or styles after
the form is created. Only the properties you supply are changed; every other property of that
field keeps its current value. The named field must already exist in the form's current
configuration — if the field name is unknown or is not part of the active form, the call is a
no-op (a warning is logged and nothing changes). Once the form iframe is mounted, the change is
pushed live to the rendered form; if called before the form has mounted it updates the in-memory
config only.

##### Parameters

###### fieldName

[`TCardPaymentFormFields`](#tcardpaymentformfields)

Which field to reconfigure. One of the card-form field
  keys: `'first_name'`, `'last_name'`, `'number'`, `'verification_value'`, `'month'`, `'year'`,
  or an additional field such as `'full_name'`, `'email'`, `'company'`, `'address1'`, `'address2'`,
  `'city'`, `'state'`, `'zip'`, `'country'`, `'phone_number'`, `'house_number_or_name'`,
  `'street'`, `'street_line2'`, `'phone_number_country_code'`, `'phone_number_area_code'`,
  or their `'shipping_*'` counterparts.
  Required.

###### config

`Partial`\<[`FormField`](#formfield)\>

The properties to change. Only the following keys are applied;
  any omitted key is left unchanged.
  - `label` {string} - New label text shown above the field. Optional.
  - `placeholder` {string} - New placeholder text shown inside the empty field. Optional.
  - `isRequired` {boolean} - Whether the field must be filled in before submission. Optional.
  - `size` {number} - The field's grid column width (out of a 12-column row). Optional.
  - `isMasked` {boolean} - Whether the field's input is visually masked. Optional.
  - `styles` {TextfieldStyles} - Per-field style overrides (`backgroundColor`, `color`,
    `borderColor`, `fontSize`, `fontWeight`, and nested `placeholder`, `active`, `hover` colors).
    Optional.

##### Returns

`void`

##### Example

```javascript
const sdk = new SpreedlyExpressCheckout(authDetails);

sdk.on('ready', () => {
  // Relabel a field and make it required
  sdk.setFieldConfig('first_name', {
    label: 'Given Name',
    placeholder: 'Enter your first name',
    isRequired: true,
  });

  // Restyle the card number field
  sdk.setFieldConfig('number', {
    styles: {
      borderColor: '#007bff',
      fontSize: '16px',
    },
  });
});
```

***

#### updateSubmitParams()

> **updateSubmitParams**(`submitParams`): `void`

Updates the tokenization options sent with the express-checkout form's submission. Call this after
initialization to change how the card is tokenized — for example to attach custom metadata or to
relax validation such as allowing an expired or blank expiration date. The values you pass are
shallow-merged into any previously set submit params (new keys override existing ones), so you can
update individual options without re-specifying the rest. The merged params are stored immediately and
relayed to the checkout iframe; if the form has not been opened/mounted yet the relay is a no-op, but
the stored params still apply once the form initializes. Card tokens only: Google Pay payment
methods carry `googlePay.metadata` from `expressCheckout()`, not these params.

##### Parameters

###### submitParams

[`SubmitParams`](#submitparams)

The tokenization options to apply. All fields are optional:
  - `metadata` ({ [key: string]: string }): custom key/value pairs stored on the payment method.
  - `mandate` (opaque object): mandate data forwarded verbatim to Spreedly Core, which owns the shape.
  - `allow_expired_date` (boolean): tokenize even when the card's expiration date is in the past.
  - `allow_blank_name` (boolean): tokenize even when the cardholder name is empty.
  - `allow_blank_date` (boolean): tokenize even when the expiration date is empty.
  - `retained` (boolean): retain (store) the payment method rather than treating it as single-use.
  - `eligible_for_card_updater` (boolean): mark the payment method as eligible for automatic card updates.
  Required.

##### Returns

`void`

##### Example

```javascript
const sdk = new SpreedlyExpressCheckout(authDetails);
sdk.on('ready', () => {
  sdk.updateSubmitParams({
    retained: true,
    metadata: { order_id: '12345' },
  });
});
```

***

#### updateTextElement()

> **updateTextElement**(`textKey`, `textString`): `void`

Overrides one of the customizable text strings in the Express Checkout form (its title, submit-button
label, footer, processing message, or the divider under the wallet row). Call it to tailor the copy
shown to your shoppers; the new value is stored in the form's UI config and immediately pushed to the
rendered iframe, so it can be used both before initializing the form and live after it has mounted.
`'walletDividerText'` is drawn on your page, above the iframe, and updates the divider directly. If
`textKey` is not one of the five supported keys the call is a no-op (a warning is logged and nothing
changes). If the checkout iframe isn't mounted yet, the value is saved but only becomes visible once
the form renders.

##### Parameters

###### textKey

[`TTextElement`](#ttextelement)

Which text element to override. Required. `'title'` (default `'Spreedly Checkout'`),
  `'submitBtnText'` (default `'Submit'`), `'footerText'` (default `'Powered by Spreedly'`),
  `'processingText'` (default `'Processing...'`), or `'walletDividerText'` (default
  `'or pay with card'`, shown only with the `applePay`, `googlePay` or `cashApp` option of `expressCheckout()`).

###### textString

`string`

The replacement text to display for that element. Required.

##### Returns

`void`

##### Example

```javascript
const sdk = new SpreedlyExpressCheckout(authDetails);

sdk.on('ready', () => {
  sdk.updateTextElement('title', 'Complete Your Purchase');
  sdk.updateTextElement('submitBtnText', 'Pay Now');
  sdk.updateTextElement('footerText', 'Secure payment powered by Spreedly');
  sdk.updateTextElement('processingText', 'Please wait...');
});
```

### Recache

#### setRecache()

> **setRecache**(`token`, `options`): `void`

Puts the Express Checkout form into recache mode so it collects only a new CVV for an
existing, already-tokenized payment method instead of a full card entry. Call it after the
form is mounted (inside the `ready` handler); it pre-fills the iframe with the saved card's
display details (brand, last four, expiration) and switches it to CVV-only update. The
payment method must be `retained` — if `token` is missing or `storage_state` is not
`'retained'`, an `error` event is emitted (`{ message, attribute }`) and the call is aborted.
No-op if the checkout iframe has not been created yet (logs a warning). Recache mode removes the wallet row (Apple Pay and Google Pay), if one is
shown.

##### Parameters

###### token

`string`

The Spreedly payment method token of the saved card to recache. Required.

###### options

[`RecacheOptions`](#recacheoptions)

Display and validation details for the retained card. Required.
  - `card_type` {string} - Card brand, e.g. `'visa'`, `'master'`. Required.
  - `last_four_digits` {string} - Last four digits of the saved card. Required.
  - `first_six_digits` {string} - First six digits (BIN). Optional.
  - `storage_state` {string} - Storage state of the payment method; must be `'retained'`. Required.
  - `month` {string} - Expiration month. Required.
  - `year` {string} - Expiration year. Required.
  - `full_name` {string} - Cardholder name. Optional.
  - `allow_blank_name` {boolean} - Allow an empty cardholder name. Optional.
  - `allow_expired_date` {boolean} - Allow an expired expiration date. Optional.
  - `allow_blank_date` {boolean} - Allow a blank expiration date. Optional.

##### Returns

`void`

##### Example

```javascript
const sdk = new SpreedlyExpressCheckout(authDetails);
sdk.on('ready', () => {
  sdk.setRecache('56wyNnSmuA6CWYP7w0MiYCVIbW6', {
    card_type: 'visa',
    last_four_digits: '4242',
    first_six_digits: '411111',
    storage_state: 'retained',
    month: '12',
    year: '2027',
    full_name: 'John Doe',
  });
});
```

### Wallets

#### restartCashApp()

> **restartCashApp**(): `void`

Clears the current Cash App Pay request and draws the button again for a new request, with
the current `cashApp` amount. The button is hidden until the new request is ready, and
removed if it can't start (`cashAppError` says why). The card form stays. A decline hides the
button until this is called.
Logs a warning and does nothing if `expressCheckout()` was never given a `cashApp` option, or
while the button is still being set up, by `expressCheckout()` or an earlier `restartCashApp()`.

##### Returns

`void`

##### Example

```javascript
sdk.on('cashAppDeclined', () => {
  sdk.restartCashApp();
});
```

***

#### setApplePayTotal()

> **setApplePayTotal**(`update`): `void`

Sets the total Apple Pay shows on the shopper's **next** tap. Call it whenever the cart
changes: the SDK can't fetch a total after the tap. The value is also kept for later
`expressCheckout()` calls on this instance. Logs a warning and does nothing if
`expressCheckout()` was never given an `applePay` option.

##### Parameters

###### update

[`ApplePayTotalUpdate`](#applepaytotalupdate)

`{ total }`. The amount is a decimal string such as
  `'42.00'`.

##### Returns

`void`

##### Throws

When `update` is invalid (for example a negative total or a numeric amount).

##### Example

```javascript
sdk.setApplePayTotal({ total: { label: 'Example Shop', amount: '52.00' } });
```

***

#### setGooglePayTransactionInfo()

> **setGooglePayTransactionInfo**(`transactionInfo`): `void`

Updates the price Google Pay shows on the shopper's **next** tap. Call it whenever the cart
changes: nothing may be awaited between the tap and Google's sheet opening, so the price must
already be current. The value is validated, applied to the mounted Google Pay button, and kept
for the next `expressCheckout()` call on this instance. Logs a warning and does nothing if
`expressCheckout()` was never given a `googlePay` option.

##### Parameters

###### transactionInfo

[`GooglePayTransactionInfo`](#googlepaytransactioninfo)

The full transaction info, which replaces the
  previous one. `totalPrice` (a string such as `'42.00'`) and `currencyCode` (ISO 4217, such
  as `'USD'`) are required. `countryCode` (ISO 3166-1 alpha-2, such as `'US'`) is required for
  EEA / SCA merchants; see the Google Pay API reference for the other optional fields.

##### Returns

`void`

##### Throws

When `transactionInfo` is incomplete or invalid (for example `totalPrice: '42.5'`),
  or when `googlePay` uses a recurring, deferred or automatic-reload enrollment (fixed per call).

##### Example

```javascript
sdk.setGooglePayTransactionInfo({
  totalPrice: '52.00',
  currencyCode: 'USD',
  countryCode: 'US',
});
```

***

#### tokenizeCashApp()

> **tokenizeCashApp**(`approved`, `paymentMethod`): `Promise`\<[`CashAppPayTokenizeResult`](#cashapppaytokenizeresult)\>

Creates a Spreedly `cash_app_pay` payment method for an approved Cash App request drawn by
the `cashApp` option. Call it after `cashAppApproved`, with that event's payload and the
shopper's details. Same result as `SpreedlyCashAppPay.tokenize()`: emits
`cashAppTokenGenerated` or `cashAppError`, and resolves to `{ token, grantId, paymentMethod }`
or `{ error }`. The card form's fields are not used.

After `TOKENIZATION_FAILED`, call `updateAuthDetails()` and then `tokenizeCashApp()` again
with the same approval. After a success, calling it again with the same approval resolves to
the same result without a request or an event.

##### Parameters

###### approved

[`CashAppPayApprovedEvent`](#cashapppayapprovedevent)

The `cashAppApproved` payload of the current request.

###### paymentMethod

[`CashAppPayPaymentMethodData`](#cashapppaypaymentmethoddata)

Spreedly `payment_method` fields.
  `email` is required; `country` must be `US` and defaults to it. Other fields (`first_name`,
  …) are sent as given. A missing `email` or another `country` fails with
  `INVALID_PAYMENT_METHOD` before any request. `payment_method_type` is always `cash_app_pay`.

##### Returns

`Promise`\<[`CashAppPayTokenizeResult`](#cashapppaytokenizeresult)\>

The token, grant and payment method, or `{ error }`.

##### Example

```javascript
sdk.on('cashAppApproved', async (approved) => {
  const { token, grantId, error } = await sdk.tokenizeCashApp(approved, {
    email: 'shopper@example.com',
    first_name: 'Jane',
    last_name: 'Shopper',
  });
  if (!error) await chargeOnServer(token, grantId);
});
```

### Offsite Payments

#### clearOffsitePayment()

> **clearOffsitePayment**(): `void`

Clear offsite payment configuration

Clears the stored offsite payment configuration.
Use this if you need to reset the offsite payment setup.

##### Returns

`void`

##### Example

```javascript
sdk.clearOffsitePayment();
```

***

#### setupOffsitePayment()

> **setupOffsitePayment**(`config`): `void`

Setup offsite payment configuration

Stores the offsite payment method configuration to be used when submitting.
Call this before calling submitOffsitePayment().

Two flows are supported based on whether redirectUrl is provided:
- With redirectUrl: Form-based flow that redirects to Spreedly, then back to your URL with token
- Without redirectUrl: API-based flow that emits 'offsiteTokenGenerated' event with the token

##### Parameters

###### config

[`OffsitePaymentConfig`](#offsitepaymentconfig)

Configuration for the offsite payment method

##### Returns

`void`

##### Example

```javascript
// Redirect flow (PayPal, etc.)
sdk.setupOffsitePayment({
  paymentMethodType: 'paypal',
  redirectUrl: 'https://yoursite.com/payment-callback'
});

// API flow (EBANX, NuPay, etc.) - no redirect needed
sdk.setupOffsitePayment({
  paymentMethodType: 'pix',
  email: 'customer@example.com',
  fullName: 'Ana Santos Araujo',
  documentId: '853.513.468-93',
  country: 'BR',
  phoneNumber: '8522847035'
});
```

***

#### submitOffsitePayment()

> **submitOffsitePayment**(): `void`

Submit offsite payment - creates payment method via form redirect or API

Two flows are supported based on the configuration:

**With redirectUrl (Form-based flow):**
Creates a hidden form and submits to Spreedly's transparent redirect endpoint.
The browser will redirect to Spreedly, then back to your redirectUrl with the token.

**Without redirectUrl (API-based flow):**
Makes a direct API call to create the payment method. On success, emits
'offsiteTokenGenerated' event with { token, paymentMethodType } and clears
the stored config. On error, emits 'offsitePaymentError' with a sanitized
[SanitizedPaymentError](#sanitizedpaymenterror) payload (`{ message, status?, errors? }`) —
the raw request (customer PII) is never included, so the payload is safe to
log.

Requires setupOffsitePayment() to be called first.

##### Returns

`void`

##### Throws

If setupOffsitePayment() was not called first

##### Example

```javascript
// Redirect flow
sdk.setupOffsitePayment({
  paymentMethodType: 'paypal',
  redirectUrl: 'https://yoursite.com/payment-callback'
});
sdk.submitOffsitePayment();
// Browser redirects to Spreedly → then to redirectUrl?token=XXXX

// API flow
sdk.on('offsiteTokenGenerated', (data) => {
  console.log('Token:', data.token);
});
sdk.on('offsitePaymentError', (error) => {
  console.error('Error:', error.message);
});
sdk.setupOffsitePayment({
  paymentMethodType: 'pix',
  email: 'customer@example.com',
  fullName: 'Ana Santos',
  documentId: '853.513.468-93',
  country: 'BR'
});
sdk.submitOffsitePayment();
// Token received via 'offsiteTokenGenerated' event
```

### ACH (deprecated API)

#### ~~clearACHPayment()~~

> **clearACHPayment**(): `void`

Clear ACH payment configuration

Clears the stored ACH payment configuration. Use this if you need to
reset the ACH payment setup (for example after a failed submission
before re-collecting account details).

##### Returns

`void`

##### Deprecated

Part of the deprecated merchant-collected ACH API — use `SpreedlyACHFields`
(Hosted Fields) or `SpreedlyACHForm` (Express Checkout) instead. See the deprecation note on `setupACHPayment`.

***

#### ~~setupACHPayment()~~

> **setupACHPayment**(`config`): `void`

Setup ACH (bank account) payment configuration

Stores the bank account details that will be tokenized when
`submitACHPayment()` is called. The merchant collects these values
in their own UI; this SDK does not render any input fields for ACH.

Required: `bankRoutingNumber`, `bankAccountNumber`, and either
`fullName` OR (`firstName` AND `lastName`).

Note: routing-number / account-number format validation is delegated
to Spreedly Core. Invalid values surface via the `achPaymentError`
event after `submitACHPayment()` is called.

##### Parameters

###### config

[`ACHPaymentConfig`](#achpaymentconfig)

ACH payment configuration

##### Returns

`void`

##### Deprecated

Use `SpreedlyACHFields` (Hosted Fields) or `SpreedlyACHForm` (Express
Checkout) instead. This method has the merchant collect the routing and account numbers
in its own inputs, so they pass through the merchant's application state. The new classes
collect them in Spreedly-hosted iframes (like card number/CVV), keeping them out of the
merchant's data-security scope. It still works, but a future release will remove it.
Older versions keep it.

##### Throws

If required fields are missing

##### Example

```javascript
sdk.setupACHPayment({
  bankRoutingNumber: '021000021',
  bankAccountNumber: '9876543210',
  fullName: 'Bob Smith',
  bankAccountType: 'checking',
  bankAccountHolderType: 'personal',
});
```

***

#### ~~submitACHPayment()~~

> **submitACHPayment**(): `void`

Submit ACH payment - creates a bank_account payment method via API

Makes a direct API call to Spreedly's payment_methods endpoint. On
success, emits the `achTokenGenerated` event with `{ token, last4 }` and
clears the stored config. On error, emits `achPaymentError` with a
sanitized [SanitizedPaymentError](#sanitizedpaymenterror) payload
(`{ message, status?, errors? }`) — the raw request (bank account/routing
numbers) is never included, so the payload is safe to log.

Requires `setupACHPayment()` to be called first.

##### Returns

`void`

##### Deprecated

Use `SpreedlyACHFields` (Hosted Fields) or `SpreedlyACHForm` (Express
Checkout) instead — see the deprecation note on `setupACHPayment`. It still works, but a
future release will remove it.

##### Throws

If `setupACHPayment()` was not called first

##### Example

```javascript
sdk.on('achTokenGenerated', ({ token, last4 }) => {
  // Send token to your backend to run the gateway purchase
});
sdk.on('achPaymentError', (error) => {
  console.error('ACH error:', error.message);
});

sdk.setupACHPayment({ ... });
sdk.submitACHPayment();
```

### Stripe Radar

#### stripeRadar()

> **stripeRadar**(`publishableKey`, `options?`): `Promise`\<`string` \| `null`\>

Creates a Stripe Radar session and resolves with its session id.

Stripe Radar collects fraud signals from the browser. Pass the resulting
session id to your backend so it can be forwarded to Stripe when the
payment is processed. This is the modern parity for the legacy
`Spreedly.stripeRadar(publishableKey, callback, options)` API.

Stripe.js must already be loaded on the page
(`<script src="https://js.stripe.com/v3/"></script>`). The session id is
returned to you only — it is NOT attached to tokenization automatically.

##### Parameters

###### publishableKey

`string`

Your Stripe publishable key (starts with `pk_`)

###### options?

[`StripeRadarOptions`](#striperadaroptions)

Optional settings, e.g. `stripeAccount` for Stripe Connect

##### Returns

`Promise`\<`string` \| `null`\>

The radar session id, or `null` if creation failed

##### Example

```javascript
const radarSessionId = await sdk.stripeRadar('pk_test_...');
if (radarSessionId) {
  // send radarSessionId to your backend alongside the payment token
}
```

### Validation

#### addValidation()

> **addValidation**(`fieldName`, `validator`): `void`

Registers a custom validator for one non-sensitive form field, layered on top of the SDK's
own validation rather than replacing it. The SDK's built-in checks always run first — the
API-safety floor (UTF-16 encodability, character limits, name charset) and then the
`isRequired` gate — and your validator only runs for values that already passed both. It
cannot relax a built-in rule, but it can reject a value the SDK would have accepted.

Your validator runs on your own page, never inside the checkout iframe, so PAN, CVV, month,
and year are never passed to it. The iframe re-filters the validator field list before
posting values to the parent, so those keys cannot be requested either. It runs when the
shopper leaves a field and again on submit (not on every keystroke), and it also runs on
empty values when the field is not required — that is how you express a conditional
requirement. When it reports a failure, the message renders inline on that field and
submission is blocked before any network call.

Calling this twice for the same field replaces the previous validator. Registering before
`expressCheckout()` is fine — the registration is kept in memory and applied once the form
mounts. If `fieldName` is not a validatable field or `validator` is not a function, the call
is ignored with a logged warning — it never throws. If your validator throws or returns
something unusable, the SDK fails open (that field passes the custom rule) and emits `error`
plus `consoleError`, so a bug in your code cannot silently block every checkout.

##### Parameters

###### fieldName

`string`

The field to validate. Required. One of the additional fields
  (`'full_name'`, `'email'`, `'company'`, `'address1'`, `'address2'`, `'city'`, `'state'`,
  `'zip'`, `'country'`, `'phone_number'`, `'house_number_or_name'`, `'street'`,
  `'street_line2'`, `'phone_number_country_code'`, `'phone_number_area_code'`, and their
  `shipping_*` twins) or a cardholder name field (`'first_name'`, `'last_name'`). The PCI
  fields (`'number'`, `'verification_value'`) and date fields (`'month'`, `'year'`) are not
  accepted.

###### validator

`CustomFieldValidator`

Called with the field's current value exactly as typed (not trimmed) and the form's other
  non-sensitive values keyed by Spreedly param name (`number`, `verification_value`, `month`,
  and `year` are always absent). Return `{ isValid: false, errorMessage }`
  to fail with a message, `{ isValid: true }` to pass, or `{ isValid: false }` to fail with
  a generic message. Must be synchronous — returning a Promise is treated as a bug and fails
  open.

##### Returns

`void`

##### Example

```javascript
const sdk = new SpreedlyExpressCheckout(authDetails);

sdk.addField('zip', { label: 'ZIP code' });
sdk.addField('country', { label: 'Country' });

// Simple format rule
sdk.addValidation('zip', value => {
  const ok = /^\d{5}(-\d{4})?$/.test(value);
  return { isValid: ok, errorMessage: ok ? void : 'Enter a valid US ZIP code' };
});

// Cross-field rule — the second argument holds the other field values
sdk.addValidation('state', (value, fields) => {
  if (fields.country !== 'US') return { isValid: true };
  const ok = US_STATES.includes(value);
  return { isValid: ok, errorMessage: ok ? void : 'Select a valid US state' };
});

// Conditional requirement — zip is not marked isRequired, but is mandatory
// for US shoppers. Validators run on empty values too.
sdk.addValidation('zip', (value, fields) => {
  if (fields.country !== 'US') return { isValid: true };
  const ok = Boolean(value.trim());
  return { isValid: ok, errorMessage: ok ? void : 'ZIP is required for US addresses' };
});

sdk.expressCheckout({ parentContainerId: 'payment-container' });
```

***

#### removeValidation()

> **removeValidation**(`fieldName`): `void`

Removes the custom validator previously registered for a field with `addValidation()`,
restoring built-in-only validation for it. Every other field is unaffected, and the SDK's
own rules for this field (character limits, UTF-16, charset, `isRequired`) keep working
exactly as before — those were never replaced. Removing the last registered validator also
removes the iframe round-trip entirely, so validation returns to being fully synchronous.

If `fieldName` is not a validatable field the call is ignored with a logged warning; if it
is valid but has no validator registered, the call is a silent no-op. It never throws.

##### Parameters

###### fieldName

`string`

The field whose validator should be removed. Required. Same set
  of names accepted by `addValidation()`.

##### Returns

`void`

##### Example

```javascript
sdk.addValidation('zip', value => {
  const ok = /^\d{5}$/.test(value);
  return { isValid: ok, errorMessage: ok ? void : 'Enter a 5-digit ZIP' };
});

// Later — e.g. the shopper switched to a country where the rule no longer applies
sdk.removeValidation('zip');
```

***

## SpreedlyACHForm

`SpreedlyACHForm` is a prebuilt bank account form for a US or Canadian bank account, in one
Spreedly-hosted iframe. It's a separate class in the Express Checkout bundle, exposed as
`window.SpreedlyACHForm`, and doesn't need a `SpreedlyExpressCheckout` instance. Create it
with the same auth details: `const form = new SpreedlyACHForm(authDetails)`, then call
`mount()`. See `docs/ach-payments/ach-form/INTEGRATION_GUIDE.md`.

### Constructor

> **new SpreedlyACHForm**(`authDetails`): `SpreedlyACHForm`

Creates a `SpreedlyACHForm` instance. Call `mount()` afterwards to show the form.

#### Parameters

##### authDetails

`AuthDetails`

Spreedly auth: `environment_key`, `certificate_token`, `nonce`,
  `signature`, `timestamp`. All are required non-empty strings or the constructor throws.

#### Returns

`SpreedlyACHForm`

#### Example

```ts
const form = new SpreedlyACHForm({
  environment_key: 'your-environment-key',
  certificate_token: 'your-certificate-token',
  nonce: 'server-generated-nonce',
  signature: 'server-generated-signature',
  timestamp: 'server-generated-timestamp',
});
```

### Lifecycle

#### close()

> **close**(`hardDestroy?`): `void`

Removes the form from the page. By default this is a soft close: your `on()`
callbacks are kept, so you can call `mount()` again on the same instance. Pass `true`
to destroy the instance (same as `destroy()`). Does nothing if the form isn't mounted.

##### Parameters

###### hardDestroy?

`boolean` = `false`

##### Returns

`void`

##### Example

```ts
form.close();
```

***

#### destroy()

> **destroy**(): `void`

Removes the form and tears the instance down: the message listener and all `on()`
callbacks are removed. Create a new `SpreedlyACHForm` to show the form again.

##### Returns

`void`

##### Example

```ts
form.destroy();
```

***

#### mount()

> **mount**(`options?`): `void`

Shows the ACH form. Pass `parentContainerId` (same option name as the card form's
`expressCheckout()`) to embed it in that element; it fills the element, so give the
element a height. Omit `parentContainerId` to open the form as a
dialog — a centered card over a dimmed page — with its own close button.

The buyer submits with the form's own button. The form validates, tokenizes inside the
iframe, and emits `tokenGenerated` with `{ message, tokenResponse, shouldRetain }` (the
same shape as the card form; the token is at `tokenResponse.payment_method.token`) or
`error`.

##### Parameters

###### options?

`ACHFormMountOptions` = `{}`

##### Returns

`void`

##### Example

```ts
// Embedded
form.mount({ parentContainerId: 'ach-form-container' });

// Dialog, with a custom title and the account holder type field hidden
form.mount({
  uiConfig: {
    textConfig: { title: 'Pay by bank' },
    achFormFields: { bank_account_holder_type: { isHidden: true } },
  },
  submitParams: { metadata: { order_id: '1234' } },
});
```

***

#### updateAuthDetails()

> **updateAuthDetails**(`authDetails`): `void`

Replaces the auth details the form uses for later submits. Each set of auth details works
for one request to Spreedly. When `error` carries the key
`errors.replayed_tokenization_nonce` (already used) or `errors.invalid_tokenization_timestamp`
(older than 30 minutes), get new ones from your backend, call this, then ask the customer to
submit again. `environment_key` and `certificate_token` must be the same as the
constructor's.

##### Parameters

###### authDetails

`AuthDetails`

New signed credentials. All five fields are required non-empty
  strings, or this throws.

##### Returns

`void`

##### Example

```ts
form.on('error', async error => {
  const keys = (error?.errors || []).map(e => e.key);
  if (keys.includes('errors.replayed_tokenization_nonce') ||
      keys.includes('errors.invalid_tokenization_timestamp')) {
    form.updateAuthDetails(await fetchAuthDetailsFromYourBackend());
    showMessage('Please try again.');
  }
});
```

### Events

#### on()

> **on**(`event`, `callback`): `void`

Registers a callback for one of the SpreedlyACHForm events: `ready` (the form iframe
has loaded), `tokenGenerated`, `error`, or `close` (the buyer closed the dialog).
Unknown event names are ignored with a warning.

##### Parameters

###### event

`TSpreedlyACHFormCallbacks`

###### callback

`SpreedlyACHFormCallback`

##### Returns

`void`

##### Example

```ts
form.on('ready', () => console.log('ACH form ready'));
```

***

## Type Definitions

### ACHFormFieldConfig

> **ACHFormFieldConfig** = `object`

Per-field settings in `uiConfig.achFormFields`. Every key is optional.

## Properties

### isHidden

> **isHidden**: `boolean`

Ignored for the name, routing and account number fields, which are always shown.

***

### isRequired

> **isRequired**: `boolean`

Ignored for the name, routing and account number fields, which are always required.

***

### label

> **label**: `string`

***

### placeholder

> **placeholder**: `string`

Has no effect on the two dropdowns (account type, account holder type).

***

### size

> **size**: `number`

Grid width out of 12.

***

### styles

> **styles**: `TextfieldStyles`

### ACHFormMountOptions

> **ACHFormMountOptions** = `object`

Options passed to `SpreedlyACHForm.mount()`.

## Properties

### className?

> `optional` **className?**: `string`

Optional CSS class for the generated iframe element.

***

### id?

> `optional` **id?**: `string`

Optional `id` for the generated iframe element.

***

### parentContainerId?

> `optional` **parentContainerId?**: `string`

Element id to embed the form in. Omit it to open the form as a dialog (a centered card over a dimmed page).

***

### submitParams?

> `optional` **submitParams?**: [`ACHFormSubmitParams`](#achformsubmitparams)

***

### uiConfig?

> `optional` **uiConfig?**: `Partial`\<[`ACHFormUIConfig`](#achformuiconfig)\>

### ACHFormSubmitParams

> **ACHFormSubmitParams** = `object`

Non-sensitive values sent with the tokenization request.

## Properties

### mandate?

> `optional` **mandate?**: [`Mandate`](#mandate)

***

### metadata?

> `optional` **metadata?**: `Record`\<`string`, `string`\>

### ACHFormTokenGeneratedPayload

> **ACHFormTokenGeneratedPayload** = `object`

`tokenGenerated` payload — same shape as the Express Checkout card form's: a message and
the whole Spreedly transaction (`tokenResponse`; the token is at
`tokenResponse.payment_method.token`). Spreedly masks the bank numbers in it.
`shouldRetain` is whether the buyer ticked the save-account checkbox — always present,
`false` when the checkbox isn't shown. The SDK does not retain anything: the merchant's
backend retains the payment method afterwards if it wants to.

## Properties

### message

> **message**: `string`

***

### shouldRetain

> **shouldRetain**: `boolean`

***

### tokenResponse

> **tokenResponse**: `unknown`

### ACHFormUIConfig

> **ACHFormUIConfig** = `object`

Look and copy of the prebuilt ACH form. Every key is optional; omitted values use the
defaults (title "Bank account", submit "Submit", footer "Powered by Spreedly",
processing "Processing...", no save-account checkbox).

## Properties

### achFormFields

> **achFormFields**: `Partial`\<`Record`\<[`TACHFormField`](#tachformfield), `Partial`\<[`ACHFormFieldConfig`](#achformfieldconfig)\>\>\>

***

### saveAccountCheckboxLabel

> **saveAccountCheckboxLabel**: `string`

***

### showSaveAccountCheckbox

> **showSaveAccountCheckbox**: `boolean`

Shows a "save this account" checkbox (default `false`); its value is reported as `shouldRetain`.

***

### styles

> **styles**: `UIStyleConfig`

Theme overrides, same shape as the Express Checkout card form's `uiConfig.styles`.

***

### textConfig

> **textConfig**: `Partial`\<`Record`\<[`TACHFormTextElement`](#tachformtextelement), `string`\>\>

### ACHPaymentConfig

> **ACHPaymentConfig** = `object`

Configuration for tokenizing a US or Canadian bank account (ACH), passed to
`setupACHPayment(config)`. Provide the account holder's name either as `fullName`
OR as `firstName` + `lastName`. Routing- and account-number formats are validated
by Spreedly Core (not client-side); the SDK only checks that required fields are present.

## Properties

### address1?

> `optional` **address1?**: `string`

Billing address line 1. Optional (gateway-dependent).

***

### address2?

> `optional` **address2?**: `string`

Billing address line 2. Optional (gateway-dependent).

***

### bankAccountHolderType?

> `optional` **bankAccountHolderType?**: `"personal"` \| `"business"`

Account holder type. Optional; one of `'personal'` or `'business'`.

***

### bankAccountNumber

> **bankAccountNumber**: `string`

Bank account number. Required.

***

### bankAccountType?

> `optional` **bankAccountType?**: `"checking"` \| `"savings"`

Account type. Optional; one of `'checking'` or `'savings'`.

***

### bankName?

> `optional` **bankName?**: `string`

Bank name. Optional.

***

### bankRoutingNumber

> **bankRoutingNumber**: `string`

Bank routing number. Required, exactly 9 digits. For US accounts this must be a
valid ABA routing number (checksum-verified by the SDK); for Canadian accounts it
is the 9-digit electronic routing number beginning with `0`. `setupACHPayment`
throws `Routing number is invalid` for values that can be neither.

***

### city?

> `optional` **city?**: `string`

Billing city. Optional (gateway-dependent).

***

### country?

> `optional` **country?**: `string`

Two-letter country code. Optional; Spreedly supports `'US'` and `'CA'` for ACH.

***

### email?

> `optional` **email?**: `string`

Account holder email. Optional (gateway-dependent).

***

### firstName?

> `optional` **firstName?**: `string`

Account holder's first name. Use together with `lastName` when `fullName` is not provided.

***

### fullName?

> `optional` **fullName?**: `string`

Account holder's full name. Provide this **or** `firstName` + `lastName`.

***

### lastName?

> `optional` **lastName?**: `string`

Account holder's last name. Use together with `firstName` when `fullName` is not provided.

***

### mandate?

> `optional` **mandate?**: [`Mandate`](#mandate)

Opaque mandate data stored on the payment method; the shape is owned by Spreedly Core and forwarded verbatim. Optional.

***

### metadata?

> `optional` **metadata?**: `Record`\<`string`, `string`\>

Arbitrary key/value metadata stored on the payment method. Optional.

***

### phoneNumber?

> `optional` **phoneNumber?**: `string`

Account holder phone number. Optional (gateway-dependent).

***

### retained?

> `optional` **retained?**: `boolean`

When `true`, request that Spreedly retain the payment method after creation. Optional.

***

### state?

> `optional` **state?**: `string`

Billing state/province. Optional (gateway-dependent).

***

### zip?

> `optional` **zip?**: `string`

Billing postal/ZIP code. Optional (gateway-dependent).

### ApplePayButtonOptions

> **ApplePayButtonOptions** = `object`

Read once, at `mount()`. Sizes are CSS lengths.

## Properties

### borderRadius?

> `optional` **borderRadius?**: `string`

***

### boxSizing?

> `optional` **boxSizing?**: `string`

***

### height?

> `optional` **height?**: `string`

Default `'44px'`, Apple's recommended touch target. Apple's minimum height is 30px.

***

### locale?

> `optional` **locale?**: `string`

***

### padding?

> `optional` **padding?**: `string`

Padding on each side of the button. Apple's default is 0.

***

### style?

> `optional` **style?**: [`ApplePayButtonStyle`](#applepaybuttonstyle)

Default `'black'`, which Apple says is for white or light backgrounds. On a dark background
use `'white'`; on a light background without enough contrast use `'white-outline'`.

***

### type?

> `optional` **type?**: [`ApplePayButtonType`](#applepaybuttontype)

Default `'plain'`: Apple's button with no call to action, which fits every flow (purchase,
subscription, donation) and has the smallest minimum width (100px; 140px for the others).

***

### width?

> `optional` **width?**: `string`

Default `'100%'`, so the button fills the container you give it.

### ApplePayButtonStyle

> **ApplePayButtonStyle** = *typeof* `ApplePayButtonStyles`\[keyof *typeof* `ApplePayButtonStyles`\]

### ApplePayButtonType

> **ApplePayButtonType** = *typeof* `ApplePayButtonTypes`\[keyof *typeof* `ApplePayButtonTypes`\]

### ApplePayConfig

> **ApplePayConfig** = `object`

## Properties

### billingContact?

> `optional` **billingContact?**: [`ApplePayPaymentContact`](#applepaypaymentcontact)

A billing address on file, shown as the default in the sheet. The shopper can pick another.
Needs `'postalAddress'` in `requiredBillingContactFields`. Personal data: never logged,
emitted or sent to Spreedly by the SDK.

***

### button?

> `optional` **button?**: [`ApplePayButtonOptions`](#applepaybuttonoptions)

***

### checkPaymentCredentialStatus?

> `optional` **checkPaymentCredentialStatus?**: `boolean`

Asks Apple whether the shopper has a card in Wallet that can pay you, and reports it as
`paymentCredentialStatus` on `applePayReady`. Off by default. Apple advises it only to make
Apple Pay the default option or to show its button on a product page. When on, the SDK also
hides the button if Apple reports `applePayUnsupported`, which outside Safari includes a
merchant ID or domain Apple hasn't registered.

***

### countryCode

> **countryCode**: `string`

ISO 3166-1 alpha-2 code of the merchant's principal place of business (Apple). Ask your payment
processor which code to use.

***

### currencyCode

> **currencyCode**: `string`

ISO 4217.

***

### environmentKey

> **environmentKey**: `string`

Your Spreedly environment key, the same one your auth details carry.

***

### getAuthDetails

> **getAuthDetails**: () => `Promise`\<[`AuthDetails`](#authdetails)\>

Fresh, server-signed Spreedly auth. Called each time the shopper approves in the sheet, and
again on a retry.

#### Returns

`Promise`\<[`AuthDetails`](#authdetails)\>

***

### merchantCapabilities?

> `optional` **merchantCapabilities?**: `string`[]

***

### merchantIdentifier

> **merchantIdentifier**: `string`

The merchant's Apple Merchant ID. Used for `applePayCapabilities` when
`checkPaymentCredentialStatus` is on; never sent to Spreedly.

***

### metadata?

> `optional` **metadata?**: `Record`\<`string`, `string`\>

***

### onValidateMerchant

> **onValidateMerchant**: (`request`) => `Promise`\<`unknown`\>

The merchant's server requests a merchant session from Apple and returns it unchanged.

#### Parameters

##### request

[`ApplePayValidateMerchantRequest`](#applepayvalidatemerchantrequest)

#### Returns

`Promise`\<`unknown`\>

***

### processPayment?

> `optional` **processPayment?**: (`result`) => `Promise`\<[`ApplePayPaymentOutcome`](#applepaypaymentoutcome)\>

Optional: charge while the sheet is still open, so the sheet shows the real result.

#### Parameters

##### result

[`ApplePayTokenResult`](#applepaytokenresult)

#### Returns

`Promise`\<[`ApplePayPaymentOutcome`](#applepaypaymentoutcome)\>

***

### recurringPaymentRequest?

> `optional` **recurringPaymentRequest?**: [`ApplePayRecurringPaymentRequest`](#applepayrecurringpaymentrequest)

***

### requiredBillingContactFields?

> `optional` **requiredBillingContactFields?**: [`ApplePayContactField`](#applepaycontactfield)[]

***

### requiredShippingContactFields?

> `optional` **requiredShippingContactFields?**: [`ApplePayContactField`](#applepaycontactfield)[]

***

### shippingContact?

> `optional` **shippingContact?**: [`ApplePayPaymentContact`](#applepaypaymentcontact)

A shipping contact on file, shown as the default in the sheet. The shopper can pick another.
Needs `requiredShippingContactFields`. Personal data: never logged, emitted or sent to
Spreedly by the SDK.

***

### shippingType?

> `optional` **shippingType?**: [`ApplePayShippingType`](#applepayshippingtype)

How the items reach the shopper: Apple uses it to label the shipping information in the sheet.
Apple's default is `'shipping'`.

***

### supportedCountries?

> `optional` **supportedCountries?**: `string`[]

***

### supportedNetworks?

> `optional` **supportedNetworks?**: `string`[]

Apple network names, in the order you prefer: for a co-badged card Apple uses the first one
listed. Default: `visa`, `masterCard`, `amex`, `discover`, `jcb`, `maestro`, `elo`,
`cartesBancaires`, `interac`, `mada`, `bancontact`, `dankort` (Apple networks that are Spreedly
card brands). List only the networks your gateway processes, or the shopper can approve a card
your gateway then declines. A network the browser's Apple Pay version is too old for is left
out, with a warning logged to Spreedly. In Saudi Arabia, list `mada` if you accept debit cards
(Apple's rule).

***

### testCardNumber?

> `optional` **testCardNumber?**: `string`

For testing: Spreedly uses this number in place of the card number in Apple's payment data, and
the payment method can't be used on a production gateway. Remove before going live.

***

### total

> **total**: [`ApplePayLineItem`](#applepaylineitem)

### ApplePayContactField

> **ApplePayContactField** = *typeof* `ApplePayContactFields`\[keyof *typeof* `ApplePayContactFields`\]

### ApplePayError

> **ApplePayError** = `object`

## Properties

### code

> **code**: [`ApplePayErrorCode`](#applepayerrorcode)

***

### details?

> `optional` **details?**: `unknown`

***

### message

> **message**: `string`

### ApplePayErrorCode

> **ApplePayErrorCode** = *typeof* `ApplePayErrorCodes`\[keyof *typeof* `ApplePayErrorCodes`\]

### ApplePayLineItem

> **ApplePayLineItem** = `object`

A line in the sheet. `amount` is a decimal string in major units, e.g. `'42.00'`.
`type: 'pending'` marks an amount that isn't known yet.

## Properties

### amount

> **amount**: `string`

***

### label

> **label**: `string`

***

### type?

> `optional` **type?**: [`ApplePayLineItemType`](#applepaylineitemtype)

### ApplePayLineItemType

> **ApplePayLineItemType** = *typeof* `ApplePayLineItemTypes`\[keyof *typeof* `ApplePayLineItemTypes`\]

### ApplePayMountResult

> **ApplePayMountResult** = `object`

## Properties

### error?

> `optional` **error?**: `string`

### ApplePayPaymentContact

> **ApplePayPaymentContact** = `object`

Apple's contact object, unchanged. Every field is optional.

## Properties

### addressLines?

> `optional` **addressLines?**: `string`[]

***

### administrativeArea?

> `optional` **administrativeArea?**: `string`

***

### country?

> `optional` **country?**: `string`

***

### countryCode?

> `optional` **countryCode?**: `string`

***

### emailAddress?

> `optional` **emailAddress?**: `string`

***

### familyName?

> `optional` **familyName?**: `string`

***

### givenName?

> `optional` **givenName?**: `string`

***

### locality?

> `optional` **locality?**: `string`

***

### phoneNumber?

> `optional` **phoneNumber?**: `string`

***

### phoneticFamilyName?

> `optional` **phoneticFamilyName?**: `string`

***

### phoneticGivenName?

> `optional` **phoneticGivenName?**: `string`

***

### postalCode?

> `optional` **postalCode?**: `string`

***

### subAdministrativeArea?

> `optional` **subAdministrativeArea?**: `string`

***

### subLocality?

> `optional` **subLocality?**: `string`

### ApplePayPaymentCredentialStatus

> **ApplePayPaymentCredentialStatus** = `"paymentCredentialsAvailable"` \| `"paymentCredentialStatusUnknown"` \| `"paymentCredentialsUnavailable"`

Apple's `paymentCredentialStatus`, minus `applePayUnsupported` (that one draws nothing).

### ApplePayPaymentMethodType

> **ApplePayPaymentMethodType** = `"debit"` \| `"credit"` \| `"prepaid"` \| `"store"`

### ApplePayPaymentOutcome

> **ApplePayPaymentOutcome** = \{ `success`: `true`; \} \| \{ `errors?`: [`ApplePaySheetError`](#applepaysheeterror)[]; `message?`: `string`; `success`: `false`; \}

What `processPayment` returns.

## Union Members

### Type Literal

\{ `success`: `true`; \}

***

### Type Literal

\{ `errors?`: [`ApplePaySheetError`](#applepaysheeterror)[]; `message?`: `string`; `success`: `false`; \}

#### errors?

> `optional` **errors?**: [`ApplePaySheetError`](#applepaysheeterror)[]

#### message?

> `optional` **message?**: `string`

Why the charge was declined, for the shopper. Becomes the `applePayError` message. Apple's
sheet doesn't show it, so show it on your page. Without it: "The payment was declined."

#### success

> **success**: `false`

### ApplePayPaymentSummary

> **ApplePayPaymentSummary** = `object`

The `applePayPaymentAuthorized` payload. Display data only; no token.

## Properties

### billingContact?

> `optional` **billingContact?**: [`ApplePayPaymentContact`](#applepaypaymentcontact)

***

### cardNetwork?

> `optional` **cardNetwork?**: `string`

***

### displayName?

> `optional` **displayName?**: `string`

***

### paymentMethodType?

> `optional` **paymentMethodType?**: [`ApplePayPaymentMethodType`](#applepaypaymentmethodtype)

***

### shippingContact?

> `optional` **shippingContact?**: [`ApplePayPaymentContact`](#applepaypaymentcontact)

### ApplePayReadyPayload

> **ApplePayReadyPayload** = `object`

## Properties

### paymentCredentialStatus?

> `optional` **paymentCredentialStatus?**: [`ApplePayPaymentCredentialStatus`](#applepaypaymentcredentialstatus)

Only with `checkPaymentCredentialStatus`, and only when Apple answered within 3 s.

### ApplePayRecurringLineItem

> **ApplePayRecurringLineItem** = [`ApplePayLineItem`](#applepaylineitem) & `object`

Apple's recurring line item. Passed to Apple unchanged.

## Type Declaration

### paymentTiming?

> `optional` **paymentTiming?**: `"recurring"`

### recurringPaymentEndDate?

> `optional` **recurringPaymentEndDate?**: `Date`

### recurringPaymentIntervalCount?

> `optional` **recurringPaymentIntervalCount?**: `number`

### recurringPaymentIntervalUnit?

> `optional` **recurringPaymentIntervalUnit?**: `"year"` \| `"month"` \| `"day"` \| `"hour"` \| `"minute"`

### recurringPaymentStartDate?

> `optional` **recurringPaymentStartDate?**: `Date`

### ApplePayRecurringPaymentRequest

> **ApplePayRecurringPaymentRequest** = `object`

Asks Apple for a merchant token (MPAN) when the card network supports it. Passed to Apple
unchanged. Needs API version 14.

## Properties

### billingAgreement?

> `optional` **billingAgreement?**: `string`

***

### managementURL

> **managementURL**: `string`

***

### paymentDescription

> **paymentDescription**: `string`

***

### regularBilling

> **regularBilling**: [`ApplePayRecurringLineItem`](#applepayrecurringlineitem)

***

### tokenNotificationURL?

> `optional` **tokenNotificationURL?**: `string`

***

### trialBilling?

> `optional` **trialBilling?**: [`ApplePayRecurringLineItem`](#applepayrecurringlineitem)

### ApplePaySheetError

> **ApplePaySheetError** = `object`

Points Apple's sheet at the field that's wrong.

## Properties

### code

> **code**: [`ApplePaySheetErrorCode`](#applepaysheeterrorcode)

***

### contactField?

> `optional` **contactField?**: [`ApplePaySheetErrorContactField`](#applepaysheeterrorcontactfield)

***

### message?

> `optional` **message?**: `string`

### ApplePaySheetErrorCode

> **ApplePaySheetErrorCode** = *typeof* `ApplePaySheetErrorCodes`\[keyof *typeof* `ApplePaySheetErrorCodes`\]

### ApplePaySheetErrorContactField

> **ApplePaySheetErrorContactField** = *typeof* `ApplePaySheetErrorContactFields`\[keyof *typeof* `ApplePaySheetErrorContactFields`\]

### ApplePayShippingType

> **ApplePayShippingType** = *typeof* `ApplePayShippingTypes`\[keyof *typeof* `ApplePayShippingTypes`\]

### ApplePayTokenResult

> **ApplePayTokenResult** = [`ApplePayPaymentSummary`](#applepaypaymentsummary) & `object`

The `applePayTokenGenerated` payload, also passed to `processPayment`.

## Type Declaration

### cardType?

> `optional` **cardType?**: `string`

Spreedly's `card_type`, e.g. `'visa'`.

### isMerchantToken

> **isMerchantToken**: `boolean`

`true` when Apple issued a merchant token, which the merchant can charge for later
merchant-initiated payments. `false` for a device token.

### last4?

> `optional` **last4?**: `string`

Spreedly's `last_four_digits`: the last four digits of the device account number Apple created
for the card, not of the card itself. For display, prefer `displayName`, which shows the
card's own digits.

### merchantTokenIdentifier?

> `optional` **merchantTokenIdentifier?**: `string`

The merchant token's identifier (`mpan_metadata.merchant_token_identifier`), when there is one.

### mpanMetadata?

> `optional` **mpanMetadata?**: `Record`\<`string`, `unknown`\>

Spreedly's `mpan_metadata`, left out when empty (as it is for a device token). Use
`isMerchantToken` to tell the token type.

### paymentMethod

> **paymentMethod**: `Record`\<`string`, `unknown`\>

The Spreedly payment method as Core returned it, unfiltered. Card numbers are masked, but it
can hold the shopper's name, addresses, email and phone.

### sheetClosedEarly?

> `optional` **sheetClosedEarly?**: `boolean`

Only with `processPayment`: Apple closed the sheet before `processPayment` returned.

### token

> **token**: `string`

The Spreedly payment method token.

### ApplePayTotalUpdate

> **ApplePayTotalUpdate** = `object`

What `setTotal()` takes.

## Properties

### total

> **total**: [`ApplePayLineItem`](#applepaylineitem)

### ApplePayUnavailablePayload

> **ApplePayUnavailablePayload** = `object`

## Properties

### reason

> **reason**: [`ApplePayUnavailableReason`](#applepayunavailablereason)

### ApplePayUnavailableReason

> **ApplePayUnavailableReason** = *typeof* `ApplePayUnavailableReasons`\[keyof *typeof* `ApplePayUnavailableReasons`\]

### ApplePayValidateMerchantRequest

> **ApplePayValidateMerchantRequest** = `object`

## Properties

### validationURL

> **validationURL**: `string`

### AuthDetails

> **AuthDetails** = `object`

The signed authentication credentials passed to the SDK constructor
(`new SpreedlyHostedFields(authDetails)` / `new SpreedlyExpressCheckout(authDetails)`).

These identify your Spreedly environment and authorize each tokenization/recache
request. Every field is required. If any field is missing or empty, the constructor throws
`Invalid auth details. Ensure valid values for environment_key, certificate_token,
nonce, signature, and timestamp are provided.`. The `nonce`, `signature`, and
`timestamp` form a signed request that must be generated server-side (never in the
browser), so your certificate's private key is not exposed.

## Properties

### certificate\_token

> **certificate\_token**: `string`

The token of the Spreedly certificate whose private key signed this request. Required.

***

### environment\_key

> **environment\_key**: `string`

Your Spreedly environment key, identifying the environment that will hold the tokenized payment method. Required.

***

### nonce

> **nonce**: `string`

A unique, single-use value included in the server-side signature to prevent replay of the request. Required.

***

### signature

> **signature**: `string`

The signature produced server-side over the request (using the certificate's private key) that authorizes this tokenization. Required.

***

### timestamp

> **timestamp**: `string`

The UTC timestamp that was included when generating the signature, used to bound the request's validity window. Required.

### CashAppPayApprovedEvent

> **CashAppPayApprovedEvent** = `object`

Payload for `cashAppApproved`: Pay Kit's approval. Pass it to `tokenize()`.

## Properties

### customerProfile?

> `optional` **customerProfile?**: `object`

#### cashtag?

> `optional` **cashtag?**: `string`

#### id?

> `optional` **id?**: `string`

***

### grants?

> `optional` **grants?**: `object`

#### onFile?

> `optional` **onFile?**: `PayKitGrant`

#### payment?

> `optional` **payment?**: `PayKitGrant`

***

### referenceId?

> `optional` **referenceId?**: `string`

### CashAppPayButtonOptions

> **CashAppPayButtonOptions** = `object`

## Properties

### label?

> `optional` **label?**: `CashAppPayButtonLabel`

***

### shape?

> `optional` **shape?**: `CashAppPayButtonShape`

***

### size?

> `optional` **size?**: `CashAppPayButtonSize`

***

### theme?

> `optional` **theme?**: `CashAppPayButtonTheme`

***

### width?

> `optional` **width?**: `CashAppPayButtonWidth`

### CashAppPayCheckoutOptions

> **CashAppPayCheckoutOptions** = `object`

## Properties

### amount

> **amount**: `number`

Amount in the lowest currency unit (cents).

***

### currency?

> `optional` **currency?**: `"USD"`

***

### referenceId?

> `optional` **referenceId?**: `string`

### CashAppPayCheckoutResult

> **CashAppPayCheckoutResult** = `object`

## Properties

### error?

> `optional` **error?**: `string`

### CashAppPayConfig

> **CashAppPayConfig** = `object`

## Properties

### authDetails

> **authDetails**: [`AuthDetails`](#authdetails)

***

### button?

> `optional` **button?**: [`CashAppPayButtonOptions`](#cashapppaybuttonoptions)

***

### clientId

> **clientId**: `string`

***

### environment?

> `optional` **environment?**: [`CashAppPayEnvironment`](#cashapppayenvironment)

***

### redirectURL

> **redirectURL**: `string`

***

### referenceId?

> `optional` **referenceId?**: `string`

***

### renderTarget

> **renderTarget**: `string` \| `HTMLElement`

***

### scopeId

> **scopeId**: `string`

### CashAppPayEnvironment

> **CashAppPayEnvironment** = `"sandbox"` \| `"production"`

### CashAppPayError

> **CashAppPayError** = `object`

## Properties

### code

> **code**: [`CashAppPayErrorCode`](#cashapppayerrorcode)

***

### details?

> `optional` **details?**: `unknown`

***

### message

> **message**: `string`

### CashAppPayErrorCode

> **CashAppPayErrorCode** = `"CUSTOMER_REQUEST_FAILED"` \| `"DEVELOPER_ERROR"` \| `"INITIALIZATION_FAILED"` \| `"INVALID_CHECKOUT_OPTIONS"` \| `"INVALID_PAYMENT_METHOD"` \| `"NOT_APPROVED"` \| `"NOT_INITIALIZED"` \| `"RENDER_FAILED"` \| `"SDK_LOAD_FAILED"` \| `"TOKENIZATION_FAILED"` \| `"UPDATE_REJECTED"`

### CashAppPayPaymentMethodData

> **CashAppPayPaymentMethodData** = `Record`\<`string`, `unknown`\> & `object`

Spreedly `payment_method` fields for `tokenize()`. `email` is required. `country` is `US`, the
only supported value, and defaults to it. Other fields (`first_name`, `last_name`,
`full_name`, `address1`, `city`, `state`, `zip`, `phone_number`, `metadata`, …) are optional
and sent to Spreedly as given; Spreedly validates only `email` and `country`. See
https://developer.spreedly.com/reference/create-payment-method for the full list.
`payment_method_type` is always `cash_app_pay`.

## Type Declaration

### country?

> `optional` **country?**: `"US"`

### email

> **email**: `string`

### CashAppPaySetupResult

> **CashAppPaySetupResult** = `object`

## Properties

### error?

> `optional` **error?**: `string`

### CashAppPayTokenGeneratedEvent

> **CashAppPayTokenGeneratedEvent** = `object`

Payload for `cashAppTokenGenerated`. Send `token` and `grantId` to your server.

## Properties

### grantId

> **grantId**: `string`

***

### paymentMethod

> **paymentMethod**: `Record`\<`string`, `unknown`\>

***

### token

> **token**: `string`

### CashAppPayTokenizeResult

> **CashAppPayTokenizeResult** = `Partial`\<[`CashAppPayTokenGeneratedEvent`](#cashapppaytokengeneratedevent)\> & `object`

What `tokenize()` resolves to: the `cashAppTokenGenerated` payload, or `{ error }`.

## Type Declaration

### error?

> `optional` **error?**: `string`

### ExpressCheckoutApplePayConfig

> **ExpressCheckoutApplePayConfig** = `Omit`\<[`ApplePayConfig`](#applepayconfig), `"environmentKey"`\>

The `applePay` option of `expressCheckout()`: the `SpreedlyApplePay` configuration without
`environmentKey` (Express Checkout supplies it), but **including `getAuthDetails`**: Spreedly
accepts each nonce once, so Apple Pay can't reuse the card form's auth. `metadata` is the only
metadata on Apple Pay payment methods; `submitParams` and `updateSubmitParams()` apply to card
tokens only.

### ExpressCheckoutCashAppConfig

> **ExpressCheckoutCashAppConfig** = `Omit`\<[`CashAppPayConfig`](#cashapppayconfig), `"authDetails"` \| `"renderTarget"`\> & `object`

## Type Declaration

### amount

> **amount**: `number`

### currency?

> `optional` **currency?**: `"USD"`

### ExpressCheckoutGooglePayConfig

> **ExpressCheckoutGooglePayConfig** = `Omit`\<[`GooglePayConfig`](#googlepayconfig), `"authDetails"`\>

The `googlePay` option of `expressCheckout()`: the `SpreedlyGooglePay` configuration without
`authDetails`, which Express Checkout supplies from its own constructor. `button.buttonSizeMode`
defaults to `'fill'` so Google's button spans the wallet row. `metadata` is the only metadata on
Google Pay payment methods: `submitParams` and `updateSubmitParams()` apply to card tokens only.
See the Google Pay API reference for every field.

### FormField

> **FormField** = `object`

## Properties

### fieldName

> **fieldName**: `TCardMandatoryFormFields` \| [`TCardAdditionalFormFields`](#tcardadditionalformfields)

***

### isHidden?

> `optional` **isHidden?**: `boolean`

***

### isMasked

> **isMasked**: `boolean`

***

### isRequired

> **isRequired**: `boolean`

***

### label

> **label**: `string`

***

### placeholder

> **placeholder**: `string`

***

### size

> **size**: `number`

***

### styles

> **styles**: `TextfieldStyles`

### GooglePayAddress

> **GooglePayAddress** = `object`

Shopper-visible address from the Google Pay sheet.

## Properties

### address1?

> `optional` **address1?**: `string`

***

### address2?

> `optional` **address2?**: `string`

***

### address3?

> `optional` **address3?**: `string`

***

### administrativeArea?

> `optional` **administrativeArea?**: `string`

***

### countryCode?

> `optional` **countryCode?**: `string`

***

### iso3166AdministrativeArea?

> `optional` **iso3166AdministrativeArea?**: `string`

ISO 3166-2 code for `administrativeArea`; only with `format: 'FULL-ISO3166'`.

***

### locality?

> `optional` **locality?**: `string`

***

### name?

> `optional` **name?**: `string`

***

### phoneNumber?

> `optional` **phoneNumber?**: `string`

***

### postalCode?

> `optional` **postalCode?**: `string`

***

### sortingCode?

> `optional` **sortingCode?**: `string`

### GooglePayAssuranceDetails

> **GooglePayAssuranceDetails** = `object`

Google's validation of the returned credential (`assuranceDetailsRequired`). When both are
`true` Google says no step-up is needed; otherwise run your usual risk checks and 3DS.

## Properties

### accountVerified?

> `optional` **accountVerified?**: `boolean`

***

### cardHolderAuthenticated?

> `optional` **cardHolderAuthenticated?**: `boolean`

### GooglePayAuthMethod

> **GooglePayAuthMethod** = *typeof* `GooglePayAuthMethods`\[keyof *typeof* `GooglePayAuthMethods`\]

### GooglePayAutomaticReloadTransactionInfo

> **GooglePayAutomaticReloadTransactionInfo** = `GooglePayEnrollmentInfo` & `object`

Enrollment for automatic reload of a stored balance.

## Type Declaration

### label

> **label**: `string`

e.g. `'Gift Card Reload'`, at most 100 characters. Required.

### minimumBalanceAmount

> **minimumBalanceAmount**: `string`

Balance at which a reload triggers; non-negative, may be `'0.00'`. Required.

### reloadAmount

> **reloadAmount**: `string`

Amount charged per reload; non-zero. Required.

### GooglePayButtonOptions

> **GooglePayButtonOptions** = `object`

Options forwarded to Google's `createButton()`. Brand compliance stays with Google.

## Properties

### buttonBorderType?

> `optional` **buttonBorderType?**: `"default_border"` \| `"no_border"`

***

### buttonColor?

> `optional` **buttonColor?**: `"default"` \| `"black"` \| `"white"`

***

### buttonLocale?

> `optional` **buttonLocale?**: `string`

ISO 639-1. Defaults to the browser language.

***

### buttonRadius?

> `optional` **buttonRadius?**: `number`

Corner radius in px, 0 to half the button height.

***

### buttonSizeMode?

> `optional` **buttonSizeMode?**: `"static"` \| `"fill"`

***

### buttonType?

> `optional` **buttonType?**: `"book"` \| `"buy"` \| `"checkout"` \| `"donate"` \| `"order"` \| `"pay"` \| `"plain"` \| `"subscribe"`

### GooglePayCallbackIntent

> **GooglePayCallbackIntent** = *typeof* `GooglePayCallbackIntents`\[keyof *typeof* `GooglePayCallbackIntents`\]

### GooglePayCardNetwork

> **GooglePayCardNetwork** = *typeof* `GooglePayCardNetworks`\[keyof *typeof* `GooglePayCardNetworks`\]

### GooglePayCheckoutOption

> **GooglePayCheckoutOption** = *typeof* `GooglePayCheckoutOptions`\[keyof *typeof* `GooglePayCheckoutOptions`\]

### GooglePayConfig

> **GooglePayConfig** = `object`

## Properties

### allowCreditCards?

> `optional` **allowCreditCards?**: `boolean`

Set `false` to refuse credit cards (required for UK gambling merchants).

***

### allowedAuthMethods?

> `optional` **allowedAuthMethods?**: [`GooglePayAuthMethod`](#googlepayauthmethod)[]

Defaults to `['PAN_ONLY', 'CRYPTOGRAM_3DS']`. Narrow to `['CRYPTOGRAM_3DS']` to avoid 3DS.

***

### allowedCardNetworks?

> `optional` **allowedCardNetworks?**: [`GooglePayCardNetwork`](#googlepaycardnetwork)[]

Any subset of Google's networks: `AMEX`, `DISCOVER`, `INTERAC`, `JCB`, `MASTERCARD`, `VISA`,
plus the Brazilian combo-card networks `ELECTRON`, `MAESTRO`, `ELO`, `ELO_DEBIT` (those need
`transactionInfo.countryCode: 'BR'` and both networks of each credit/debit pair listed).
Defaults to `['AMEX', 'DISCOVER', 'JCB', 'MASTERCARD', 'VISA']`. List only networks your
Spreedly gateway can process.

***

### allowedIssuerCountryCodes?

> `optional` **allowedIssuerCountryCodes?**: `string`[]

Only cards issued in these ISO 3166-1 alpha-2 countries. Exclusive with `blockedIssuerCountryCodes`.

***

### allowPrepaidCards?

> `optional` **allowPrepaidCards?**: `boolean`

Set `false` to refuse prepaid cards. Google's default allows them.

***

### assuranceDetailsRequired?

> `optional` **assuranceDetailsRequired?**: `boolean`

Ask Google for `assuranceDetails` (account verified / cardholder authenticated).

***

### authDetails

> **authDetails**: [`AuthDetails`](#authdetails)

Certificate-based auth from the merchant's backend. `environment_key` doubles as the
`gatewayMerchantId` Google seals the token for, so the merchant cannot misconfigure it.
Fixed for the life of the instance, as with `SpreedlyHostedFields`: sign fresh params and
create a new instance for each checkout.

***

### automaticReloadTransactionInfo?

> `optional` **automaticReloadTransactionInfo?**: [`GooglePayAutomaticReloadTransactionInfo`](#googlepayautomaticreloadtransactioninfo)

Enroll the card for automatic reload of a stored balance.

***

### billingAddressParameters?

> `optional` **billingAddressParameters?**: `GooglePayBillingAddressParameters`

***

### billingAddressRequired?

> `optional` **billingAddressRequired?**: `boolean`

***

### blockedIssuerCountryCodes?

> `optional` **blockedIssuerCountryCodes?**: `string`[]

No cards issued in these countries. Exclusive with `allowedIssuerCountryCodes`.

***

### button?

> `optional` **button?**: [`GooglePayButtonOptions`](#googlepaybuttonoptions)

***

### callbackIntents?

> `optional` **callbackIntents?**: [`GooglePayCallbackIntent`](#googlepaycallbackintent)[]

`callbackIntents` to declare besides `PAYMENT_AUTHORIZATION`, which the SDK always adds.
`OFFER`, `SHIPPING_ADDRESS` and `SHIPPING_OPTION` need `onPaymentDataChange`. When omitted
they are derived: `SHIPPING_ADDRESS` / `SHIPPING_OPTION` from the shipping flags and `OFFER`
from `offerInfo`, whenever `onPaymentDataChange` is set.

***

### cspNonce?

> `optional` **cspNonce?**: `string`

CSP nonce Google applies to the `<style>` / `<script>` it injects (Google's `nonce`
option). Put the same nonce on your pay.js `<script>` tag.

***

### deferredTransactionInfo?

> `optional` **deferredTransactionInfo?**: [`GooglePayDeferredTransactionInfo`](#googlepaydeferredtransactioninfo)

Enroll the card for a charge at a later date.

***

### emailRequired?

> `optional` **emailRequired?**: `boolean`

***

### environment

> **environment**: [`GooglePayEnvironment`](#googlepayenvironment)

***

### existingPaymentMethodRequired?

> `optional` **existingPaymentMethodRequired?**: `boolean`

Also ask whether the shopper already has a matching card; reported as `paymentMethodPresent`
on `googlePayReady`. Always `true` in `TEST`.

***

### merchantInfo

> **merchantInfo**: [`GooglePayMerchantInfo`](#googlepaymerchantinfo)

***

### metadata?

> `optional` **metadata?**: `Record`\<`string`, `string`\>

***

### offerInfo?

> `optional` **offerInfo?**: [`GooglePayOfferInfo`](#googlepayofferinfo)

Offers applied when the sheet first opens. Enables the `OFFER` intent by default.

***

### onPaymentDataChange?

> `optional` **onPaymentDataChange?**: (`change`) => [`GooglePayDataUpdate`](#googlepaydataupdate) \| `Promise`\<[`GooglePayDataUpdate`](#googlepaydataupdate)\>

Called while the sheet is open when the shopper changes shipping address or option, or
enters a promo code. Return the recalculated totals. Must settle within 20 seconds.

#### Parameters

##### change

[`GooglePayPaymentDataChange`](#googlepaypaymentdatachange)

#### Returns

[`GooglePayDataUpdate`](#googlepaydataupdate) \| `Promise`\<[`GooglePayDataUpdate`](#googlepaydataupdate)\>

***

### recurringTransactionInfo?

> `optional` **recurringTransactionInfo?**: [`GooglePayRecurringTransactionInfo`](#googlepayrecurringtransactioninfo)

Enroll the card for a recurring charge (subscription).

***

### shippingAddressParameters?

> `optional` **shippingAddressParameters?**: `GooglePayShippingAddressParameters`

***

### shippingAddressRequired?

> `optional` **shippingAddressRequired?**: `boolean`

***

### shippingOptionParameters?

> `optional` **shippingOptionParameters?**: `GooglePayShippingOptionParameters`

***

### shippingOptionRequired?

> `optional` **shippingOptionRequired?**: `boolean`

Requires `shippingAddressRequired`, `shippingOptionParameters` and `onPaymentDataChange`.

***

### testCardNumber?

> `optional` **testCardNumber?**: `string`

Spreedly decrypts the Google Pay payload but stores this test PAN instead, so the payment
method can only be used on a test gateway. Use it with a real card and `PRODUCTION` to check
real-payload decryption (Spreedly's second testing step); leave it out with Google's test card
suite. The SDK logs a warning when it is set in `PRODUCTION`. Remove it before going live.

***

### transactionInfo?

> `optional` **transactionInfo?**: [`GooglePayTransactionInfo`](#googlepaytransactioninfo)

A one-time payment. Update it later with `setTransactionInfo()`.

### GooglePayDataUpdate

> **GooglePayDataUpdate** = `object`

What `onPaymentDataChange` returns. The merchant returns data; the SDK builds Google's
`PaymentDataRequestUpdate` from it.

## Properties

### error?

> `optional` **error?**: `object`

Shown to the shopper in the sheet, next to the field it concerns.

#### message

> **message**: `string`

#### reason

> **reason**: `GooglePayDataChangeErrorReason`

***

### offerInfo?

> `optional` **offerInfo?**: [`GooglePayOfferInfo`](#googlepayofferinfo)

The offers now applied. Does not change prices — return `transactionInfo` as well.

***

### shippingOptionParameters?

> `optional` **shippingOptionParameters?**: `GooglePayShippingOptionParameters`

***

### transactionInfo?

> `optional` **transactionInfo?**: [`GooglePayTransactionInfo`](#googlepaytransactioninfo)

The full, recalculated transaction info (Google replaces, it does not merge).

### GooglePayDeferredTransactionInfo

> **GooglePayDeferredTransactionInfo** = `GooglePayEnrollmentInfo` & `object`

Enrollment for a transaction charged later (e.g. a reservation).

## Type Declaration

### billingDateTime

> **billingDateTime**: `string`

When the transaction is processed, RFC 3339, in the future. Required.

### displayItems?

> `optional` **displayItems?**: [`GooglePayDisplayItem`](#googlepaydisplayitem)[]

### label

> **label**: `string`

e.g. `'Hotel Room Reservation'`, at most 100 characters. Required.

### price?

> `optional` **price?**: `string`

Required and non-zero for `FINAL` / `ESTIMATED`; must be omitted for `NOT_CURRENTLY_KNOWN`.

### priceStatus

> **priceStatus**: `GooglePayPriceStatus`

### GooglePayDisplayItem

> **GooglePayDisplayItem** = `object`

## Properties

### label

> **label**: `string`

***

### price

> **price**: `string`

***

### status?

> `optional` **status?**: `"FINAL"` \| `"PENDING"`

Defaults to `'FINAL'`.

***

### type

> **type**: `GooglePayDisplayItemType`

### GooglePayEnvironment

> **GooglePayEnvironment** = *typeof* `GooglePayEnvironments`\[keyof *typeof* `GooglePayEnvironments`\]

### GooglePayError

> **GooglePayError** = `object`

## Properties

### code

> **code**: [`GooglePayErrorCode`](#googlepayerrorcode)

***

### details?

> `optional` **details?**: [`SanitizedPaymentError`](#sanitizedpaymenterror) \| \{ `statusCode?`: `string`; `statusMessage?`: `string`; \} \| `unknown`

Sanitized Spreedly Core error, or the raw Google `statusCode` — never request data.

***

### message

> **message**: `string`

### GooglePayErrorCode

> **GooglePayErrorCode** = *typeof* `GooglePayErrorCodes`\[keyof *typeof* `GooglePayErrorCodes`\]

### GooglePayMerchantInfo

> **GooglePayMerchantInfo** = `object`

Identifies the merchant to Google. Each Spreedly customer owns their own Google Pay & Wallet
Console profile.

## Properties

### merchantId?

> `optional` **merchantId?**: `string`

***

### merchantName

> **merchantName**: `string`

### GooglePayMountResult

> **GooglePayMountResult** = `object`

## Properties

### error?

> `optional` **error?**: `string`

### GooglePayOfferDetail

> **GooglePayOfferDetail** = `object`

## Properties

### description

> **description**: `string`

What the code does, shown to the shopper.

***

### redemptionCode

> **redemptionCode**: `string`

The promo code, as entered in the sheet.

### GooglePayOfferInfo

> **GooglePayOfferInfo** = `object`

## Properties

### offers

> **offers**: [`GooglePayOfferDetail`](#googlepayofferdetail)[]

### GooglePayPaymentDataChange

> **GooglePayPaymentDataChange** = `object`

What the merchant's `onPaymentDataChange` receives. Google redacts the shipping address to the
fields needed for tax and shipping calculation until the shopper authorizes.

## Properties

### redemptionCodes?

> `optional` **redemptionCodes?**: `string`[]

Every promo code entered in the sheet, including already-approved ones (`OFFER` intent).

***

### shippingAddress?

> `optional` **shippingAddress?**: `object`

#### administrativeArea?

> `optional` **administrativeArea?**: `string`

#### countryCode?

> `optional` **countryCode?**: `string`

#### iso3166AdministrativeArea?

> `optional` **iso3166AdministrativeArea?**: `string`

Only with shipping `format: 'FULL-ISO3166'`.

#### locality?

> `optional` **locality?**: `string`

#### postalCode?

> `optional` **postalCode?**: `string`

***

### shippingOptionId?

> `optional` **shippingOptionId?**: `string`

Id of the selected shipping option, when the shopper picked one.

***

### trigger

> **trigger**: `GooglePayDataChangeTrigger`

### GooglePayPaymentSummary

> **GooglePayPaymentSummary** = `object`

Display-only card and contact details, safe to render. Never the sealed token.

## Properties

### assuranceDetails?

> `optional` **assuranceDetails?**: [`GooglePayAssuranceDetails`](#googlepayassurancedetails)

Present when `assuranceDetailsRequired` is set.

***

### billingAddress?

> `optional` **billingAddress?**: [`GooglePayAddress`](#googlepayaddress)

***

### cardFundingSource?

> `optional` **cardFundingSource?**: `string`

`'CREDIT'`, `'DEBIT'`, `'PREPAID'` or `'UNKNOWN'`.

***

### cardNetwork?

> `optional` **cardNetwork?**: `string`

***

### email?

> `optional` **email?**: `string`

***

### last4?

> `optional` **last4?**: `string`

***

### shippingAddress?

> `optional` **shippingAddress?**: [`GooglePayAddress`](#googlepayaddress)

***

### shippingOptionId?

> `optional` **shippingOptionId?**: `string`

### GooglePayReady

> **GooglePayReady** = `object`

Payload of `googlePayReady`.

## Properties

### paymentMethodPresent?

> `optional` **paymentMethodPresent?**: `boolean`

Only with `existingPaymentMethodRequired`: the shopper already has a matching card.

### GooglePayRecurringTransactionInfo

> **GooglePayRecurringTransactionInfo** = `GooglePayEnrollmentInfo` & `object`

Enrollment for a recurring transaction (subscription).

## Type Declaration

### introductoryPeriodInfo?

> `optional` **introductoryPeriodInfo?**: `GooglePayIntroductoryPeriodInfo`

### recurrenceItems

> **recurrenceItems**: `GooglePayRecurrencePeriodItem`[]

At least one. Required.

### GooglePayShippingOption

> **GooglePayShippingOption** = `object`

## Properties

### description?

> `optional` **description?**: `string`

***

### id

> **id**: `string`

***

### label

> **label**: `string`

### GooglePayTokenResult

> **GooglePayTokenResult** = [`GooglePayPaymentSummary`](#googlepaypaymentsummary) & `object`

Payload of `googlePayTokenGenerated`.

## Type Declaration

### googlePayType?

> `optional` **googlePayType?**: [`GooglePayType`](#googlepaytype)

### paymentMethod

> **paymentMethod**: `CardPaymentMethodResponse`\[`"transaction"`\]\[`"payment_method"`\]

The Spreedly payment method as returned by Core (masked card fields only).

### token

> **token**: `string`

Spreedly payment method token — run the transaction server-side with it.

### GooglePayTransactionInfo

> **GooglePayTransactionInfo** = `object`

A one-time payment. Exactly one of the four transaction info shapes must be configured.

## Properties

### checkoutOption?

> `optional` **checkoutOption?**: [`GooglePayCheckoutOption`](#googlepaycheckoutoption)

The sheet's submit button: `'DEFAULT'` (Google decides "Continue" or "Pay"),
`'COMPLETE_IMMEDIATE_PURCHASE'` ("Pay now", `totalPriceStatus: 'FINAL'` only) or
`'CONTINUE_TO_REVIEW'` ("Review Order").

***

### countryCode?

> `optional` **countryCode?**: `string`

ISO 3166-1 alpha-2 country of the acquiring bank, e.g. `'US'`. Optional, but required for
EEA and other SCA countries, and must be `'BR'` when `allowedCardNetworks` includes the
Brazilian combo-card networks.

***

### currencyCode

> **currencyCode**: `string`

ISO 4217 alphabetic code, e.g. `'USD'`. Must match the currency you charge. Required.

***

### displayItems?

> `optional` **displayItems?**: [`GooglePayDisplayItem`](#googlepaydisplayitem)[]

***

### totalPrice

> **totalPrice**: `string`

Decimal string matching `^[0-9]+(\.[0-9][0-9])?$`, e.g. `'42.00'`. Google rejects numbers. Required.

***

### totalPriceLabel?

> `optional` **totalPriceLabel?**: `string`

Required when `displayItems` are set.

***

### totalPriceStatus?

> `optional` **totalPriceStatus?**: `GooglePayTotalPriceStatus`

Defaults to `'FINAL'`.

***

### transactionId?

> `optional` **transactionId?**: `string`

A unique id for this attempt — optional, but Google encourages it for troubleshooting.

### GooglePayType

> **GooglePayType** = `"TOKENIZED_CARD"` \| `"NON_TOKENIZED_CARD"`

`TOKENIZED_CARD` (from `CRYPTOGRAM_3DS`) already carries authentication — run it without 3DS.
`NON_TOKENIZED_CARD` (from `PAN_ONLY`) may need a 3DS step-up, through 3DS Global
(`sca_provider_key`): Spreedly refuses `attempt_3dsecure` for Google Pay payment methods.

### GooglePayUnavailable

> **GooglePayUnavailable** = `object`

Payload of `googlePayUnavailable`.

## Properties

### reason

> **reason**: [`GooglePayErrorCode`](#googlepayerrorcode)

### Mandate

> **Mandate** = `Record`\<`string`, `unknown`\>

Opaque mandate data forwarded verbatim to Spreedly Core. Core owns the mandate
schema and performs all validation; the SDK does not interpret, shape, or
validate this object beyond checking that it is non-empty before forwarding it.

### OffsitePaymentConfig

> **OffsitePaymentConfig** = `object`

Configuration for creating an offsite / alternative payment method, passed to
`setupOffsitePayment(config)`. The required fields vary by `paymentMethodType`;
the address/contact fields below are used by the LATAM methods that need them.
Provide the customer's name either as `fullName` OR as `firstName` + `lastName`.

## Properties

### address1?

> `optional` **address1?**: `string`

Address line 1. Optional (method-dependent).

***

### address2?

> `optional` **address2?**: `string`

Address line 2. Optional (method-dependent).

***

### city?

> `optional` **city?**: `string`

City. Optional (method-dependent).

***

### country?

> `optional` **country?**: `string`

Two-letter country code (e.g. `'BR'`, `'MX'`, `'CL'`, `'AR'`). Optional (method-dependent).

***

### documentId?

> `optional` **documentId?**: `string`

National ID / taxpayer ID (e.g. CPF for Brazil). Optional (method-dependent).

***

### email?

> `optional` **email?**: `string`

Customer email. Optional (method-dependent).

***

### firstName?

> `optional` **firstName?**: `string`

Customer first name. Use together with `lastName` when `fullName` is not provided.

***

### fullName?

> `optional` **fullName?**: `string`

Customer full name. Provide this **or** `firstName` + `lastName`.

***

### lastName?

> `optional` **lastName?**: `string`

Customer last name. Use together with `firstName` when `fullName` is not provided.

***

### paymentMethodType

> **paymentMethodType**: `string`

The offsite payment method to create — e.g. `'paypal'`, `'pix'`,
`'boleto_bancario'`, `'oxxo'`, `'nupay'`, `'khipu'`, `'rapipago'`. Required.

***

### phoneNumber?

> `optional` **phoneNumber?**: `string`

Customer phone number. Optional (method-dependent).

***

### redirectUrl?

> `optional` **redirectUrl?**: `string`

URL to redirect to after the payment method is created. When provided, the SDK
uses the form-based redirect flow instead of the API flow. Optional.

***

### state?

> `optional` **state?**: `string`

State/province. Optional (method-dependent).

***

### zip?

> `optional` **zip?**: `string`

Postal/ZIP code. Optional (method-dependent).

### PPCPButtonColor

> **PPCPButtonColor** = `"gold"` \| `"blue"` \| `"white"` \| `"black"`

### PPCPButtonKind

> **PPCPButtonKind** = `"paypal"` \| `"venmo"` \| `"payLater"` \| `"payPalCredit"`

### PPCPButtonLabel

> **PPCPButtonLabel** = `"checkout"` \| `"pay"` \| `"buynow"` \| `"subscribe"` \| `"donate"`

### PPCPPaymentMethodType

> **PPCPPaymentMethodType** = `"paypal"` \| `"venmo"` \| `"paylater"` \| `"paypal_credit"`

### PPCPPresentationMode

> **PPCPPresentationMode** = `"auto"` \| `"popup"` \| `"redirect"` \| `"payment-handler"`

### PazeAddress

> **PazeAddress** = `object`

## Properties

### city?

> `optional` **city?**: `string`

***

### countryCode?

> `optional` **countryCode?**: `string`

***

### line1?

> `optional` **line1?**: `string`

***

### state?

> `optional` **state?**: `string`

***

### zip?

> `optional` **zip?**: `string`

### PazeCheckoutOptions

> **PazeCheckoutOptions** = `object`

## Properties

### actionCode?

> `optional` **actionCode?**: `"START_FLOW"` \| `"CHANGE_CARD"` \| `"CHANGE_SHIPPING_ADDRESS"`

***

### emailAddress?

> `optional` **emailAddress?**: `string`

***

### intent?

> `optional` **intent?**: `"EXPRESS_CHECKOUT"`

***

### sessionId?

> `optional` **sessionId?**: `string`

***

### shippingPreference?

> `optional` **shippingPreference?**: `"NONE"` \| `string`

***

### transactionValue

> **transactionValue**: `object`

#### transactionAmount

> **transactionAmount**: `string`

#### transactionCurrencyCode

> **transactionCurrencyCode**: `string`

### PazeCheckoutResult

> **PazeCheckoutResult** = `object`

## Properties

### consumer?

> `optional` **consumer?**: `object`

#### countryCode?

> `optional` **countryCode?**: `string`

#### emailAddress?

> `optional` **emailAddress?**: `string`

#### firstName?

> `optional` **firstName?**: `string`

#### fullName?

> `optional` **fullName?**: `string`

#### lastName?

> `optional` **lastName?**: `string`

#### mobileNumber?

> `optional` **mobileNumber?**: `object`

##### mobileNumber.countryCode?

> `optional` **countryCode?**: `string`

##### mobileNumber.phoneNumber?

> `optional` **phoneNumber?**: `string`

***

### maskedCard?

> `optional` **maskedCard?**: `object`

#### billingAddress?

> `optional` **billingAddress?**: [`PazeAddress`](#pazeaddress)

#### digitalCardData?

> `optional` **digitalCardData?**: `object`

##### digitalCardData.artUri?

> `optional` **artUri?**: `string`

#### digitalCardId?

> `optional` **digitalCardId?**: `string`

#### panExpirationMonth?

> `optional` **panExpirationMonth?**: `string`

#### panExpirationYear?

> `optional` **panExpirationYear?**: `string`

#### panLastFour?

> `optional` **panLastFour?**: `string`

#### paymentCardBrand?

> `optional` **paymentCardBrand?**: `string`

#### paymentCardNetwork?

> `optional` **paymentCardNetwork?**: `string`

#### paymentCardType?

> `optional` **paymentCardType?**: `string`

***

### sessionId?

> `optional` **sessionId?**: `string`

***

### shippingAddress?

> `optional` **shippingAddress?**: [`PazeAddress`](#pazeaddress) & `object`

#### Type Declaration

##### deliveryContactDetails?

> `optional` **deliveryContactDetails?**: `object`

###### deliveryContactDetails.contactFullName?

> `optional` **contactFullName?**: `string`

###### deliveryContactDetails.contactPhoneNumber?

> `optional` **contactPhoneNumber?**: `object`

###### deliveryContactDetails.contactPhoneNumber.countryCode?

> `optional` **countryCode?**: `string`

###### deliveryContactDetails.contactPhoneNumber.phoneNumber?

> `optional` **phoneNumber?**: `string`

### PazeClientConfig

> **PazeClientConfig** = `object`

## Properties

### id

> **id**: `string`

***

### name

> **name**: `string`

***

### profileId

> **profileId**: `string`

### PazeCompleteOptions

> **PazeCompleteOptions** = `object`

## Properties

### billingPreference?

> `optional` **billingPreference?**: `"ALL"` \| `"NONE"` \| `"ZIP_ONLY"`

***

### merchantCategoryCode?

> `optional` **merchantCategoryCode?**: `string`

***

### transactionType

> **transactionType**: `"PURCHASE"` \| `"CARD_ON_FILE"` \| `"BOTH"`

***

### transactionValue

> **transactionValue**: `object`

#### transactionAmount

> **transactionAmount**: `string`

#### transactionCurrencyCode

> **transactionCurrencyCode**: `string`

### PazeCompleteResult

> **PazeCompleteResult** = `object`

## Properties

### payloadId

> **payloadId**: `string`

***

### securedPayload

> **securedPayload**: `string`

***

### sessionId

> **sessionId**: `string`

### PazeConfig

> **PazeConfig** = `object`

## Properties

### buttonStyle?

> `optional` **buttonStyle?**: `PazeButtonStyle`

***

### clientConfig

> **clientConfig**: [`PazeClientConfig`](#pazeclientconfig)

***

### displayMode?

> `optional` **displayMode?**: `PazeDisplayMode`

***

### environment?

> `optional` **environment?**: [`PazeEnvironment`](#pazeenvironment)

***

### environmentKey?

> `optional` **environmentKey?**: `string`

***

### getCheckoutOptions

> **getCheckoutOptions**: () => [`PazeCheckoutOptions`](#pazecheckoutoptions)

Read on every button click to build the checkout call, so a changing cart total or email is
always current. Must be synchronous — awaiting inside the click handler spends the user
activation and the browser blocks Paze's popup.

#### Returns

[`PazeCheckoutOptions`](#pazecheckoutoptions)

***

### paymentElements

> **paymentElements**: `PazePaymentElements`

### PazeEnvironment

> **PazeEnvironment** = `"sandbox"` \| `"production"`

### PazeError

> **PazeError** = `object`

## Properties

### code

> **code**: [`PazeErrorCode`](#pazeerrorcode)

***

### details?

> `optional` **details?**: `unknown`

***

### message

> **message**: `string`

### PazeErrorCode

> **PazeErrorCode** = `"BUTTON_UNAVAILABLE"` \| `"CHECKOUT_FAILED"` \| `"CHECKOUT_INCOMPLETE"` \| `"COMPLETE_FAILED"` \| `"INITIALIZATION_FAILED"` \| `"MOUNT_FAILED"` \| `"NOT_INITIALIZED"` \| `"NO_SECURED_PAYLOAD"` \| `"UNSUPPORTED_ACTION"`

### PazeSetupResult

> **PazeSetupResult** = `object`

## Properties

### error?

> `optional` **error?**: `string`

### RecacheOptions

> **RecacheOptions** = `object`

Describes the saved, retained payment method whose CVV you want to re-cache, passed
as the second argument to `setRecache(token, options)`. These fields identify the
existing card (they are metadata about an already-tokenized payment method — the PAN
and CVV are never included here) and, together with the token, put the SDK into
recache mode so the shopper only has to re-enter their CVV. `storage_state` must be
`'retained'` or `setRecache` rejects the call and fires an `error` event; the
`allow_*` flags relax validation on the subsequent `recache()` call.

## Properties

### allow\_blank\_date?

> `optional` **allow\_blank\_date?**: `boolean`

When `true`, allows the recache to proceed even if the expiration date is blank. Optional; treated as `false` when omitted.

***

### allow\_blank\_name?

> `optional` **allow\_blank\_name?**: `boolean`

When `true`, allows the recache to proceed even if the cardholder name is blank. Optional; treated as `false` when omitted.

***

### allow\_expired\_date?

> `optional` **allow\_expired\_date?**: `boolean`

When `true`, allows the recache to proceed even if the card's expiration date is in the past. Optional; treated as `false` when omitted.

***

### card\_type

> **card\_type**: `string`

Card brand of the saved payment method, e.g. `'visa'`, `'master'`, `'american_express'`. Required. Used to size CVV validation for the brand (e.g. 4 digits for American Express) during the recache flow; it is NOT sent in the recache API request body, which carries only the new CVV plus the `allow_*` flags.

***

### first\_six\_digits?

> `optional` **first\_six\_digits?**: `string`

First six digits (BIN) of the saved card. Optional.

***

### full\_name?

> `optional` **full\_name?**: `string`

Cardholder name on the saved payment method. Optional.

***

### last\_four\_digits

> **last\_four\_digits**: `string`

Last four digits of the saved card. Required. Used only to prefill the disabled number field as a masked value (`****1234`); not sent to the recache API.

***

### month

> **month**: `string`

Expiration month of the saved card (e.g. `'12'`). Required.

***

### storage\_state

> **storage\_state**: `string`

Storage state of the payment method. Required, and must be exactly `'retained'` — any other value causes `setRecache` to emit an `error` (attribute `storage_state`) and abort.

***

### year

> **year**: `string`

Expiration year of the saved card (e.g. `'2025'`). Required.

### SanitizedPaymentError

> **SanitizedPaymentError** = `object`

Sanitized payment error emitted to the merchant's `achPaymentError` /
`offsitePaymentError` callbacks.

This is a shaped, safe-to-log projection of the underlying HTTP error. It is
deliberately built only from the server response and NEVER includes the raw
request (`config`/`request`), so sensitive request-body values — bank
account/routing numbers (ACH) or customer PII (offsite) — cannot leak into
merchant logs or third-party log/monitoring processors.

## Properties

### errors?

> `optional` **errors?**: [`SpreedlyServiceError`](#spreedlyserviceerror)[]

Validation details from Spreedly Core's response `errors` array, when available.

***

### message

> **message**: `string`

Human-readable error message (server message when available, otherwise a generic fallback).

***

### status?

> `optional` **status?**: `number`

HTTP status code from the response, when available.

### SpreedlyCheckoutPluginOptions

> **SpreedlyCheckoutPluginOptions** = `object`

## Properties

### applePay?

> `optional` **applePay?**: [`ExpressCheckoutApplePayConfig`](#expresscheckoutapplepayconfig)

***

### cashApp?

> `optional` **cashApp?**: [`ExpressCheckoutCashAppConfig`](#expresscheckoutcashappconfig)

***

### className?

> `optional` **className?**: `string`

***

### googlePay?

> `optional` **googlePay?**: [`ExpressCheckoutGooglePayConfig`](#expresscheckoutgooglepayconfig)

***

### id?

> `optional` **id?**: `string`

***

### parentContainerId?

> `optional` **parentContainerId?**: `string`

***

### submitParams?

> `optional` **submitParams?**: [`SubmitParams`](#submitparams)

***

### uiConfig

> **uiConfig**: [`UIConfig`](#uiconfig)

### SpreedlyServiceError

> **SpreedlyServiceError** = `object`

A single error entry from Spreedly Core's response `errors` array.

These describe *why* the request failed (e.g. an invalid routing number) and
never echo back the submitted account/routing/PII values, so they are safe to
surface and log.

## Properties

### attribute?

> `optional` **attribute?**: `string`

The request field the error applies to, e.g. `'bank_routing_number'`. Absent for non-field (base) errors.

***

### key

> **key**: `string`

Machine-readable error key, e.g. `'errors.invalid'` or `'errors.blank'`.

***

### message

> **message**: `string`

Human-readable description of the failure, e.g. `'is invalid'`.

### SubmitParams

> **SubmitParams** = `object`

Optional tokenization flags and metadata passed as the second argument to
SpreedlyHostedFields.submit (`submit(formData, submitParams)`). Every field is
optional — omit the argument entirely to tokenize with default (strict) validation.
Sensitive card data (PAN/CVV) is NEVER included here; those values stay inside the
hosted-field iframes. Note that the hosted-fields `submit()` only forwards `metadata`,
`mandate`, the three `allow_*` flags, and `eligible_for_card_updater` — the `allow_*`
flags are sent only when truthy, and `eligible_for_card_updater` is sent whenever it
is defined (including `false`).

## Properties

### allow\_blank\_date?

> `optional` **allow\_blank\_date?**: `boolean`

Optional. When `true`, allows tokenization with a blank/missing expiration date. Forwarded only when truthy; otherwise month/year are required.

***

### allow\_blank\_name?

> `optional` **allow\_blank\_name?**: `boolean`

Optional. When `true`, allows tokenization with a blank/missing cardholder name. Forwarded only when truthy; otherwise a name is required.

***

### allow\_expired\_date?

> `optional` **allow\_expired\_date?**: `boolean`

Optional. When `true`, allows tokenization to succeed even if the card's expiration date is in the past. Forwarded only when truthy; otherwise Spreedly rejects expired dates.

***

### eligible\_for\_card\_updater?

> `optional` **eligible\_for\_card\_updater?**: `boolean`

Optional. Marks the payment method as eligible for Spreedly's Account Updater (card-updater) service. Forwarded whenever it is defined, including when set to `false`.

***

### mandate?

> `optional` **mandate?**: [`Mandate`](#mandate)

Optional. Opaque mandate data stored alongside the resulting payment method; the shape is owned by Spreedly Core and forwarded verbatim. Defaults to an empty object (`{}`) when omitted.

***

### metadata?

> `optional` **metadata?**: `Record`\<`string`, `string`\>

Optional. Free-form key/value metadata stored alongside the resulting payment method. Defaults to an empty object (`{}`) when omitted.

***

### retained?

> `optional` **retained?**: `boolean`

Optional. Requests that Spreedly retain (permanently store) the payment method after tokenization rather than treating it as single-use. Note: not forwarded by the current hosted-fields `submit()` implementation.

### TACHFormField

> **TACHFormField** = *typeof* `ACHFormFields`\[keyof *typeof* `ACHFormFields`\]

### TACHFormTextElement

> **TACHFormTextElement** = *typeof* `ACHFormTextElement`\[keyof *typeof* `ACHFormTextElement`\]

### TCardAdditionalFormFields

> **TCardAdditionalFormFields** = *typeof* `AdditionalCardPaymentFormFields`\[keyof *typeof* `AdditionalCardPaymentFormFields`\]

### TCardPaymentFormFields

> **TCardPaymentFormFields** = *typeof* `AllCardPaymentFormFields`\[keyof *typeof* `AllCardPaymentFormFields`\]

### TSpreedlyACHFormCallbacks

> **TSpreedlyACHFormCallbacks** = *typeof* `SpreedlyACHFormCallbacks`\[keyof *typeof* `SpreedlyACHFormCallbacks`\]

### TTextElement

> **TTextElement** = *typeof* `TextElement`\[keyof *typeof* `TextElement`\]

### UIConfig

> **UIConfig** = `object`

Configuration for the prebuilt Express Checkout credit-card form: its visual styling,
user-facing text, which card/billing/shipping fields to render (and how), and a few
behavioral toggles. Pass this as `uiConfig` when initializing the SDK (e.g. via
`SpreedlyInitConfig`/`SpreedlyCheckoutPluginOptions`). Any omitted or partial values keep
the instance's current value, which starts as the SDK's `DEFAULT_UI_CONFIG` (title
"Spreedly Checkout", submit "Submit",
footer "Powered by Spreedly", processing "Processing...", the six mandatory card fields,
`twoDigitExpiry: false`, `showCardTypeIcon: true`).

## Properties

### cardPaymentFormFields

> **cardPaymentFormFields**: `Partial`\<`Record`\<[`TCardPaymentFormFields`](#tcardpaymentformfields), [`FormField`](#formfield)\>\>

The card, billing, and shipping fields to render, keyed by field name
(`TCardPaymentFormFields` — mandatory: `'first_name'`, `'last_name'`, `'number'`,
`'verification_value'`, `'month'`, `'year'`; plus additional/shipping fields such as
`'email'`, `'address1'`, `'country'`, `'shipping_zip'`, etc.). Each entry is a
[FormField](#formfield) describing that input's label, placeholder, requiredness, grid size,
masking, and per-field styles. `Partial`, so only the included fields are shown;
required key (defaults to the six mandatory card fields).

***

### saveCardCheckboxLabel?

> `optional` **saveCardCheckboxLabel?**: `string`

Label text for the "save this card" checkbox (used when `showSaveCardCheckbox` is `true`).
Optional; no default.

***

### showCardTypeIcon?

> `optional` **showCardTypeIcon?**: `boolean`

When `true`, show the detected card-brand icon inside the card-number field.
Optional; defaults to `true`.

***

### showSaveCardCheckbox?

> `optional` **showSaveCardCheckbox?**: `boolean`

When `true`, render a "save this card" checkbox in the form. Optional; when omitted the
checkbox is not shown.

***

### styles

> **styles**: `UIStyleConfig`

Theme/style overrides for the hosted form (button, text fields, typography, checkbox,
loader, paper background, and responsive root font sizes). All sub-fields are optional;
pass `{}` to accept the default theme. Required key (defaults to `{}`).

***

### textConfig

> **textConfig**: `Partial`\<`Record`\<[`TTextElement`](#ttextelement), `string`\>\>

User-facing copy keyed by text element: `'title'`, `'submitBtnText'`, `'footerText'`,
`'processingText'` and `'walletDividerText'` (the divider under the wallet row, shown only
with `applePay` or `googlePay`). Required key; any text element left out uses its default
("Spreedly Checkout", "Submit", "Powered by Spreedly", "Processing...", "or pay with card").

***

### twoDigitExpiry?

> `optional` **twoDigitExpiry?**: `boolean`

When `true`, collect the expiry year as two digits (YY) instead of four (YYYY).
Optional; defaults to `false`.
