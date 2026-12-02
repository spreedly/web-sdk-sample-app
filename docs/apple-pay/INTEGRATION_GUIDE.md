# Apple Pay — Integration Guide

This guide shows how to add an Apple Pay button to your checkout with Spreedly's checkout SDK. The
SDK checks whether the shopper can pay with Apple Pay, draws Apple's own button, runs Apple's
payment sheet, and sends Apple's encrypted payment data to Spreedly. You get back a **Spreedly
payment method token**, which your server charges like any other Spreedly token.

Your page never sees card details. Apple encrypts the payment data so that only Spreedly can
decrypt it, and the SDK passes it to Spreedly without opening it.

Every method, option, event and error code is listed in the [API reference](./API_REFERENCE.md).

## Contents

- [What you'll need](#what-youll-need)
- [How the pieces fit](#how-the-pieces-fit)
- [Step-by-step integration](#step-by-step-integration)
- [1. Set up Apple Pay with Apple and Spreedly](#1-set-up-apple-pay-with-apple-and-spreedly)
  - [1.1 Create a Merchant ID](#11-create-a-merchant-id)
  - [1.2 Create the Payment Processing Certificate through Spreedly](#12-create-the-payment-processing-certificate-through-spreedly)
  - [1.3 Create the Merchant Identity Certificate](#13-create-the-merchant-identity-certificate)
  - [1.4 Register and verify your domains](#14-register-and-verify-your-domains)
- [2. Add the two server endpoints](#2-add-the-two-server-endpoints)
  - [2.1 Merchant validation](#21-merchant-validation)
  - [2.2 Auth details](#22-auth-details)
- [3. Add Apple Pay to your page](#3-add-apple-pay-to-your-page)
  - [3.1 Load the scripts](#31-load-the-scripts)
  - [3.2 Add a container for the button](#32-add-a-container-for-the-button)
  - [3.3 Create the instance and listen for events](#33-create-the-instance-and-listen-for-events)
  - [3.4 Mount the button](#34-mount-the-button)
  - [3.5 Keep the total current](#35-keep-the-total-current)
  - [3.6 Charge from your server](#36-charge-from-your-server)
- [4. Optional: charge while the sheet is open](#4-optional-charge-while-the-sheet-is-open)
  - [Apple's 30-second limit](#apples-30-second-limit)
- [Apple Pay in Express Checkout](#apple-pay-in-express-checkout)
  - [Apple Pay and Google Pay together in a dialog](#apple-pay-and-google-pay-together-in-a-dialog)
- [Handling errors](#handling-errors)
- [Debugging](#debugging)
- [Showing the button](#showing-the-button)
  - [Checking for a card in Wallet](#checking-for-a-card-in-wallet)
- [Recurring payments](#recurring-payments)
- [Testing](#testing)
  - [Apple's sandbox and production](#apples-sandbox-and-production)
  - [The gateway Spreedly charges](#the-gateway-spreedly-charges)
- [Content Security Policy (CSP)](#content-security-policy-csp)
- [Apple Pay inside an iframe](#apple-pay-inside-an-iframe)
- [Keeping it working](#keeping-it-working)
- [Limitations](#limitations)

## What you'll need

- An **Apple Developer account**, with someone who has the Account Holder or Admin role. Only those
  roles can set up Apple Pay on the web.
- **Signed Spreedly auth**, the same as the Hosted Fields card form uses: a Spreedly signing
  certificate with its token and private key (see Spreedly's
  [guide for secure tokenization](https://developer.spreedly.com/docs/tokenization#secure-tokenization)), and
  **secure tokenization turned on** for your Spreedly environment, in the Spreedly app under
  **Security → Enhanced Security**. See Spreedly's
  [Securing iFrame or Checkout SDK](https://developer.spreedly.com/docs/securing-iframe).
- A **Spreedly gateway** that supports Apple Pay.
- An **HTTPS website** on a domain you control. Apple only allows Apple Pay on pages served over
  HTTPS, and you have to prove to Apple that you control the domain.
- A website that follows Apple's
  [**Acceptable Use Guidelines for Apple Pay on the Web**](https://developer.apple.com/support/terms/apple-pay-acceptable-use-guidelines-for-websites/).
  Apple doesn't allow Apple Pay for some kinds of goods, requires it to be shown at least as
  prominently as any other third-party payment method on the same page, and can disable Apple Pay
  on a site at any time.
- **Two server endpoints** on your side: one that asks Apple for a merchant session, and one that
  signs Spreedly auth details. Both are described in [step 2](#2-add-the-two-server-endpoints).

Apple Pay takes some setup with Apple: you register a Merchant ID and your domains, renew two
certificates every 25 months, and your server calls Apple each time a shopper opens the sheet.

## How the pieces fit

| Piece | What it does |
|---|---|
| Apple's `apple-pay-sdk.js` | Apple's script. You load it on your page. It provides the `<apple-pay-button>` element in every browser. Safari has Apple Pay built in and shows its own sheet, where the shopper approves with Face ID or Touch ID, or on a Mac with a paired iPhone or Apple Watch. In other browsers, the script shows a QR code the shopper scans with an iPhone. |
| `SpreedlyApplePay` | The SDK class you use: `on()`, `mount()`, `setTotal()` and `destroy()`. |
| Your merchant validation endpoint | Asks Apple for a merchant session each time the sheet opens, using your Merchant Identity Certificate. |
| Your auth endpoint | Signs a fresh set of Spreedly auth details each time the shopper approves a payment. |
| Spreedly | Decrypts Apple's payment data with your Payment Processing Certificate's private key and creates the payment method. |
| Your server | Charges the payment method token through your gateway. |

A payment goes like this:

1. The shopper taps the button. The SDK opens Apple's sheet at once, before any of your code can
   run (see the note below).
2. Apple asks for a merchant session. The SDK calls your `onValidateMerchant`, which calls your
   merchant validation endpoint.
3. The shopper approves with Face ID, Touch ID or their iPhone.
4. The SDK calls your `getAuthDetails`, then sends Apple's encrypted payment data to Spreedly, which
   creates the payment method.
5. The SDK tells Apple the payment succeeded and gives you the token in `applePayTokenGenerated`.
   If you use `processPayment`, the SDK first waits for your charge and tells Apple its real result
   ([step 4](#4-optional-charge-while-the-sheet-is-open)).

> **Nothing can run between the tap and the sheet.** Apple only lets a page start a payment while
> the browser is still handling the tap, so the SDK builds the payment request from what it already
> has. Keep the amount current with `setTotal()` whenever the cart changes, before the tap.

---

## Step-by-step integration

1. [Set up Apple Pay with Apple and Spreedly](#1-set-up-apple-pay-with-apple-and-spreedly): a
   Merchant ID, two certificates and your domains.
2. [Add the two server endpoints](#2-add-the-two-server-endpoints): merchant validation and auth
   details.
3. [Add Apple Pay to your page](#3-add-apple-pay-to-your-page): load the scripts, mount the button
   and charge the token from your server.
4. [Optional: charge while the sheet is open](#4-optional-charge-while-the-sheet-is-open).

## 1. Set up Apple Pay with Apple and Spreedly

You do this once per Merchant ID, then again whenever a certificate is due for renewal. Apple's
portal is at [developer.apple.com/account](https://developer.apple.com/account), under
**Certificates, Identifiers & Profiles**.

### 1.1 Create a Merchant ID

Go to **Identifiers**, click **+**, choose **Merchant IDs**, then enter a description and an
identifier such as `merchant.com.example`, and register it. A Merchant ID never expires.

Create a separate Merchant ID for each Spreedly environment you'll use, for example one for testing
and one for production. Each Spreedly environment needs its own certificate (step 1.2), and a
Merchant ID can have only one active certificate at a time.

### 1.2 Create the Payment Processing Certificate through Spreedly

Spreedly creates this certificate's key pair and keeps the private key, which it uses to decrypt
each payment. So get the certificate signing request (CSR) from Spreedly rather than making one
yourself as Apple's instructions describe: Spreedly can't decrypt payments for a key it doesn't
hold. Spreedly's
[Apple Pay guide](https://developer.spreedly.com/docs/apple-pay#generate-certificate) covers the
same steps.

1. Ask Spreedly for a CSR. Use your server-side credentials (environment key and access secret):

   ```bash
   curl https://core.spreedly.com/v1/certificates/generate.xml \
     -u "$SPREEDLY_ENVIRONMENT_KEY:$SPREEDLY_ACCESS_SECRET" \
     -H 'Content-Type: application/xml' \
     -d '<certificate>
           <algorithm>ec-prime256v1</algorithm>
           <cn>Example Shop Apple Pay</cn>
           <email_address>payments@example.com</email_address>
         </certificate>'
   ```

   Save two values from the response: `token`, which is your Spreedly certificate token, and `csr`,
   which is the CSR in PEM form. Copy the `csr` value, including the `BEGIN` and `END` lines, into
   a file such as `csr.pem`.

2. In Apple's portal, open your Merchant ID and, under **Apple Pay Payment Processing
   Certificate**, create a certificate. If the portal asks whether payments are processed
   exclusively in mainland China, answer No. Upload `csr.pem` and download the signed certificate.

3. Apple's download is usually a binary (DER) file, and Spreedly expects PEM text, so convert it:

   ```bash
   openssl x509 -inform der -in apple_pay.cer -out apple_pay.pem
   ```

4. Upload the signed certificate to Spreedly, using the certificate token from step 1. Inside
   `<pem>`, paste the whole contents of `apple_pay.pem`, including the `BEGIN` and `END` lines:

   ```bash
   curl https://core.spreedly.com/v1/certificates/CERTIFICATE_TOKEN.xml \
     -u "$SPREEDLY_ENVIRONMENT_KEY:$SPREEDLY_ACCESS_SECRET" \
     -X PUT \
     -H 'Content-Type: application/xml' \
     -d '<certificate>
           <pem><![CDATA[-----BEGIN CERTIFICATE-----
   MIIE...
   ...
   -----END CERTIFICATE-----]]></pem>
         </certificate>'
   ```

   The response shows the certificate in `pem`, which was empty before.

5. Go back to Apple's portal and **activate** the certificate.

   > **Note:** A Merchant ID can have only one active Payment Processing Certificate, and
   > activating a new one deactivates the old one. If this Merchant ID already takes Apple Pay
   > payments, for example in an iOS app or through another payment provider, those payments will
   > be encrypted for Spreedly's certificate, and the other provider won't be able to decrypt them.
   > Use a separate Merchant ID for Spreedly, or move everything that uses this Merchant ID to
   > Spreedly first.

Apple doesn't start using a newly activated certificate straight away. When Spreedly activated its
own certificate, it took about 1.5 hours. Until then, payments are still encrypted for the previous
certificate, so wait before you test, and if a test payment fails at first, try again later.

### 1.3 Create the Merchant Identity Certificate

This certificate is yours, not Spreedly's. Your server presents it to Apple when it asks for a
merchant session. It's needed only for Apple Pay on the web, and Apple requires a 2048-bit RSA key.

1. Create a key and CSR on a machine you trust, and keep the key secret:

   ```bash
   openssl req -new -newkey rsa:2048 -nodes \
     -keyout merchant_identity.key -out merchant_identity.csr \
     -subj '/CN=merchant.com.example'
   ```

2. In Apple's portal, open your Merchant ID and, under **Apple Pay Merchant Identity Certificate**,
   create a certificate from `merchant_identity.csr`. Download it.

3. If the download is in binary (DER) form, convert it to PEM:

   ```bash
   openssl x509 -inform der -in merchant_id.cer -out merchant_identity.pem
   ```

4. Store `merchant_identity.pem` and `merchant_identity.key` with your other server secrets. Never
   put the key in your web page or your repository.

### 1.4 Register and verify your domains

Apple only shows the sheet on domains registered to your Merchant ID. Register each domain and
subdomain that shows the button, including both `example.com` and `www.example.com` if your site
uses both.

1. In Apple's portal, open your Merchant ID, go to **Merchant Domains**, click **Add Domain** and
   enter the domain without `https://`.
2. Download the verification file and serve it from that domain at the path the portal shows:
   `/.well-known/apple-developer-merchantid-domain-association`, with or without `.txt` at the end.
   Use exactly what the portal shows. If you're not sure, serve the same file at both paths.
3. Click **Verify**.

The file has to come back as `200 OK` over HTTPS, unchanged, with no redirect or
TLS-terminating proxy in front of it. A downloaded file is valid for seven days, and each new file
invalidates the earlier ones.

The verification lasts until your domain's SSL certificate expires. See
[Keeping it working](#keeping-it-working) for how it renews.

---

## 2. Add the two server endpoints

### 2.1 Merchant validation

Each time the shopper opens the sheet, Apple needs a fresh merchant session from your server. The
SDK calls your `onValidateMerchant({ validationURL })`, where `validationURL` is the Apple URL from
Apple's `onvalidatemerchant` event. Your page sends it to your server, and your server:

1. checks that the URL is HTTPS and that its host is one of Apple's validation hosts, and rejects
   anything else;
2. sends a `POST` to that URL over mutual TLS, presenting your Merchant Identity Certificate and
   key;
3. returns Apple's JSON response to the page unchanged.

Apple's pages differ on which URL to call.
[Providing Merchant Validation](https://developer.apple.com/documentation/applepayontheweb/providing-merchant-validation)
says the URL can vary, so always use `validationURL`. The
[onvalidatemerchant](https://developer.apple.com/documentation/applepayontheweb/applepaysession/onvalidatemerchant)
page says to call the static host `apple-pay-gateway.apple.com`. Either way, since October 1, 2026
the session must come from the same Apple environment as the device
([TN3174](https://developer.apple.com/documentation/technotes/tn3174-diagnosing-issues-with-the-apple-pay-payment-sheet-on-your-website)):
the sandbox host for a device signed in to a sandbox tester, and the production host otherwise.

Allow only Apple's validation hosts, listed on
[Setting Up Your Server](https://developer.apple.com/documentation/applepayontheweb/setting-up-your-server):
`apple-pay-gateway.apple.com` and `cn-apple-pay-gateway.apple.com` for production, and
`apple-pay-gateway-cert.apple.com` and `cn-apple-pay-gateway-cert.apple.com` for sandbox testing
only. Check that page for changes.

The request body has four fields:

| Field | Value |
|---|---|
| `merchantIdentifier` | Your Merchant ID, for example `merchant.com.example`. It must be the Merchant ID your Merchant Identity Certificate belongs to. |
| `displayName` | Your store's name, 64 characters or fewer. Keep it the same every time: no order numbers, no translations. |
| `initiative` | `"web"` |
| `initiativeContext` | The exact domain of the page hosting your checkout, without `https://` or a path, for example `shop.example.com`. It must be a domain you registered and verified in step 1.4. |

An example in Node.js:

```js
import https from 'node:https';
import { readFileSync } from 'node:fs';

const APPLE_VALIDATION_HOSTS = new Set([
  'apple-pay-gateway.apple.com',
  'cn-apple-pay-gateway.apple.com',
  // Sandbox testing only. Remove these in production.
  'apple-pay-gateway-cert.apple.com',
  'cn-apple-pay-gateway-cert.apple.com',
]);

const identity = {
  cert: readFileSync(process.env.APPLE_PAY_IDENTITY_CERT_PATH), // merchant_identity.pem
  key: readFileSync(process.env.APPLE_PAY_IDENTITY_KEY_PATH), // merchant_identity.key
};

export function requestMerchantSession(validationURL) {
  const url = new URL(validationURL);
  if (url.protocol !== 'https:' || !APPLE_VALIDATION_HOSTS.has(url.hostname)) {
    return Promise.reject(new Error('Not an Apple Pay validation URL'));
  }

  const body = JSON.stringify({
    merchantIdentifier: 'merchant.com.example',
    displayName: 'Example Shop',
    initiative: 'web',
    initiativeContext: 'shop.example.com',
  });

  return new Promise((resolve, reject) => {
    const request = https.request(
      url,
      {
        method: 'POST',
        cert: identity.cert,
        key: identity.key,
        headers: { 'Content-Type': 'application/json' },
        timeout: 15000, // idle time on the socket, not a limit on the whole request
      },
      response => {
        let data = '';
        response.on('data', chunk => (data += chunk));
        response.on('end', () => {
          if (response.statusCode !== 200) {
            reject(new Error(`Apple returned ${response.statusCode}`));
            return;
          }
          try {
            resolve(JSON.parse(data));
          } catch {
            reject(new Error('Apple returned a response that is not JSON'));
          }
        });
      }
    );
    request.on('timeout', () => request.destroy(new Error('Apple did not answer in time')));
    request.on('error', reject);
    request.end(body);
  });
}
```

Wire it to a route your page can call, for example `POST /api/apple-pay/validate` with
`{ validationURL }` in the body, and return the session object as JSON.

`initiativeContext` must exactly match the domain of the page hosting your checkout. If you show
Apple Pay on more than one domain, choose the value on your server from your list of verified
domains, for example by checking the request's `Host` header against that list.

- A merchant session works once and expires five minutes after Apple creates it. Never cache or
  reuse one.
- Treat the session as opaque: return it unchanged, as an object.
- The SDK gives `onValidateMerchant` 20 seconds. If it hasn't resolved by then, the sheet closes
  and you get `MERCHANT_VALIDATION_TIMEOUT`, so keep your server's timeout below that.
- Apple's error answers include: `400` when the body is empty or misses a
  field, or `merchantIdentifier` doesn't match your certificate; `404` when the request didn't go to
  the exact `validationURL`; `417` when the Merchant ID isn't registered for Apple Pay or
  `initiativeContext` isn't a verified domain; and `500` when the body isn't valid JSON.

### 2.2 Auth details

Apple Pay uses the same signed Spreedly auth details as the Hosted Fields and Express Checkout card
forms. Set up a server endpoint that returns them as described in Spreedly's
[secure tokenization guide](https://developer.spreedly.com/docs/tokenization#secure-tokenization).
The signing certificate it uses is your own, not the Apple Pay Payment Processing Certificate from
step 1.2.

Your page's `getAuthDetails` must resolve with the five fields that endpoint returns:
`environment_key`, `certificate_token`, `nonce`, `timestamp` and `signature`. The `environment_key`
must be the same as the `environmentKey` in your Apple Pay config.

Apple Pay has no `updateAuthDetails()`. Instead, the SDK calls your `getAuthDetails` each time the
shopper approves a payment, including a second approval in the same sheet after a failure. Make
`getAuthDetails` fetch a new set from your server each time, rather than return one it fetched
earlier.

---

## 3. Add Apple Pay to your page

These steps use the Hosted Fields bundle. Express Checkout has the same class and also an
`applePay` option; see [Apple Pay in Express Checkout](#apple-pay-in-express-checkout).

### 3.1 Load the scripts

```html
<script crossorigin="anonymous"
  src="https://applepay.cdn-apple.com/jsapi/1.latest/apple-pay-sdk.js"></script>

<script src="https://core.spreedly.com/checkout/sdk/{version}/index.js"></script>
<!-- or Express Checkout: https://core.spreedly.com/checkout/elements/{version}/express-checkout.js -->
```

Replace `{version}` with your SDK version.

The SDK doesn't load Apple's script for you. Apple
recommends the `1.latest` build, which Apple keeps up to date, and recommends loading it in
`<head>`. Apple also publishes fixed versions with integrity hashes; use the `integrity` attribute
only with a fixed version, never with `1.latest`.

Shoppers in browsers other than Safari pay by scanning a code with an iPhone, which needs Apple's
script version 1.2.0 or later and an iPhone or iPad on iOS 18 or iPadOS 18 or later.

### 3.2 Add a container for the button

```html
<div id="apple-pay-button"></div>
```

The SDK puts Apple's `<apple-pay-button>` element inside this container.

### 3.3 Create the instance and listen for events

```js
const applePay = new window.SpreedlyApplePay({
  environmentKey: 'YOUR_ENVIRONMENT_KEY',
  merchantIdentifier: 'merchant.com.example',
  countryCode: 'US',
  currencyCode: 'USD',
  total: { label: 'Example Shop', amount: '42.00' },
  supportedNetworks: ['visa', 'masterCard', 'amex', 'discover'],
  onValidateMerchant: ({ validationURL }) =>
    fetch('/api/apple-pay/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ validationURL }),
    }).then(response => {
      if (!response.ok) throw new Error('Merchant validation failed');
      return response.json();
    }),
  getAuthDetails: () => fetch('/api/spreedly/auth-params').then(response => response.json()),
  button: { type: 'buy', style: 'black' },
});

applePay.on('applePayTokenGenerated', ({ token }) => {
  // Send the token to your server and charge it (step 3.6).
});
applePay.on('applePayUnavailable', ({ reason }) => {
  // No button was drawn and the container is empty. Hide anything you placed around it,
  // such as a heading. The API reference lists each reason.
});
applePay.on('applePayError', ({ code, message }) => {
  // See "Handling errors" below.
});
```

The constructor checks the whole configuration and throws an `Error` naming the first field that's
wrong, before it touches the page. `environmentKey` is the same key your auth details carry; it's
not a secret.

Register your handlers before you call `mount()`. Events go only to handlers that are registered
when the event fires, and `applePayReady` and `applePayUnavailable` fire during `mount()`.

Set `supportedNetworks` to the card networks your gateway accepts. If you leave it out, the SDK
offers twelve networks, and the shopper can approve a card from one your gateway then declines.

`countryCode` is, in Apple's words, the country of your principal place of business. Ask your
payment processor which code to use. Amounts are strings with no decimals or exactly two, such as
`'42'` or `'42.00'`; `'42.5'` is rejected.

### 3.4 Mount the button

```js
const { error } = await applePay.mount('apple-pay-button');
if (error) {
  // No button was drawn. You can check why the mount failed using error.
}
```

`mount()` never throws. It waits up to 10 seconds for Apple's script, then checks that the page is
served over HTTPS, that the device and browser can make Apple Pay payments
(`ApplePaySession.canMakePayments()`), and that the browser supports an Apple Pay version this
configuration needs. If all of that passes, it draws the button and fires `applePayReady`. If not,
it fires `applePayUnavailable` with the reason and returns `{ error }`. If the checks pass but the
container isn't on the page, it fires `applePayError` with `MOUNT_FAILED` instead.

When your checkout view goes away, for example on a route change in a single-page app, call
`applePay.destroy()`, and create a new instance the next time.

Plain `http://localhost` doesn't work, even though browsers usually treat it as secure, because
Apple's script refuses any page that isn't HTTPS. Test on an HTTPS domain you've verified with
Apple.

### 3.5 Keep the total current

```js
applePay.setTotal({ total: { label: 'Example Shop', amount: '52.00' } });
```

Call `setTotal()` whenever the amount changes. It applies to the next tap. A sheet that's already
open keeps the amount it opened with.

### 3.6 Charge from your server

`applePayTokenGenerated` gives you a Spreedly payment method token. Send it to your server, and
charge it there. In your page:

```js
applePay.on('applePayTokenGenerated', async ({ token }) => {
  const response = await fetch('/api/orders/pay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  if (response.ok) {
    // Show your order confirmation.
  } else {
    // Show that the payment failed, and offer Apple Pay or another payment method again.
  }
});
```

To show the shopper which card they paid with, use `displayName` from the same event (for example
"Amex 1234"). It shows the card's own last four digits. Don't use `last4` for this: it's the last
four digits of the device account number Apple created for the card, so it won't match the card in
Wallet. Spreedly doesn't receive `displayName`, so it isn't in the payment method. Save it with the
order if you'll need it later.

`/api/orders/pay` is a route on your server. It charges the token with your environment key and
access secret, for your own order total rather than an amount sent from the page:

```
POST https://core.spreedly.com/v1/gateways/{gateway_token}/purchase.json
```

```json
{
  "transaction": {
    "payment_method_token": "PAYMENT_METHOD_TOKEN_FROM_SDK",
    "amount": 4200,
    "currency_code": "USD"
  }
}
```

In Node.js:

```js
const SPREEDLY_AUTH = Buffer.from(
  `${process.env.SPREEDLY_ENVIRONMENT_KEY}:${process.env.SPREEDLY_ACCESS_SECRET}`
).toString('base64');

app.post('/api/orders/pay', async (req, res) => {
  const order = await findOrder(req); // your own order lookup
  const response = await fetch(
    `https://core.spreedly.com/v1/gateways/${process.env.SPREEDLY_GATEWAY_TOKEN}/purchase.json`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Basic ${SPREEDLY_AUTH}` },
      body: JSON.stringify({
        transaction: {
          payment_method_token: req.body.token,
          amount: order.amountInCents,
          currency_code: order.currency,
        },
      }),
    }
  );
  const { transaction } = await response.json();
  res.status(transaction?.succeeded ? 200 : 402).json({ succeeded: transaction?.succeeded === true });
});
```

`authorize.json` works the same way. `amount` is in the currency's smallest unit, as for cards
(`4200` for `'42.00'`). Send the same amount and currency the sheet showed. For how Spreedly
processes Apple Pay transactions, see Spreedly's
[Apple Pay guide](https://developer.spreedly.com/docs/apple-pay).

The SDK creates the payment method as cached, and Spreedly removes cached payment methods unless
you retain them. You only need to retain it to charge it again later, which normally means a
recurring payment with a merchant token (see [Recurring payments](#recurring-payments)). Retain it
from your server with `PUT /v1/payment_methods/{payment_method_token}/retain.json`, or pass
`retain_on_success: true` on the transaction.

---

## 4. Optional: charge while the sheet is open

Without `processPayment`, the SDK tells Apple the payment succeeded as soon as Spreedly returns a
token, so the sheet shows a tick before you have charged anything. If your charge then fails, the
shopper has already seen success.

With `processPayment`, the SDK waits for your charge before it tells Apple the result.
`processPayment` gets the same `{ token, … }` as `applePayTokenGenerated`. Charge the token, for
example through the `/api/orders/pay` route from step 3.6, and resolve with one of:

- `{ success: true }` when the charge succeeded;
- `{ success: false, message?, errors? }` when it was declined. `message` is optional text for the
  shopper, and `errors` is optional (see below).

```js
const applePay = new window.SpreedlyApplePay({
  // ...the rest of your configuration
  processPayment: async ({ token }) => {
    const response = await fetch('/api/orders/pay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (response.ok) return { success: true };
    return { success: false, message: 'Your card was declined.' };
  },
});
```

- If you return `{ success: true }`, the SDK tells Apple the payment succeeded and fires `applePayTokenGenerated`.
  You have already charged by then, so don't charge again in your `applePayTokenGenerated` handler;
  use it to show your confirmation.
- If you return `{ success: false }`, the sheet stays open and you get `applePayError` with `PAYMENT_DECLINED`.
  The shopper can pick another card and approve again. Each new approval gets fresh auth details, a
  new payment method and a new `processPayment` call.
- If `processPayment` throws or rejects, the SDK closes the sheet and fires `applePayError` with
  `PAYMENT_PROCESSING_FAILED`. Your charge may or may not have gone through, so check your order
  before you charge again.

You can also return `errors` to point the sheet at a field the shopper should fix, for example
`{ success: false, errors: [{ code: 'billingContactInvalid', contactField: 'postalAddress' }] }`.
The allowed `code` and `contactField` values are listed under
[`processPayment`](./API_REFERENCE.md#processpayment) in the API reference. They're Apple's
[`ApplePayError`](https://developer.apple.com/documentation/applepayontheweb/applepayerror) values.

With `addressUnserviceable` on the shipping `postalAddress`, the sheet points at the address, and
the shopper can change it and approve again.

In our testing, Apple's sheet didn't show your `message`: it showed that the payment failed, or
Apple's own "Try Again" in Mac Safari. `applePayError` carries the message, so show it on your page.

### Apple's 30-second limit

Apple gives the page 30 seconds from the moment the shopper approves. That time covers
`getAuthDetails`, the call to Spreedly and `processPayment`. The SDK allows the first two up to 20
seconds together, so a charge that takes longer than about 10 seconds is at risk. If the total goes
over 30 seconds, Apple's sheet says the payment couldn't be completed. The SDK then fires `applePaySheetClosedEarly`, keeps
waiting for `processPayment` for up to 120 seconds, and reports the real result:
`applePayTokenGenerated` with `sheetClosedEarly: true`, or a final `applePayError`. Tell the shopper
their payment is still being confirmed when you see `applePaySheetClosedEarly`: once the sheet has
closed, your page is all the shopper sees.

---

## Apple Pay in Express Checkout

With Express Checkout you can pass an `applePay` option and let the form put Apple's button on your
page, above the card fields. Steps 1 and 2 apply as written. From step 3 you still need 3.1 (load
Apple's script next to `express-checkout.js`), 3.6 (charge from your server) and, if you want it,
section 4 (`processPayment`, set inside the `applePay` option). The `applePay` option replaces steps
3.2 to 3.5.

```js
const authDetails = await fetch('/api/spreedly/auth-params').then(response => response.json());
const sdk = new window.SpreedlyExpressCheckout(authDetails);

sdk.on('applePayTokenGenerated', ({ token }) => {
  // Charge the token from your server.
});
sdk.on('tokenGenerated', ({ tokenResponse }) => {
  // Card payments still arrive here. The token is tokenResponse.payment_method.token.
});

sdk.expressCheckout({
  parentContainerId: 'payment-container',
  applePay: {
    merchantIdentifier: 'merchant.com.example',
    countryCode: 'US',
    currencyCode: 'USD',
    total: { label: 'Example Shop', amount: '42.00' },
    supportedNetworks: ['visa', 'masterCard', 'amex', 'discover'],
    onValidateMerchant: ({ validationURL }) =>
      fetch('/api/apple-pay/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ validationURL }),
      }).then(response => {
        if (!response.ok) throw new Error('Merchant validation failed');
        return response.json();
      }),
    getAuthDetails: () => fetch('/api/spreedly/auth-params').then(response => response.json()),
  },
});

// When the cart changes:
sdk.setApplePayTotal({ total: { label: 'Example Shop', amount: '52.00' } });
```

- `applePay` takes the same options as `SpreedlyApplePay`, except `environmentKey`, which Express
  Checkout fills in from its own auth details.
- `getAuthDetails` is still required. Express Checkout's card form uses its own auth details, and
  Spreedly accepts each nonce only once, so Apple Pay needs its own.
- The button goes in a row above the card form, on your page rather than inside the form's iframe,
  followed by an "or pay with card" divider. Apple's button stays hidden until Apple Pay is ready,
  and is removed if Apple Pay is unavailable; the row goes too when no wallet in it is available. It works with the form embedded in your page
  (`parentContainerId`) and in Express Checkout's own dialog.
- All the Apple Pay [events](./API_REFERENCE.md#events) reach handlers you register with
  `sdk.on()`. Register them before you call `expressCheckout()`.
- An invalid `applePay` option doesn't stop the card form. Express Checkout leaves Apple Pay out
  and fires `applePayError` with `DEVELOPER_ERROR`, then `applePayUnavailable`.
- In dialog mode, Express Checkout doesn't close its dialog after Apple Pay, whether the payment
  succeeds or the shopper cancels. Call `sdk.close()` once you're done, for example after
  `applePayTokenGenerated`. After `applePayCancelled`, leaving the dialog open lets the shopper pay
  by card.
- `applePay.metadata` is the only metadata on Apple Pay payment methods. `submitParams` applies to
  card payments only.

### Apple Pay and Google Pay together in a dialog

Apple Pay needs no extra setup in Express Checkout's own dialog. If you also want
[Google Pay](../google-pay/INTEGRATION_GUIDE.md) in a dialog, for now open the form in a dialog of
your own and embed it there with `parentContainerId`:

```js
openPaymentDialog(); // your own dialog, which contains <div id="dialog-checkout"></div>

sdk.expressCheckout({
  parentContainerId: 'dialog-checkout',
  applePay: { /* as above */ },
  googlePay: { /* see the Google Pay integration guide */ },
});
```

- Give your dialog a z-index below `2147483647`. In browsers other than Safari, Apple's QR-code
  window uses that value, and a dialog with the same value can cover it.
- Close your dialog yourself, for example after `applePayTokenGenerated` or
  `googlePayTokenGenerated`, and call `sdk.close()` to remove the form and both buttons.
- Give the container a fixed height, with room for the wallet row above the card form.

You can also use `window.SpreedlyApplePay` directly with the Express Checkout bundle, as in
[step 3](#3-add-apple-pay-to-your-page), if you'd rather place the button yourself.

---

## Handling errors

`applePayError` carries `{ code, message, details? }`. `details` never contains Apple's payment data
or the shopper's contact details.

| Code | What to do |
|---|---|
| `API_NOT_LOADED` | Check Apple's script tag and your Content Security Policy. `applePayUnavailable` fires just before it. |
| `MOUNT_FAILED` | Check the container id. |
| `SESSION_FAILED` | Check your configuration and `details`. |
| `MERCHANT_VALIDATION_FAILED` | Check your validation endpoint and its logs. The sheet has closed. |
| `MERCHANT_VALIDATION_TIMEOUT` | Make your validation endpoint answer within 20 seconds. The sheet has closed. |
| `AUTH_DETAILS_FAILED` | Check your auth endpoint. The shopper can approve again. |
| `TOKENIZATION_FAILED` | Read Spreedly's error in `details`. The shopper can approve again. |
| `TOKENIZATION_TIMEOUT` | A payment method may still have been created at Spreedly. The shopper can approve again. |
| `SHEET_CLOSED_BEFORE_CHARGE` | The sheet closed while the payment method was being created. Nothing was charged. The shopper can tap the button again. |
| `PAYMENT_DECLINED` | The shopper can pick another card and approve again. |
| `PAYMENT_PROCESSING_FAILED` | Your charge may have gone through. Check your order before charging again. |
| `PAYMENT_PROCESSING_TIMEOUT` | Your charge may have gone through. Check your order before charging again. |
| `DEVELOPER_ERROR` | Express Checkout only. Fix the `applePay` option; the message names the field. |

When each code fires, and what `details` holds, is in
[Error codes](./API_REFERENCE.md#error-codes).

Each tap ends with exactly one of `applePayTokenGenerated`, `applePayCancelled` or a final
`applePayError`, unless you call `destroy()` first, which ends it with no event. While the sheet is still open, every failed approval fires its own
`applePayError` (`AUTH_DETAILS_FAILED`, `TOKENIZATION_FAILED`, `TOKENIZATION_TIMEOUT` or
`PAYMENT_DECLINED`) and the shopper can try again, so don't treat those as the end of the payment.

If the shopper closes the sheet before approving, or after a failed approval, you get
`applePayCancelled`, and the shopper starts again by tapping the button. If the sheet closes while
the SDK is creating the payment method, you get `applePayError` with `SHEET_CLOSED_BEFORE_CHARGE`.
The SDK discards any token that arrives after that,
so there is nothing to charge, and the shopper starts again by tapping the button. If the sheet closes while `processPayment` is running, you get
`applePaySheetClosedEarly` instead, followed by the result of your charge (see
[Apple's 30-second limit](#apples-30-second-limit)).

The full list of events and payloads is in the [API reference](./API_REFERENCE.md).

---

## Debugging

The production SDK doesn't write to the browser console, so use these to find out what went wrong.

**The constructor's error.** A wrong configuration throws an `Error` that names the field, before
anything is drawn:

```js
let applePay;
try {
  applePay = new window.SpreedlyApplePay(config);
} catch (error) {
  console.error('Apple Pay config:', error.message);
  // For example: "Required field 'getAuthDetails' must be a function."
}
```

**`mount()`'s `error`.** A message saying why no button was drawn. It's the only signal if you call
`mount()` twice, or after `destroy()`:

```js
const { error } = await applePay.mount('apple-pay-button');
if (error) {
  console.warn('Apple Pay not shown:', error);
}
```

**`applePayUnavailable`'s `reason`.** Why Apple Pay can't be offered on this device or page. The
[API reference](./API_REFERENCE.md#unavailable-reasons) explains each reason:

```js
applePay.on('applePayUnavailable', ({ reason }) => {
  console.info('Apple Pay unavailable:', reason); // for example 'CANNOT_MAKE_PAYMENTS'
});
```

**`applePayError`'s `details`.** For `TOKENIZATION_FAILED`, Spreedly's HTTP `status` and its
`errors`, each with a `key` and a `message`. For `MERCHANT_VALIDATION_FAILED`,
`AUTH_DETAILS_FAILED`, `SESSION_FAILED` and `PAYMENT_PROCESSING_FAILED`, the `name` and `message` of
the error your code threw:

```js
applePay.on('applePayError', ({ code, message, details }) => {
  console.error('Apple Pay error:', code, message, details);
  if (code === 'TOKENIZATION_FAILED') {
    const keys = (details?.errors ?? []).map(spreedlyError => spreedlyError.key);
    // For example ['errors.replayed_tokenization_nonce']: getAuthDetails returned a used set.
  }
});
```

**Your server's logs.** A merchant validation failure shows up as Apple's HTTP status on your
server's call to Apple. The end of [step 2.1](#21-merchant-validation) explains each status. With
the example from step 2.1 and Express, with `express.json()` in place:

```js
app.post('/api/apple-pay/validate', async (req, res) => {
  try {
    res.json(await requestMerchantSession(req.body.validationURL));
  } catch (error) {
    console.error('Apple Pay merchant validation:', error.message); // for example "Apple returned 417"
    res.status(502).json({ error: 'merchant_validation_failed' });
  }
});
```

**Apple's troubleshooting notes:**

- [TN3103](https://developer.apple.com/documentation/technotes/tn3103-apple-pay-on-the-web-troubleshooting-guide),
  Apple Pay on the web. It also shows how to see Safari's detailed merchant validation errors on a
  Mac.
- [TN3173](https://developer.apple.com/documentation/technotes/tn3173-troubleshooting-issues-with-your-apple-pay-merchant-id-configuration),
  Merchant ID, certificates and domains.
- [TN3174](https://developer.apple.com/documentation/technotes/tn3174-diagnosing-issues-with-the-apple-pay-payment-sheet-on-your-website),
  the payment sheet.
- [TN3175](https://developer.apple.com/documentation/technotes/tn3175-diagnosing-issues-with-displaying-the-apple-pay-button-on-your-website),
  the button.

---

## Showing the button

Apple's design rules for the button are in its
[Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/apple-pay).
The ones that matter most for checkout:

- Show the Apple Pay button wherever the device supports it, and don't hide it or make it look
  unavailable. The SDK draws it whenever `canMakePayments()` is true, even if the shopper has no
  card in Wallet yet.
- Make it at least as prominent as your other payment buttons.
- Use Apple's button, never your own drawing of it. The SDK always uses Apple's
  `<apple-pay-button>`.
- Pick the style for your background: `black` on white or light backgrounds, `white` on dark
  backgrounds, and `white-outline` on light backgrounds where `black` doesn't stand out enough.
- Write "Apple Pay" as two words, with capital A and P.

The button's `type` (for example `buy`, `check-out` or `plain`), `style`, `locale`, size and corner
radius are set through the `button` option; see the [API reference](./API_REFERENCE.md). Apple's
minimum height is 30 pixels, and its minimum width is 100 pixels for `plain` and 140 pixels for the
other types. If you set `width` or `height` in pixels below these, the SDK raises it to the
minimum.

Shoppers reach Apple's button with the Tab key and open Apple Pay with Enter or Space. In Safari,
Tab skips buttons by default: shoppers use Option+Tab, or turn on "Press Tab to highlight each item
on a webpage" in Safari's settings.

### Checking for a card in Wallet

`checkPaymentCredentialStatus: true` makes the SDK ask Apple whether the shopper has a card in
Wallet that can pay you, and passes the answer as `paymentCredentialStatus` on `applePayReady`.
It's off by default because Apple restricts when a page may ask: "You can only call this method if
you want to default to Apple Pay during your checkout flow, or if you want to add an Apple Pay
button to your product detail page." When the answer is `paymentCredentialsAvailable`, Apple says
Apple Pay should be the primary payment option.

With it on, the SDK waits up to 3 seconds for Apple's answer and leaves `paymentCredentialStatus`
out if Apple takes longer. If Apple answers `applePayUnsupported`, the SDK draws no button and fires
`applePayUnavailable` with `APPLE_PAY_UNSUPPORTED`.

---

## Recurring payments

Set `recurringPaymentRequest` for a subscription or other repeat charges. The sheet then shows the
billing terms, and Apple may issue a **merchant token** instead of a device token. Apple issues a
merchant token only when the card's network supports one.

```js
recurringPaymentRequest: {
  paymentDescription: 'Example Shop monthly plan',
  regularBilling: {
    label: 'Monthly plan',
    amount: '9.99',
    paymentTiming: 'recurring',
    recurringPaymentIntervalUnit: 'month',
  },
  managementURL: 'https://shop.example.com/account/subscription',
},
```

Apple asks for `paymentTiming: 'recurring'` on `regularBilling`. All the fields are in
[Recurring payments](./API_REFERENCE.md#recurring-payments).

- `applePayTokenGenerated` tells you which you got: `isMerchantToken` is `true` for a merchant
  token, with `merchantTokenIdentifier` set.
- Retain the payment method so you can charge it later: pass `retain_on_success: true` on the
  first charge, or call `PUT /v1/payment_methods/{payment_method_token}/retain.json`.
- Charge the first payment with the shopper present, using Spreedly's stored-credential fields
  `stored_credential_initiator: "cardholder"` and `stored_credential_reason_type: "recurring"`. Later
  charges without the shopper use `stored_credential_initiator: "merchant"` with
  `stored_credential_reason_type: "recurring"`.
- Spreedly lists the gateways that support recurring Apple Pay in its
  [Apple Pay guide](https://developer.spreedly.com/docs/apple-pay). On other gateways Spreedly
  ignores the stored-credential fields, and later charges may be declined.

A recurring request needs Apple Pay version 14, so browsers that don't support it get
`applePayUnavailable` with `UNSUPPORTED_VERSION`.

---

## Testing

Apple Pay testing needs a real device. Apple's sandbox page lists iPhone, iPad and Apple Watch. On
a Mac, Safari needs Touch ID or a paired iPhone or Apple Watch to approve a payment, and in other
browsers the shopper scans the code with an iPhone.

You choose two things: Apple's environment, and the gateway Spreedly charges.

### Apple's sandbox and production

| | Apple's sandbox | Apple's production |
|---|---|---|
| Use it for | Building and testing, without real cards | Checking with a real card before you go live |
| Device | Signed in with a sandbox tester, with Apple's test cards in Wallet | Signed in with a normal Apple Account, with a real card in Wallet |
| Merchant validation host | `apple-pay-gateway-cert.apple.com` | `apple-pay-gateway.apple.com` |
| Payment | Apple says a sandbox payment "will decline pre-fulfillment as the test key will not match your production key". Spreedly still decrypts it and creates the payment method. | A real payment from the shopper's card |

Don't mix the two. A merchant session from Apple's sandbox host needs a device signed in to a
sandbox tester, and Apple's production needs real cards: test cards don't work there.

To use the sandbox, create a sandbox tester in App Store Connect (**Users and Access** →
**Sandbox** → **Testers**), sign the test device out of its Apple Account and in with the tester,
and add Apple's [test cards](https://developer.apple.com/apple-pay/sandbox-testing/) to Wallet by
hand.

### The gateway Spreedly charges

- **Spreedly's Test gateway.** It's for testing your integration and doesn't send payments to a real
  processor, unlike a production gateway, so no card is charged. To force an outcome such as a
  decline, set `testCardNumber` to a Spreedly
  [test card](https://developer.spreedly.com/docs/test-data).
- **Your gateway's sandbox.** Set `testCardNumber` to one of that sandbox's test card numbers.
  Spreedly uses it in place of the card number in Apple's payment data, because each gateway's
  sandbox only accepts its own test cards.
- **Your production gateway.** Remove `testCardNumber`. A payment method created with it can't be
  used on a production gateway.

`testCardNumber` doesn't skip decryption, so your Payment Processing Certificate has to be in place
either way. In our testing, until a Spreedly environment was activated for real transactions,
Spreedly rejected Apple Pay payment methods with `errors.account_inactive`. Setting
`testCardNumber` avoided that.

Apple also asks you to test in its production environment, with real cards, before you go live.

---

## Content Security Policy (CSP)

Apple Pay runs on your page, so your page's CSP has to allow Apple's script and the SDK's call to
Spreedly. Add these to the directives you already have:

| Directive | Add | Why |
|---|---|---|
| `script-src` | `https://applepay.cdn-apple.com` | Apple's script (Apple's recommendation) |
| `frame-src` | `https://applepay.cdn-apple.com` | Apple's recommendation |
| `img-src` | `https://applepay.cdn-apple.com` | Apple's recommendation |
| `connect-src` | `https://core.spreedly.com` | The SDK creates the payment method from your page |
| `connect-src` | `https://smp-paymentservices.apple.com` | Only with `checkPaymentCredentialStatus: true`: in browsers other than Safari, Apple's script asks this host whether your Merchant ID is registered for the domain |

The merchant session request goes from your server to Apple, so it needs nothing in your page's
CSP.

If Apple Pay fails with your CSP on, the browser's console names any host it blocked.

---

## Apple Pay inside an iframe

The SDK runs Apple Pay on the page that loads it. If that page is inside an iframe:

- the iframe needs `allow="payment"`, which Safari 17 and later supports for cross-origin iframes;
- the domain you register with Apple and send as `initiativeContext` is the top-level page's
  domain, not the iframe's.

On iOS 16 and earlier, Apple Pay calls had to come from the top-level page, so shoppers on those
versions can't pay from inside an iframe.

---

## Keeping it working

| What | Expires | What to do |
|---|---|---|
| Merchant ID | Never | Nothing. |
| Payment Processing Certificate | 25 months | Repeat step 1.2 at least 30 days before expiry. Activate the new certificate only once it's uploaded to Spreedly, and keep the old one at Spreedly: Apple may use the old key for a while after activation. |
| Merchant Identity Certificate | 25 months | Repeat step 1.3, deploy the new certificate and key, then revoke the old certificate. |
| Domain verification | When the domain's SSL certificate expires | Renew the SSL certificate in time, with the same certificate chain, and keep the verification file in place; Apple then re-checks the domain on its own. Otherwise verify again with a new file. If it fails, see Apple's [TN3173](https://developer.apple.com/documentation/technotes/tn3173-troubleshooting-issues-with-your-apple-pay-merchant-id-configuration). |

Apple emails the Account Holder and Admins 30, 15 and 7 days before a certificate expires, and
recommends renewing at least 30 days ahead.

---

## Limitations

- The SDK always creates the payment method in Spreedly, with Spreedly decrypting the payment data.
  Decrypting Apple Pay yourself isn't supported by this class.
- One `SpreedlyApplePay` runs one payment at a time. A tap while a payment is in progress is
  ignored.
- The button container can't be inside a shadow root.
- The SDK doesn't support line items, shipping methods, coupon codes, automatic reload or deferred
  payments.
