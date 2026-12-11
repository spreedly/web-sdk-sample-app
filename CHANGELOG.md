# Changelog

All notable changes to the Spreedly Web SDK will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Cash App Pay (`SpreedlyCashAppPay`)**: new standalone integration, exposed as `window.SpreedlyCashAppPay` by both the Hosted Fields and Express Checkout bundles. See the [Cash App Pay Integration Guide](docs/cash-app-pay/INTEGRATION_GUIDE.md).
  - Create an instance with `await SpreedlyCashAppPay.load(config)` (not a constructor). Hosted Fields downloads the Cash App Pay code (`cashAppPay.js`, beside `index.js`) on first `load()`; Express Checkout already includes it.
  - You load Block's Pay Kit (`https://sandbox.kit.cash.app/v1/pay.js` / `https://kit.cash.app/v1/pay.js`). `setup()` initializes it with your Client ID, and `beginCheckout({ amount, currency, referenceId })` renders the Cash App Pay button.
  - Optional `button` options: `label` (`cashAppPay` default, `cashApp`, `pay`, `buy`, `cashOut`, `checkout`, `continue`, `connect`), `shape` (`round`/`semiround`), `size` (`medium`/`small`), `theme` (`dark`/`light`) and `width` (`static`/`full`). `scopeId` (your Cash App merchant ID or brand ID, `BRAND_…`) sets the Pay Kit payment scope.
  - The shopper approves by QR code (desktop) or in the Cash App app (mobile, returning to `redirectURL`). `cashAppApproved` delivers Pay Kit's approval object (grant ID at `grants.payment.grantId`).
  - `tokenize(approved, paymentMethod)` creates the Spreedly `cash_app_pay` payment method (`POST /v1/payment_methods.json` with certificate auth) and emits `cashAppTokenGenerated` (`token`, `grantId`, `paymentMethod`). `paymentMethod` requires `email`; `country` must be `US` (the default); other Spreedly `payment_method` fields are optional (see https://developer.spreedly.com/reference/create-payment-method). Calling it again after a success with the same approval resolves to the same result without a request or an event.
  - Your server purchases with the token on your Afterpay gateway, passing `grantId` as `gateway_specific_fields.afterpay.grant_id`.
  - Error codes include `NOT_APPROVED` (no matching approval), `INVALID_PAYMENT_METHOD` (checked before any request) and `TOKENIZATION_FAILED` (details `{ message, status?, errors? }` from Spreedly's response). A failed `setup()` can be retried.
  - `beginCheckout()` fails with `UPDATE_REJECTED` while an approval waits for `tokenize()`; after a decline, a failed request or a successful `tokenize()` it starts a new request. A call made while the first one is still starting has its options applied once the request exists.
  - Events: `cashAppReady`, `cashAppApproved`, `cashAppTokenGenerated`, `cashAppDeclined`, `cashAppDismissed`, `cashAppError`.
  - Also `restart()` for single-page apps (ignored, with a warning, until the first request exists), `destroy()`, and `updateAuthDetails(authDetails)` to replace the auth details after a `TOKENIZATION_FAILED`, then call `tokenize()` again with the same approval.
- **Telemetry**: `cash_app_pay.setup_completed`, `cash_app_pay.button_rendered`, `cash_app_pay.customer_interaction`, `cash_app_pay.request_completed`, `cash_app_pay.tokenization_completed`.
- **Cash App Pay on Express Checkout**: `expressCheckout({ cashApp })` draws the Cash App Pay button in the wallet row above the card form, the same place as `googlePay`. See the [Cash App Pay Integration Guide](docs/cash-app-pay/INTEGRATION_GUIDE.md).
  - `cashApp` is the `SpreedlyCashAppPay` config without `authDetails` and without `renderTarget` (the form supplies both), plus `amount` in cents so the button renders from `expressCheckout()` itself. `button.width` defaults to `'full'`. Your page still loads Pay Kit.
  - Embedded mode only (`parentContainerId`); dialog mode opens the card form without the button and fires `cashAppError` with `DEVELOPER_ERROR`. An invalid option does the same and does not throw.
  - Events (`cashAppReady`, `cashAppApproved`, `cashAppTokenGenerated`, `cashAppDeclined`, `cashAppDismissed`, `cashAppError`) are forwarded on the Express Checkout instance; `cashAppReady` fires once the button is visible.
  - On the `redirectURL` page, where Pay Kit reports the approval during setup, no new request is started and no button is drawn; if the approval arrives while the new request is being created, the button stays hidden.
  - `tokenizeCashApp(approved, paymentMethod)` creates the payment method. `restartCashApp()` clears the current request and draws the button again for a new one; it is ignored, with a warning, while the button is still being set up.
  - `close()` clears the Cash App Pay request even when the container is already gone. `updateAuthDetails()` updates the Cash App button together with the card form.
  - `googlePay` and `cashApp` can both be set.

### Sample app

- **Cash App Pay demo** (`/cash-app-pay/index.html`): pick products, approve in Cash App, **Tokenize**, then purchase on the Afterpay gateway. See the [Demo Guide](./docs/cash-app-pay/DEMO_GUIDE.md).

## [1.13.0] - 2026-12-02

### Added

- **Apple Pay**: new standalone `SpreedlyApplePay` class, exposed as `window.SpreedlyApplePay` by both the Hosted Fields and Express Checkout bundles, which also re-export its types. You load Apple's `apple-pay-sdk.js` and run two server endpoints: one that requests Apple's merchant session, and one that signs Spreedly auth details. The SDK then handles the rest:
  - `mount()` checks that Apple's script loaded, the page is HTTPS, `ApplePaySession.canMakePayments()` is true and the browser supports an Apple Pay JS version the config needs, then draws Apple's own `<apple-pay-button>`. Otherwise `applePayUnavailable` fires with the reason.
  - The tap opens Apple's sheet at once. The SDK calls your `onValidateMerchant` for the merchant session, then, after the shopper approves, your `getAuthDetails` for fresh signed auth, and creates the payment method with `POST payment_methods.json`. A failed approval keeps the sheet open so the shopper can try again.
  - `applePayTokenGenerated` carries the Spreedly payment method token, card type, last four digits, Apple's payment summary and, for a recurring request, whether Apple issued a merchant token.
  - Optional `processPayment` lets you charge while the sheet is open, so the sheet shows your real result; a decline keeps the sheet open, and `applePaySheetClosedEarly` reports a charge that outlasts Apple's 30 s.
  - Config covers `supportedNetworks` (twelve Apple networks that are Spreedly card brands by default), `merchantCapabilities`, `supportedCountries`, required and prefilled billing and shipping contacts, `shippingType`, `recurringPaymentRequest`, the button's type, style, locale and size, `testCardNumber`, `metadata`, and an opt-in `checkPaymentCredentialStatus` that asks Apple whether Wallet holds a usable card. Config is validated when the object is constructed.
  - Payment methods are created cached; retain them from your server.
- **Express Checkout**: an `applePay` option for `expressCheckout()` draws Apple's button in the wallet row above the card form, in embedded and dialog mode, with `setApplePayTotal()` to keep the amount current. Apple Pay events arrive on the Express Checkout instance, and `iframe.loaded` telemetry carries `apple_pay_enabled`.
- Telemetry: eight `apple_pay.*` events (see `docs/monitoring/TELEMETRY_EVENTS_REFERENCE.md`).
- Docs: `docs/apple-pay/` (integration guide, API reference, architecture).

### Changed

- **Express Checkout card form accessibility**: each field's label, `aria-invalid` and `aria-required` now sit on the input instead of MUI's wrapper `<div>`. Each error is linked to its input with `aria-describedby`, and after a failed submit a polite live region (`role="status"`) says which fields need fixing. The submit button is at least 44px tall, and the card number, CVV and expiry fields set `inputMode="numeric"`. The form looks the same; update any tests that select these attributes on the wrapper.
- Hosted Fields `index.js` is about 29 KB larger with Apple Pay.

### Fixed

- **SBOM**: `sbom.json` for Hosted Fields and Express Checkout now lists the production dependencies bundled into each package, with the versions in `package-lock.json`. Releases 1.4.1 to 1.11.0 published SBOMs with no components. The build now fails if an SBOM is empty or misses a dependency. `sbom.xml`, which was JSON rather than CycloneDX XML, is no longer published (HC-2109).

### Sample app

- **Backend-mediated Paze checkout** (HC-2101): new `POST /api/v1/paze/sessions`, `/paze/sessions/:sessionId/review` and `/paze/sessions/:sessionId/complete`. The backend calls Paze and creates the Spreedly payment method; the Paze access token and `securedPayload` never reach the app. It keeps one Paze access token per checkout, as the Paze team advised, and mints a new one only near expiry or on a 401. `transactionCurrency` follows [Paze's sessions/create API](https://developer.paze.com/public/reference/post_v1-checkout-sessions-create).
- **Removed** `POST /api/v1/paze/oauth/token` (HC-2101). It handed a Paze access token to the mobile apps, which then called Paze themselves; they now use the session routes above.

### Documentation

- **Mobile WebViews** (HC-2110): new `docs/webview/INTEGRATION_GUIDE.md` on running the checkout inside an iOS `WKWebView`, Android `WebView` or hybrid shell. It states that WebViews are not tested or certified, recommends the native SDKs for apps, and gives short hints for the card form, Google Pay (links to Google's WebView guides) and 3DS2 (third-party cookies, iframe navigation, 3DS1 return URL). The Google Pay, 3DS and tokenization guides link to it.

## [1.11.0] - 2026-11-25

### Added

- **Google Pay**: new standalone `SpreedlyGooglePay` class, exposed as `window.SpreedlyGooglePay` by both the Hosted Fields and Express Checkout bundles, which also re-export its types. You load Google's `pay.js`. The SDK then handles the rest:
  - It checks `isReadyToPay()` and draws Google's own button only when the shopper can pay; otherwise `googlePayUnavailable` fires so you can keep your card form.
  - It builds the `PaymentDataRequest` with Spreedly's `tokenizationSpecification` (`gateway: "spreedly"`, `gatewayMerchantId` derived from your environment key).
  - It tokenizes inside the sheet: POST `payment_methods.json` with certificate auth. The sheet stays open on failure so the shopper can pick another card.
  - It emits `googlePayTokenGenerated` with the Spreedly token and `googlePayType` (`TOKENIZED_CARD` / `NON_TOKENIZED_CARD`) for your server-side 3DS decision.
  - It supports billing and shipping address, shipping options and price updates (`onPaymentDataChange`), email and `metadata`. Payment methods are created cached; retain them from merchant server.
  - `testCardNumber` (`test_card_number`) works in both Google environments, for Spreedly's real-card testing step; the SDK logs a warning while it is set in `PRODUCTION`.
  - Each set of `authDetails` works for one request to Spreedly. New `updateAuthDetails(authDetails)` replaces them for the next tokenization (same `environment_key` and `certificate_token`), so the in-sheet retry after `TOKENIZATION_FAILED` or `TOKENIZATION_TIMEOUT` doesn't fail with `errors.replayed_tokenization_nonce`. Create a new instance for each checkout.
  - It covers Google's full `PaymentDataRequest`:
    - enrollments via `recurringTransactionInfo`, `deferredTransactionInfo` and `automaticReloadTransactionInfo` (exactly one of these or `transactionInfo`; no `onPaymentDataChange` or `offerInfo` with them, as Google doesn't support dynamic pricing there);
    - promo codes via the `OFFER` intent and `offerInfo`;
    - explicit `callbackIntents`;
    - `transactionInfo.transactionId` and `checkoutOption`;
    - the card filters `allowPrepaidCards`, `allowCreditCards` and `allowed`/`blockedIssuerCountryCodes`;
    - `assuranceDetailsRequired`, with `assuranceDetails` and `cardFundingSource` returned on the token;
    - the `FULL-ISO3166` address format;
    - `existingPaymentMethodRequired`;
    - a CSP nonce (`cspNonce`).
  - Config is validated against Google's documented rules when the object is constructed. `apiVersion`, `tokenizationSpecification` and the `PAYMENT_AUTHORIZATION` intent stay SDK-owned.

  New telemetry events `google_pay.*`. See `docs/google-pay/`.
- **Express Checkout: `updateAuthDetails(authDetails)`.** Each set of auth details works for one request to Spreedly. After a failed tokenization (`errors.replayed_tokenization_nonce`, `errors.invalid_tokenization_timestamp` or any other), get new auth details from your backend and call it: the open card form (new `updateAuthDetails` iframe message), the Google Pay button and the next `expressCheckout()` call use them. `environment_key` and `certificate_token` can't change.
- **Hosted Fields: `updateAuthDetails(authDetails)`.** The same for the card form: after a failed tokenization or recache, call it with new auth details and the next `submit()`, `recache()`, `tokenizeClickToPay()` and offsite payment use them. The card number and CVV stay in the iframes. `environment_key` and `certificate_token` can't change, as the number and CVV iframes lock them when they are created.
- **Express Checkout: Google Pay above the card form.** New `googlePay` option on `expressCheckout()` (`ExpressCheckoutGooglePayConfig`: the `SpreedlyGooglePay` config without `authDetails`, which Express Checkout supplies).
  - Google's button is drawn on your page in a wallet row above the form iframe (never inside it), with an "or pay with card" divider (new text element `walletDividerText`). The row appears only once `isReadyToPay()` passes. Without `googlePay`, the form mounts exactly as before.
  - Results arrive on the `googlePay*` events of the Express Checkout instance; card tokens still arrive on `tokenGenerated`. New `setGooglePayTransactionInfo(info)` keeps the price current. The button shares the card form's auth details.
  - An invalid `googlePay` config doesn't block the card form: it mounts without the row, and `googlePayError` / `googlePayUnavailable` fire with `DEVELOPER_ERROR`.
  - `close()` and recache mode remove the row. `iframe.loaded` telemetry carries `google_pay_enabled`.
- **Google Pay demo** (`/google-pay`): sample-app flow for `SpreedlyGooglePay` on both bundles. The page loads Google's `pay.js`. Hosted Fields shows the standalone button; Express Checkout defaults to the `googlePay` option (wallet row above the card form, embedded or in the page's own dialog; `?placement=standalone` uses the standalone button). Purchase follows `googlePayType`: `TOKENIZED_CARD` uses `simple-purchase`; otherwise 3DS Global or gateway 3DS. See `docs/google-pay/DEMO_GUIDE.md`.

### Changed

- **Express Checkout:** calling `expressCheckout()` again on the same instance (after `close()` / `destroy()`) now merges the `uiConfig` you pass over that instance's current form config, so text, added fields and CVV settings are kept unless you pass them again. Before, values left out sometimes reset to the defaults and sometimes didn't, depending on whether that part of `uiConfig` had been passed before. Create a new instance to start from the defaults.

### Fixed

- **Express Checkout:** `updateTextElement`, `addField`, `removeField`, `setFieldConfig`, `setCVVOptional` and `setCVVHidden` no longer change the SDK's default constant form config. Before, a customization made on one instance (for example a title, an added field, or an optional CVV) also appeared on every Express Checkout instance created after it on the page. Text and fields set before `expressCheckout()` still apply when the form renders.

## [1.9.0] - 2026-11-03

### Added

- **ACH secure hosted fields**: new standalone `SpreedlyACHFields` (exposed from the Hosted Fields bundle as `window.SpreedlyACHFields`) for collecting a US/Canadian bank account with Spreedly-hosted secure fields. The routing and account numbers are entered in two Spreedly-hosted iframes (digits only, the account field masked by default) and tokenized from inside them, so they never enter the merchant's application state — the same secure-field model as card number/CVV. API: `inAppElements({ routing, account })`; `submit(formData, submitParams?)` — `formData` takes the non-sensitive fields with Spreedly's names, like the card `submit()` (`full_name` or `first_name` + `last_name`, `bank_name`, `bank_account_type`, `bank_account_holder_type`, and optionally `email`, `phone_number`, `address1`, `address2`, `city`, `state`, `zip`, `country`), `submitParams` takes `metadata` / `mandate`; `validate()`, `resetFields()`, `toggleMask()`, `setPlaceholder`/`setLabel`/`setStyles`/`transferFocus` (per field), `setPlaceholderStyles` (both fields), `reload()`, `isLoaded()`, `removeHandlers()`, `destroy()`. Events: `ready`, `tokenGenerated` (`{ message, tokenResponse }` — the whole Spreedly transaction, same shape as card hosted fields; Spreedly masks the bank numbers), `error`, `validation`, `fieldStateChange`. A submit while one is running is ignored. The typed bank numbers are masked in error payloads. Tokenizes through the origin-restricted endpoint like the card fields. See `docs/ach-payments/ach-hosted-fields/INTEGRATION_GUIDE.md`.
- **Express Checkout ACH form**: new standalone `SpreedlyACHForm` (exposed from the Express Checkout bundle as `window.SpreedlyACHForm`), a prebuilt bank account form in one Spreedly-hosted iframe. The customer types the routing and account numbers into the iframe and the form tokenizes them there; your page receives `tokenGenerated` with `{ message, tokenResponse, shouldRetain }` (Spreedly masks the bank numbers). `mount({ parentContainerId?, uiConfig?, submitParams? })` embeds the form, or opens it as a dialog when `parentContainerId` is omitted (the same option name as `expressCheckout()`). `uiConfig` sets styles, text, per-field settings (`achFormFields`) and an optional "save this account" checkbox (`showSaveAccountCheckbox`, off by default), reported as `shouldRetain`. The form does not retain anything — retain from your backend if `shouldRetain` is `true`. Optional contact and billing address fields (`email`, `phone_number`, `address1`, `address2`, `city`, `state`, `zip`, `country`) are hidden by default; show them with `isHidden: false`. Events: `ready`, `tokenGenerated`, `error`, `close`; `close()` / `destroy()`. The account holder name, routing number and account number fields are always shown and required. The account holder name and bank name take letters, digits, spaces and `& . ' - , ( ) /`; the routing and account numbers take digits only (a pasted formatted number keeps all its digits). The typed bank numbers are masked in error payloads. `SpreedlyExpressCheckout` is unchanged. See `docs/ach-payments/ach-form/INTEGRATION_GUIDE.md`.
- Both ACH classes have `updateAuthDetails(authDetails)`. When Spreedly reports the auth details as already used (`errors.replayed_tokenization_nonce`) or expired (`errors.invalid_tokenization_timestamp`), pass new ones from your backend and submit again.
- **ACH demo** (`/ach-payments`): sample-app flow for both ACH options. Hosted Fields mode uses `SpreedlyACHFields` (two secure fields plus the merchant's own name and account type inputs); Express Checkout mode uses `SpreedlyACHForm` (embedded or as a dialog). Each mode has a config panel for the options and methods.

### Deprecated

- The merchant-collected ACH API — `setupACHPayment`, `submitACHPayment`, `clearACHPayment` on the base SDK — is deprecated in favor of `SpreedlyACHFields` (Hosted Fields) and `SpreedlyACHForm` (Express Checkout). It has the merchant collect the routing and account numbers in its own inputs, so they pass through the merchant's application state. They still work, but a future release will remove them. Older versions keep them.

### Security

- **Enable secure tokenization (required):** the integration guides now explain how to turn on secure tokenization for your environment in the Spreedly app (**Environment settings → Security → Enhanced Security → Enable secure tokenization**). Until it's on, Spreedly doesn't check the `nonce`, `timestamp` and `signature`, so tokenization requests from your payment page aren't authenticated. The setting is per environment. Once it's on, every Create payment method call in that environment needs authentication. We also recommend setting **Payment method submission** to **iFrame or Spreedly Express**. Non-secure tokenization was deprecated on October 31, 2026 (end of life December 31, 2028). See the Hosted Fields and Express Checkout integration guides.
- The links for generating auth credentials now point to [Generating authentication credentials](https://developer.spreedly.com/docs/tokenization#generating-authentication-credentials).

## [1.8.0] - 2026-09-28

### Added

- **Optional CVV** support.
- **Hosted Fields:** `setCVVOptional(boolean)`. When optional, an empty CVV passes client-side validation, and an empty cvv value is sent in tokenization. A typed CVV is still fully validated. Call after `ready`. `reload()` resets it like every other customization. The CVV field remains mounted. You can hide your own CVV container with CSS. Recache and Click to Pay are unaffected and always require a CVV.
- **Express Checkout:** init-time config on `uiConfig.cardPaymentFormFields.verification_value` — `isRequired: false` (cvv field shown but made optional) or `isHidden: true` (cvv field not rendered). Runtime setters `setCVVOptional(boolean)` and `setCVVHidden(boolean)` toggle the same optional / hidden states after `ready`.
- **Paze `mount()` / `isMounted()`**: `mount()` creates the Spreedly-owned `<paze-button>` in `paymentElements.paze`, applies the optional `buttonStyle` (`color`, `shape`, `label`, `disableMaxHeight`), and wires the click to Paze checkout. `displayMode: 'dynamic'` inserts it hidden until an eligible `canCheckout()`. See `docs/paze/INTEGRATION_GUIDE.md`.
- **Paze `environmentKey` config**: optional field so a standalone Paze integration (no other Spreedly SDK on the page) can still be attributed to your environment.
- **Paze `pazeButtonClicked` event**: the SDK-owned `<paze-button>` emits `pazeButtonClicked` when clicked (before `getCheckoutOptions()` runs). Listen with `paze.on('pazeButtonClicked', …)` — don't attach a click handler to the merchant container. `CHANGE_CARD` / `CHANGE_SHIPPING_ADDRESS` do not emit this event.
- **Paze `pazeEligibilityChecked` event**: every `canCheckout()` resolution emits `pazeEligibilityChecked` with `{ eligible: boolean }`, in both display modes, so your page can keep its own button-container visibility in sync. Listen with `paze.on('pazeEligibilityChecked', ({ eligible }) => …)`.

### Changed

- **Card brand logos in the card number field**: Hosted Fields and Express Checkout now show the detected brand's logo where they previously showed a text badge (`VISA`, `MASTER`, `AMEX`). Logos ship for Visa, Mastercard, American Express, Discover, Diners Club, JCB, Maestro, UnionPay and Elo; every other brand shows a generic card icon. No API change — `sdk.setShowCardTypeIcon(false)` and `uiConfig.showCardTypeIcon: false` still hide it, and it is still shown by default.
- Hosted Fields inputs now set their own padding instead of inheriting the browser's, so the text sits in the same place in every browser. Card number `8px 48px 8px 12px` (the 48px on the right keeps the card brand logo clear of the digits), CVV `8px 12px`, catalogue fields `0`. `setStyles(field, { padding: … })` still overrides it — keep the right padding on the card number field.

- **Breaking (Paze): the SDK now owns the `<paze-button>`**. `SpreedlyPaze` gains a `mount()` that creates the branded button. Three API changes follow:
  - `paymentElements: { paze: '<container-element-id>' }` is now **required**.
  - `getCheckoutOptions: () => PazeCheckoutOptions` is now **required**, called on every button click, and must be **synchronous**.
  - `checkout()` no longer starts a flow — `actionCode: 'START_FLOW'` is rejected with `pazeError` / `UNSUPPORTED_ACTION`; only `'CHANGE_CARD'` and `'CHANGE_SHIPPING_ADDRESS'` are supported.

  See `docs/paze/INTEGRATION_GUIDE.md` for migration steps.

### Fixed

- **Hosted Fields: non-digit characters no longer flash in the card number and CVV inputs.** No public API, event, or payload change.

## [1.7.0] - 2026-09-17

### Added

- **Composable Hosted Fields catalogue** (HC-1680): mount optional non-PCI fields as individual Spreedly-hosted iframes via `inAppElements()` — `expiry` (combined `MM/YY`) or separate `month`/`year`, `first_name`, `last_name`, `full_name`, billing address keys (`address1`…`country`, plus `email` / `company` / `phone_number`), canonical address/phone keys (`house_number_or_name`, `street`, `street_line2`, `phone_number_country_code`, `phone_number_area_code`) and their `shipping_*` twins. Values are collected inside the iframes at `submit()`; `fieldStateChange` / `validation.formFields` cover the same surface as number/CVV. Catalogue `fieldStateChange` omits the raw `value` unless the merchant opts in with `setFieldStateReporting({ includeValue: true })`. The per-field required flag is `isRequired` — the same name Express Checkout uses in its field config — and `full_name` is required only when mounted with `isRequired: true` (only `first_name` / `last_name` and the date fields are required by default, relaxed by `allow_blank_name` / `allow_blank_date`). See `docs/tokenization/hosted-fields/INTEGRATION_GUIDE.md`.
- **Optional hosted submit button** (HC-1680): `inAppElements({ submit: { containerId, text? } })` mounts a customizable button iframe. Clicks emit `submitClick` with a read-only snapshot of the mounted catalogue values (never PAN/CVV); merchants must call `submit()` from that handler, passing only the fields they did **not** mount as hosted fields (`{}` when the catalogue covers everything) — mounted values are re-read from their iframes, and hosted-owned keys on `formData` are stripped with a warning. Control appearance with `setStyles('submit', …)`, `setText` / `setLabel`, and `setDisable`.
- **Styling Guide** (HC-1680): standalone `docs/tokenization/STYLING_GUIDE.md` covering Hosted Fields runtime styling APIs and Express Checkout `uiConfig` themes.
- **Custom field validators** (HC-1717): `addValidation(fieldName, validator)` and `removeValidation(fieldName)` on both `SpreedlyHostedFields` and `SpreedlyExpressCheckout`, for attaching merchant-owned rules to non-sensitive fields. Validators are layered on top of the SDK's own validation rather than replacing it — the API-safety floor and the `isRequired` / `allow_blank_name` gates run first. They run on the merchant page (never injected into a payment iframe), receive `(value, fields)` where PAN, CVV, month, year, and expiry are always absent, and return `{ isValid: boolean, errorMessage?: string }`. Date fields and PCI fields are rejected with a warning. A validator that throws or returns something unusable fails open. See the tokenization integration guides for both products.
- **Tokenize-catalogue demo** (`/tokenize-catalogue`): sample-app flow that mounts catalogue iframes, the optional hosted submit button, HC-1688 canonical address/phone fields, and `addValidation` / `removeValidation` on both Hosted Fields and Express Checkout.

### Changed

- **Bundle size**: Hosted Fields production bundles are 23–34% smaller, with no change to features, public API, event names, or payload shapes (axios → fetch client, TypeScript `importHelpers` / `tslib`, extra Terser pass).

## [1.6.2] - 2026-09-10

### Added
- **PayPal Complete Payments (PPCP)**: new standalone `SpreedlyPPCP` entry point (exposed from both the Hosted Fields and Express Checkout bundles as `window.SpreedlyPPCP`) for checkout with PayPal's JS SDK v6. The merchant loads PayPal's `web-sdk/v6/core`; the SDK runs the paypal instance, renders the eligible branded buttons as PayPal's web components (`paypal`, `venmo`, `payLater`, `payPalCredit`) → drives the payment session on click. The merchant's backend creates the order, and captures it after approval. Supports vaulting with and without purchase. See `docs/ppcp/` ( integration guide, API reference). Also supports Pay Later messaging.

### Fixed
- ACH and offsite tokenization now POST to `payment_methods.json` so they work from the merchant page (CORS). Card iframe tokenize is unchanged.

### Security
- **3DS1 redirect/fallback:** gateway-supplied `checkout_form` HTML is now rendered inside an isolated iframe.

## [1.5.1] - 2026-08-13

### Added

- **Paze digital wallet demo** (HC-1633): new `/paze` flow using `SpreedlyPaze` (merchant-loaded Paze sandbox script, eligibility via `canCheckout`, Review & Pay vs Express Pay, change card/shipping, retain + provision network token) and `POST /api/v1/paze-payment-method` to create a Spreedly `third_party_network_token` payment method from `securedPayload`. CSP allows Paze sandbox and production hosts. See `docs/paze/` (integration guide + API reference).

## [1.4.1] - 2026-07-31

### Added

- **Click to Pay (Mastercard SRC)**: new `SpreedlyClickToPay` entry point (exposed from the Hosted Fields bundle) for checkout with Mastercard Click to Pay — identity lookup (recognized device / OTP / new user), Mastercard's `<src-card-list>`/`<src-otp-input>` components driven by the SDK, checkout in a popup or embedded drawer (`checkoutPresentation`), and tokenization into a standard Spreedly payment method. Single-entry integration via `config.fields`: the SDK creates and mounts its own hosted card fields (exposed as `c2p.hostedFields`), encrypts new-card PANs with Mastercard `encryptCard` inside the number iframe, and runs all tokenization in-iframe — the PAN/CVV never touch the merchant page. Legacy kebab-case C2P event names are preserved for migration; `error` events carry a machine-routable stage `code`. See `docs/click-to-pay/` (integration guide + migration guide from legacy `Spreedly.c2pInit`).
- **Test SCA provider 3DS Global support**: transactions created with Spreedly's test SCA provider (`sca_provider_type: "test"`) now run the 3DS Global flow. These transactions carry no `managed_order_token`, so Forter is not involved — the SDK presents the challenge when the transaction supplies one and completes authentication server-side otherwise, emitting the same `onChallenge`/`onSuccess`/`onError` callbacks as the Forter flow.
- **Mandate passthrough** (AC-62): optional `mandate` field on the tokenization APIs — `SubmitParams` (Hosted Fields `submit()` and Express Checkout `submitParams`/`updateSubmitParams`) and the `setupACHPayment` config. Forwarded verbatim to Spreedly Core at `payment_method.mandate` alongside the tokenized payment method, and omitted from the request when empty. Opaque by design via a new exported `Mandate` type (`Record<string, unknown>`) — Spreedly Core owns the mandate schema and validation.

## [1.3.1] - 2026-07-23

### Added

- **ACH payments**: `setupACHPayment(config)`, `submitACHPayment()`, and `clearACHPayment()` methods (available from both Hosted Fields and Express Checkout), plus `achTokenGenerated` and `achPaymentError` events, for tokenizing US and Canadian bank accounts. See `docs/ach-payments/INTEGRATION_GUIDE.md`
- **Stripe Radar**: `stripeRadar(publishableKey, options?)` method (available from both Hosted Fields and Express Checkout) that wraps `Stripe.createRadarSession()` and resolves with the Radar session id (or `null` on failure) to forward with a Stripe Payment Intents charge. Legacy parity for `Spreedly.stripeRadar(...)` (callback → Promise). See `docs/stripe-radar/INTEGRATION_GUIDE.md`.

### Changed

- **Breaking (offsite):** `offsitePaymentError` **payload shape changed**. The payload was `{ message, error }` in 1.2.0 and is now `{ message, status, errors }`. Refer to `docs/offsite-payments/general/INTEGRATION_GUIDE.md` for complete details.

### Fixed

- **Hosted Fields cardholder name typing/docs**: `HostedFieldsFormData.first_name` and `last_name` are now correctly typed as optional. Provide **either** `full_name` **or** both `first_name` + `last_name` — the SDK forwards whatever is supplied and Spreedly Core enforces the requirement. API reference, migration guide, and the Hosted Fields integration guide updated accordingly. (Express Checkout's prebuilt form is unchanged — it still renders `first_name`/`last_name` by default.)
- **Hosted Fields integration guide** now documents `sdk.validate()` and the `validation` event (structured field-level validation), which previously only appeared in the migration guide.

## [1.2.0] - 2026-06-05

### Added

- Remaining hosted-fields parity methods (HC-1450 follow-up): `setInputMode`,
`setRequiredAttribute`, `resetFields`, `isLoaded`, and `reload`.
- New hosted-fields callback event: `consoleError` (uncaught error inside a
hosted iframe) (HC-1450).
- `email` as an optional Express Checkout form field.
- `eligible_for_card_updater` flag accepted in hosted-fields form data.
- Legacy-iframe migration guide (`docs/migration-guide/MIGRATION_GUIDE.md`).
- Option to hide the built-in card-type badge (e.g. `VISA`): `sdk.setShowCardTypeIcon(false)`
on Hosted Fields and `uiConfig.showCardTypeIcon: false` on Express Checkout. Shown by
default. Useful when rendering your own brand icon from the `cardType` field.

### Fixed

- CVV frame tab event not firing (HC-1450).

### Changed

- Tightened the CI bundle-size budget for the CVV iframe bundle (max 140 KB).

## [1.1.0] - 2026-05-26

### Added

- Hosted-fields parity methods to close gaps with the legacy iframe:
`setLabel`, `setTitle`, `setNumberFormat`, `setPlaceholderStyles`,
`toggleMask`, `toggleAutoComplete`, `transferFocus`, `validate`,
`setFieldStateReporting`, `destroy`, and `setStyles` (renamed from
`setStyle`); plus `removeHandlers` on the shared base class (HC-1450).
- New hosted-fields callback events: `fieldStateChange` (live field metadata)
and `validation` (client-side validation snapshot, emitted by `validate()`
and when `submit()` is blocked client-side) (HC-1450).
- **Gateway-specific 3D Secure** flow support, alongside the existing
SCA-provider flow (HC-1073).
- New Recache config options: `allow_blank_name`, `allow_expired_date`,
`allow_blank_date` (HC-1139).

### Fixed

- `maskedFormat` input defect on the card-number field (HC-1450).

## [1.0.1] - 2026-01-12

### Added

- `allow_blank_date` configuration option to the SDK.

### Fixed

- `allow_blank_name` configuration option.
- `allow_expired_date` configuration option.

### Removed

- Incorrect integration comments from the 3DS code.

## [1.0.0] - 2026-01-02

### Added

**Monorepo Architecture**

- Migrated to monorepo structure with npm workspaces and Turborepo
- New package: `@spreedly/core` - Shared utilities, types, logging, and API
- New package: `@spreedly/hosted-fields` - Secure iframe card inputs
- New package: `@spreedly/express-checkout` - Pre-built React payment form
- Shared card-type detection and validation logic in core

**3D Secure (3DS) Support**

- `SpreedlyThreeDSLifecycle` class for managing 3DS authentication flows
- `serializeBrowserInfo()` utility for collecting browser data
- `detectBrowserInfo()` utility for 3DS device fingerprinting
- Challenge iframe management with configurable containers
- Status polling and finalization support

**Security Enhancements**

- Console logs removed in production builds (Terser/esbuild)
- Debugger statements removed in production builds
- Source maps generated but hidden (not referenced in bundles)
- Release manifest generation (SHA-256 checksums)
- SRI (Subresource Integrity) hash generation (SHA-384/SHA-512)
- SBOM (Software Bill of Materials) generation (CycloneDX format)
- Automated dependency vulnerability scanning via `dependency-review.yml`
- CVV TTL (3-minute automatic clearing)
- Iframe `postMessage` origin validation on hosted-fields and express-checkout; express-checkout ignores subsequent init config once auth details are set (HC-1273)
- Express-checkout iframe CSP + `sandbox` parity with hosted-fields; hosted-fields CSP cleanup (HC-1340)

**Offsite payments** 

- (HC-1076): `setupOffsitePayment(config)`, `submitOffsitePayment()`, and `clearOffsitePayment()`  
methods plus `offsiteTokenGenerated` and `offsitePaymentError` events for offsite gateways
(PayPal, PIX, Boleto, OXXO, NuPay, etc.).

**Stripe APM** (`SpreedlyStripeAPM`) and **Braintree APM**

- (`SpreedlyBraintree`) integrations for Alternative Payment Methods and
PayPal/Venmo buttons (HC-1227).

**Usage and performance telemetry** 

- (HC-1077): a core telemetry service tracking events and 
metrics across SDK flows, with an events reference doc.

**CI/CD Improvements**

- Separate deployment workflows per package
- Path-filtered deployments (only changed packages deploy)
- Staging branch support with a staging CDN
- Production deployment on push to main
- Manual stable promotion via tags (`stable-hf`, `stable-ec`)
- Automated GitHub Release creation with security artifacts

### Changed

- **Breaking:** Class names updated:
  - `SpreedlyWebSDK` renamed to `SpreedlyExpressCheckout` (Express Checkout)
  - New `SpreedlyHostedFields` class for Hosted Fields integration
- **Breaking:** CDN paths updated:
  - Hosted Fields: `/checkout/sdk/{version}/index.js`
  - Express Checkout: `/checkout/elements/{version}/express-checkout.js`
- Express Checkout now built with Vite (previously Webpack)
- Hosted Fields continue to use Webpack
- Improved cross-frame message validation with origin checks
- Enhanced logging with Datadog integration

### Documentation

- Updated `API_REFERENCE.md` - Complete API for both SDKs
- Updated `INTEGRATION_GUIDE.md` - Step-by-step integration with 3DS and recache
- Updated `SECURITY.md` - SRI, CSP, and security best practices
- Updated `BUILD_VERIFICATION.md` - Monorepo artifact inspection
- Updated `deploymentGuidelines.md` - Monorepo deployment procedures
- Updated `README.md` - Monorepo overview and quick start

---

## [0.0.5] - 2025-12-03

### Added

**CVV Recache Support**

- `setRecache(token, options)` method for enabling recache mode
- `recache()` method for triggering CVV update (Hosted Fields only)
- `recacheReady` event when SDK is ready for CVV recache
- `recacheSuccess` event on successful CVV update
- Card number field auto-populated and disabled in recache mode
- Support for retained payment method CVV updates

### Changed

- Enhanced form state management for recache mode
- Improved validation for retained payment method tokens

---

## [0.0.1] - 2025-0X-XX

### Added

- Initial release
- Hosted Fields implementation with secure iframes
- Express Checkout SDK with pre-built payment form
- Card tokenization via Spreedly API
- iframe-based secure input fields for card number and CVV
- Cross-frame messaging with origin validation
- Event-driven callback system (`ready`, `tokenGenerated`, `error`, `close`)
- Dynamic field configuration (labels, placeholders, styles)
- Dialog and embedded mode support for Express Checkout
- Real-time card type detection (Visa, Mastercard, Amex, etc.)
- Luhn validation for card numbers
- Datadog logging integration

---

## Versioning Strategy

We follow [Semantic Versioning](https://semver.org/):

- **MAJOR** (X.0.0): Breaking changes (architecture, API changes)
- **MINOR** (0.X.0): New features, backwards-compatible
- **PATCH** (0.0.X): Bug fixes, backwards-compatible

## Release Process

1. Bump the version in all four `package.json` files (root + three packages) in
  lockstep and run `npm i` to sync the lockfile. Versions are never reused.
2. Update `CHANGELOG.md` with the changes
3. Open a PR targeting `main`; merging deploys the changed package(s) to
  staging (versioned + `rc` channels)
4. Verify on staging
5. For production, push a `hosted-fields-vX.Y.Z` and/or `express-checkout-vX.Y.Z`
  tag — the tag version must exactly match `package.json`

## CDN URLs

### Production

- Hosted Fields: `https://core.spreedly.com/checkout/sdk/{version}/index.js`
- Express Checkout: `https://core.spreedly.com/checkout/elements/{version}/express-checkout.js`

## Change Categories

Changes are grouped as follows:

- **Added**: New features
- **Changed**: Changes to existing functionality
- **Deprecated**: Soon-to-be removed features
- **Removed**: Removed features
- **Fixed**: Bug fixes
- **Security**: Security improvements or fixes
