# Spreedly Web SDK — Getting Started

## This sample application demonstrates how to integrate the Spreedly Web SDK into your payment flow. Use it as a reference implementation for collecting card data, recaching CVVs, processing 3D Secure authentication, collecting bank accounts (ACH), PayPal Complete Payments, Click to Pay, Google Pay, handling offsite payments etc.
[Live Sample app](https://checkout.spreedly-demo.app/)

## Table of Contents

1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Loading the SDK](#loading-the-sdk)
4. [Authentication](#authentication)
5. [Choosing an Integration](#choosing-an-integration)
6. [Quick Start: Tokenize a Card](#quick-start-tokenize-a-card)
7. [Available Payment Flows](#available-payment-flows)
8. [Security](#security)
9. [Documentation](#documentation)
10. [Running the Sample App](#running-the-sample-app)

---



## Overview

The Spreedly Web SDK lets you collect payment card data securely without it ever touching your servers. Card numbers and CVVs are captured inside Spreedly-hosted iframes, tokenized through the Spreedly API, and returned to your page as a payment method token that you can use for transactions.

The SDK offers two integration options:


| Integration          | Description                                                                         | Best for                                       |
| -------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------- |
| **Hosted Fields**    | Individual secure input fields (card number, CVV) that you embed into your own form | Full control over form layout, styling, and UX |
| **Express Checkout** | A pre-built, drop-in payment form with built-in validation and styling              | Quick integration with minimal front-end code  |


Both options provide the same security guarantees — card data never touches your DOM.

### Latest version

The latest released version is `1.13.0`, released on 2nd Dec'26, available at:

- Hosted Fields: [`https://core.spreedly.com/checkout/sdk/1.13.0/index.js`](https://core.spreedly.com/checkout/sdk/1.13.0/index.js)
- Express Checkout: [`https://core.spreedly.com/checkout/elements/1.13.0/express-checkout.js`](https://core.spreedly.com/checkout/elements/1.13.0/express-checkout.js)



### Past Releases

Previous production releases of the SDK:


| Version | Packages                                                                                                                                                               | Release Date   | Notes |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----- |
| `1.11.0` | Hosted Fields (`https://core.spreedly.com/checkout/sdk/1.11.0/index.js`) and Express Checkout (`https://core.spreedly.com/checkout/elements/1.11.0/express-checkout.js`) | November 25, 2026 | —     |
| `1.9.0` | Hosted Fields (`https://core.spreedly.com/checkout/sdk/1.9.0/index.js`) and Express Checkout (`https://core.spreedly.com/checkout/elements/1.9.0/express-checkout.js`) | November 3, 2026 | —     |
| `1.8.0` | Hosted Fields (`https://core.spreedly.com/checkout/sdk/1.8.0/index.js`) and Express Checkout (`https://core.spreedly.com/checkout/elements/1.8.0/express-checkout.js`) | September 28, 2026 | —     |
| `1.7.0` | Hosted Fields (`https://core.spreedly.com/checkout/sdk/1.7.0/index.js`) and Express Checkout (`https://core.spreedly.com/checkout/elements/1.7.0/express-checkout.js`) | September 17, 2026 | —     |
| `1.6.2` | Hosted Fields (`https://core.spreedly.com/checkout/sdk/1.6.2/index.js`) and Express Checkout (`https://core.spreedly.com/checkout/elements/1.6.2/express-checkout.js`) | September 10, 2026 | —     |
| `1.5.1` | Hosted Fields (`https://core.spreedly.com/checkout/sdk/1.5.1/index.js`) and Express Checkout (`https://core.spreedly.com/checkout/elements/1.5.1/express-checkout.js`) | August 14, 2026  | —     |
| `1.4.1` | Hosted Fields (`https://core.spreedly.com/checkout/sdk/1.4.1/index.js`) and Express Checkout (`https://core.spreedly.com/checkout/elements/1.4.1/express-checkout.js`) | July 31, 2026  | —     |
| `1.3.1` | Hosted Fields (`https://core.spreedly.com/checkout/sdk/1.3.1/index.js`) and Express Checkout (`https://core.spreedly.com/checkout/elements/1.3.1/express-checkout.js`) | July 23, 2026  | —     |
| `1.2.0` | Hosted Fields (`https://core.spreedly.com/checkout/sdk/1.2.0/index.js`) and Express Checkout (`https://core.spreedly.com/checkout/elements/1.2.0/express-checkout.js`) | July 9, 2026   | —     |
| `1.0.1` | Hosted Fields (`https://core.spreedly.com/checkout/sdk/1.0.1/index.js`) and Express Checkout (`https://core.spreedly.com/checkout/elements/1.0.1/express-checkout.js`) | April 30, 2026 | —     |


## See additional info on CHANGELOG 



## Prerequisites

## Before integrating the SDK, you need a merchant account and then secure credentials
to load the SDKs:
[More details on Merchant Account](https://developer.spreedly.com/docs/merchant-onboarding-guide)
[More details on Securing the SDK](https://developer.spreedly.com/docs/tokenization#secure-tokenization)



## Loading the SDK

Include the SDK via a `<script>` tag from the Spreedly CDN. Choose the script that matches your integration:

### Hosted Fields

```html
<script src="https://core.spreedly.com/checkout/sdk/{version}/index.js"></script>
```



### Express Checkout

```html
<script src="https://core.spreedly.com/checkout/elements/{version}/express-checkout.js"></script>
```

Replace `{version}` with:


| Channel            | Description                                 | Example |
| ------------------ | ------------------------------------------- | ------- |
| A specific version | Pinned release (recommended for production) | `1.13.0` |
| `rc`               | Latest release candidate                    | `rc`    |


---



## Authentication

The SDK uses certificate-based authentication. Each SDK initialization requires five parameters:


| Parameter           | Description                                                                             |
| ------------------- | --------------------------------------------------------------------------------------- |
| `environment_key`   | Your Spreedly environment key                                                           |
| `certificate_token` | Your certificate token                                                                  |
| `nonce`             | A unique value (UUID) generated per session                                             |
| `timestamp`         | Current UTC timestamp (seconds since epoch)                                             |
| `signature`         | SHA-256 digital signature of `nonce + timestamp + certificate_token`, signed with your certificate private key (base64) |

Follow [this guide](https://developer.spreedly.com/docs/tokenization#secure-tokenization) to generate the authentication parameters.

### Enable secure tokenization (required)

Generating auth details is not enough on its own. You must also turn on secure tokenization for your environment in the Spreedly app — until you do, Spreedly does not enforce the `nonce` / `timestamp` / `signature` check, and tokenization requests from your payment page are not authenticated.

1. Sign in to [app.spreedly.com](https://app.spreedly.com) and open the **Environment settings** page for the environment you are integrating.
2. Under **Security → Enhanced Security**, check **Enable secure tokenization**, then click **Save changes**.
3. Under **Payment method submission**, we recommend selecting **iFrame or Spreedly Express** so payment methods cannot be created through the direct API.

> **Important:** This setting is per environment — enable it in every environment you use (for example, staging and production). Once enabled, **every** Create payment method call in that environment requires authentication: SDK requests must carry valid auth details, and any direct API calls must use HTTP basic auth. Confirm your integration sends valid auth details before you save the setting.

Non-secure tokenization was deprecated on October 31, 2026 (end of life December 31, 2028). See [Securing iFrame or Checkout SDK](https://developer.spreedly.com/docs/securing-iframe) for details.

---



## Choosing an Integration


| Consideration    | Hosted Fields                                             | Express Checkout                                                       |
| ---------------- | --------------------------------------------------------- | ---------------------------------------------------------------------- |
| **Form layout**  | You build and control the entire form                     | Pre-built form provided by the SDK                                     |
| **Styling**      | CSS applied to field containers; input styles via SDK API | API-based customization (colors, typography, button, per-field styles) |
| **PCI scope**    | Number and CVV in iframes; name, expiry on your page      | All fields inside the iframe                                           |
| **Submission**   | You call `sdk.submit()` with form data                    | User clicks submit inside the iframe                                   |
| **Render modes** | Inline fields only                                        | Embedded in a container or as a modal dialog                           |


For a detailed comparison, see [Tokenization Overview](./docs/tokenization/OVERVIEW.md).

---



## Quick Start: Tokenize a Card



### Hosted Fields

```html
<!-- 1. Container elements for the secure fields -->
<div id="card-number"></div>
<div id="cvv"></div>
<input type="text" id="first-name" placeholder="First name" />
<input type="text" id="last-name" placeholder="Last name" />
<input type="text" id="month" placeholder="MM" />
<input type="text" id="year" placeholder="YYYY" />
<button id="pay-btn">Pay</button>

<!-- 2. Load the SDK -->
<script src="https://core.spreedly.com/checkout/sdk/{version}/index.js"></script>

<script>
  // 3. Fetch auth details from your backend
  fetch('/api/auth')
    .then(res => res.json())
    .then(authDetails => {
      // 4. Initialize the SDK
      const sdk = new SpreedlyHostedFields(authDetails);

      // 5. Listen for events
      sdk.on('ready', () => {
        console.log('SDK ready — fields are loaded');
      });

      sdk.on('tokenGenerated', (response) => {
        const token = response.tokenResponse.payment_method.token;
        console.log('Payment method token:', token);
        // Send this token to your backend to create a transaction
      });

      sdk.on('error', (error) => {
        console.error('Error:', error);
      });

      // 6. Mount the secure fields
      sdk.inAppElements({
        number: { containerId: 'card-number' },
        cvv: { containerId: 'cvv' },
      });

      // 7. Submit on button click
      document.getElementById('pay-btn').addEventListener('click', () => {
        sdk.submit({
          first_name: document.getElementById('first-name').value,
          last_name: document.getElementById('last-name').value,
          month: document.getElementById('month').value,
          year: document.getElementById('year').value,
        });
      });
    });
</script>
```



### Express Checkout

```html
<!-- 1. Container for the payment form -->
<div id="checkout-container"></div>

<!-- 2. Load the SDK -->
<script src="https://core.spreedly.com/checkout/elements/{version}/express-checkout.js"></script>

<script>
  // 3. Fetch auth details from your backend
  fetch('/api/auth')
    .then(res => res.json())
    .then(authDetails => {
      // 4. Initialize the SDK
      const sdk = new SpreedlyExpressCheckout(authDetails);

      // 5. Listen for events
      sdk.on('ready', () => {
        console.log('SDK ready — form is loaded');
      });

      sdk.on('tokenGenerated', (response) => {
        const token = response.tokenResponse.payment_method.token;
        console.log('Payment method token:', token);
        // Send this token to your backend to create a transaction
      });

      sdk.on('error', (error) => {
        console.error('Error:', error);
      });

      // 6. Mount the payment form
      sdk.expressCheckout({
        parentContainerId: 'checkout-container',
      });
    });
</script>
```

---



## Available Payment Flows

This sample app demonstrates the following payment flows:

| Flow                                     | Description                                                                                                 | Documentation                                                                                                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Tokenize a Card**                      | Merchant-hosted form — collect name/expiry/address on the page; only card number and CVV are Spreedly iframes | [Hosted Fields Guide](./docs/tokenization/hosted-fields/INTEGRATION_GUIDE.md), [Express Checkout Guide](./docs/tokenization/express-checkout/INTEGRATION_GUIDE.md) |
| **Tokenize with SDK Hosted Fields**      | Mount catalogue fields as Spreedly-hosted iframes via `inAppElements()`, plus custom validators               | [Hosted Fields Guide](./docs/tokenization/hosted-fields/INTEGRATION_GUIDE.md), [Express Checkout Guide](./docs/tokenization/express-checkout/INTEGRATION_GUIDE.md) |
| **Recache CVV**                          | Update the CVV for a previously retained payment method                                                         | [Recaching Guide](./docs/recaching/INTEGRATION_GUIDE.md)                                                                                                           |
| **Purchase with 3DS (Global)**           | Purchase with Spreedly-managed 3D Secure authentication                                                     | [3DS Global Guide](./docs/three-ds/global/INTEGRATION_GUIDE.md)                                                                                                    |
| **Purchase with 3DS (Gateway Specific)** | Purchase with gateway-managed 3D Secure                                                                     | [3DS Gateway Specific Guide](./docs/three-ds/gateway-specific/INTEGRATION_GUIDE.md)                                                                                |
| **Offsite Payments**                     | PayPal, PIX, Boleto via transparent redirect or API                                                         | [General Offsite Guide](./docs/offsite-payments/general/INTEGRATION_GUIDE.md)                                                                                      |
| **Braintree APM**                        | PayPal and Venmo via Braintree                                                                              | [Braintree Guide](./docs/offsite-payments/braintree/INTEGRATION_GUIDE.md)                                                                                          |
| **Afterpay** | Buy now, pay later with `SpreedlyAfterpay` (Afterpay button and messaging) | [Afterpay Guide](./docs/offsite-payments/afterpay/INTEGRATION_GUIDE.md) |
| **Stripe APM**                           | iDEAL, Bancontact, SEPA via Stripe                                                                          | [Stripe APM Guide](./docs/offsite-payments/stripe-apm/INTEGRATION_GUIDE.md)                                                                                        |
| **Paze Digital Wallet**                  | Paze popup checkout and `securedPayload` payment method                                                     | [Paze Guide](./docs/paze/INTEGRATION_GUIDE.md), [Paze API Reference](./docs/paze/API_REFERENCE.md)                                                                 |
| **ACH Bank Account**                     | Tokenize a bank account and run a purchase: `SpreedlyACHFields` (Hosted Fields) or the prebuilt `SpreedlyACHForm` (Express Checkout) | [ACH Overview](./docs/ach-payments/OVERVIEW.md), [ACH Hosted Fields Guide](./docs/ach-payments/ach-hosted-fields/INTEGRATION_GUIDE.md), [ACH Form Guide](./docs/ach-payments/ach-form/INTEGRATION_GUIDE.md) |
| **PayPal Complete Payments (PPCP)**      | PayPal, Venmo and Pay Later buttons with `SpreedlyPPCP` and PayPal's JS SDK v6                              | [PPCP Guide](./docs/ppcp/INTEGRATION_GUIDE.md), [PPCP API Reference](./docs/ppcp/API_REFERENCE.md)                                                                 |
| **Click to Pay**                         | Mastercard Click to Pay with Hosted Fields: returning-shopper lookup, new-card enrollment and OTP           | [Click to Pay Guide](./docs/click-to-pay/integration-guide/README.md), [Click to Pay API Reference](./docs/click-to-pay/integration-guide/api-reference.md)         |
| **Google Pay**                           | `SpreedlyGooglePay` (both bundles), or inside the Express Checkout form: Google button, in-sheet tokenization, shipping callbacks, purchase | [Google Pay Guide](./docs/google-pay/INTEGRATION_GUIDE.md), [Google Pay API Reference](./docs/google-pay/API_REFERENCE.md)                                                                                                    |
| **Cash App Pay**                         | Pay Kit QR code / app redirect → payment method token + grant ID → Afterpay purchase                         | [Cash App Pay Guide](./docs/cash-app-pay/INTEGRATION_GUIDE.md)                                                    |

---



## Security

When integrating the SDK into your production application:

- **Use SRI (Subresource Integrity)** — Always include the `integrity` attribute when loading the SDK script to verify the file hasn't been tampered with. SRI hashes are published with each release.
- **Configure CSP (Content Security Policy)** — Allow `frame-src`, `script-src`, and `connect-src` for `https://core.spreedly.com`.
- **Serve over HTTPS** — The SDK requires a secure context.
- **Never expose your private key** — Auth credentials (`nonce`, `timestamp`, `signature`) must be generated on your backend.
- **Enable secure tokenization** — Turn on **Enhanced Security → Enable secure tokenization** in your environment settings so Spreedly enforces those auth credentials. See [Enable secure tokenization](#enable-secure-tokenization-required).

```html
<script
  src="https://core.spreedly.com/checkout/sdk/{version}/index.js"
  integrity="sha384-{HASH_FROM_SRI_MANIFEST}"
  crossorigin="anonymous"
></script>
```

[See Security Guide](./SECURITY.md)

---



## Documentation


| Document                                                         | Description                                                     |
| ---------------------------------------------------------------- | --------------------------------------------------------------- |
| [Tokenization Overview](./docs/tokenization/OVERVIEW.md)         | Compare Hosted Fields vs Express Checkout                       |
| [Styling Guide](./docs/tokenization/STYLING_GUIDE.md)            | Brand Hosted Fields (`setStyles`, placeholders, submit button) and Express Checkout themes |
| [3DS Overview](./docs/three-ds/OVERVIEW.md)                      | Compare Global vs Gateway Specific 3DS                          |
| [Offsite Payments Overview](./docs/offsite-payments/OVERVIEW.md) | Compare General, Braintree APM, and Stripe APM                  |
| [Paze Integration Guide](./docs/paze/INTEGRATION_GUIDE.md)       | Paze digital wallet demo and backend payment method create      |
| [Paze API Reference](./docs/paze/API_REFERENCE.md)               | `SpreedlyPaze` methods/events and `/api/v1/paze-payment-method` |
| [ACH Overview](./docs/ach-payments/OVERVIEW.md)                  | Compare `SpreedlyACHFields` and `SpreedlyACHForm`               |
| [PPCP Integration Guide](./docs/ppcp/INTEGRATION_GUIDE.md)       | PayPal Complete Payments with `SpreedlyPPCP`                    |
| [PPCP API Reference](./docs/ppcp/API_REFERENCE.md)               | `SpreedlyPPCP` options, methods and events                      |
| [Click to Pay Integration Guide](./docs/click-to-pay/integration-guide/README.md) | Mastercard Click to Pay with Hosted Fields   |
| [Google Pay Integration Guide](./docs/google-pay/INTEGRATION_GUIDE.md) | `SpreedlyGooglePay` setup, events, shipping/offers/enrollments, backend purchase and 3DS |
| [Google Pay API Reference](./docs/google-pay/API_REFERENCE.md)   | `SpreedlyGooglePay` config, methods, events and error codes     |
| [Mobile WebViews Guide](./docs/webview/INTEGRATION_GUIDE.md)     | Running the checkout in an app WebView: support position, Google Pay and 3DS2 hints |
| [Cash App Pay Integration Guide](./docs/cash-app-pay/INTEGRATION_GUIDE.md) | `SpreedlyCashAppPay.load()`, setup, `tokenize(approved, paymentMethod)` after `cashAppApproved`, purchase with the grant ID, mobile redirect, CSP, errors |
| [Cash App Pay API Reference](./docs/cash-app-pay/API_REFERENCE.md) | `SpreedlyCashAppPay.load()`, instance methods, events and options |
| [Testing Guide](./docs/testing/TESTING_GUIDE.md)                 | Test card numbers and how to verify each flow                   |
| [Troubleshooting Guide](./docs/testing/TROUBLESHOOTING_GUIDE.md) | SDK loading, auth, CSP, tokenization and 3DS issues             |


---



## Running the Sample App



### Setup

1. Clone the repository:

```bash
git clone <repository-url>
cd web-sdk-sample-app
```

1. Install dependencies:

```bash
npm install
```

1. Start the development server:

```bash
npm run build
npm run start
```

1. Open `http://localhost:3000` in your browser.

To try Afterpay (`afterpay/`), also set these in `.env`:

| Variable | Description |
|----------|-------------|
| `AFTERPAY_GATEWAY_TOKEN_NEW` | Token of your Spreedly Afterpay gateway. Required for purchases. |
| `AFTERPAY_MERCHANT_ID`, `AFTERPAY_SECRET_KEY` | Your Afterpay API credentials, the same ones your Spreedly Afterpay gateway uses. Used only on the server, to read your Afterpay settings. Without them the page shows a standard installment message. |
| `AFTERPAY_ENVIRONMENT` | `sandbox` (default) or `production`, matching those credentials. |
| `AFTERPAY_PLACEMENT_ID_PRODUCT` | Optional. Your Product placement ID from Afterpay's Business Hub (On-Site Messaging). |



### How the Sample App Works

- The landing page lets you choose between **Hosted Fields** and **Express Checkout**.
- Select a payment flow (tokenize, recache, purchase, 3DS, ACH, PPCP, Click to Pay, offsite)
- The app loads the appropriate SDK and renders the chosen flow
- Auth credentials are fetched from the sample app's backend (`/api/v1/auth/params`)
- Results (tokens, errors, transaction details) are displayed in the UI

### E2E Test Setup

Playwright E2E tests (`npm run test:e2e`) use optional sandbox credentials from `.env` locally (and GitHub Actions repository secrets in `.github/workflows/test_e2e.yml`):

| Variable               | Description                                          |
| ---------------------- | ---------------------------------------------------- |
| `AFTERPAY_PASSWORD`    | Afterpay sandbox password                            |
| `PAYPAL_USER_ID`       | PayPal sandbox account email/ID for PayPal E2E tests |
| `PAYPAL_USER_PASSWORD` | PayPal sandbox account password for PayPal E2E tests |
| `VENMO_USER_ID`        | Venmo sandbox account email/ID for Venmo E2E tests   |
| `VENMO_USER_PASSWORD`  | Venmo sandbox account password for Venmo E2E tests   |

### Test Card Numbers


| Card Type        | Number           | CVV  | Expiry          |
| ---------------- | ---------------- | ---- | --------------- |
| Visa             | 4111111111111111 | 123  | Any future date |
| Mastercard       | 5555555555554444 | 123  | Any future date |
| American Express | 378282246310005  | 1234 | Any future date |


For a complete list of test data, see [Spreedly Test Data](https://developer.spreedly.com/docs/test-data).

---



## Support

- **Support Home:** [Troubleshoot](https://support.spreedly.com/hc/en-us)
- **Help Center:** [Submit a request](https://support.spreedly.com/hc/en-us/requests/new)
- **Security Issues:** [See Security Document](./SECURITY.md)



## Legal

- [Terms of Service](https://legal.spreedly.com/#terms)
- [Privacy Policy](https://legal.spreedly.com/#privacy-policy)
- [License](./LICENSE) (Apache 2.0)

