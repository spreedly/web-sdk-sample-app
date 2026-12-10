# Cash App Pay — Demo Guide

The demo runs `SpreedlyCashAppPay` against Block's sandbox Pay Kit, in two pages like the Apple Pay
demo. `/cash-app-pay/index.html` is a product page: pick products (three, up to 5 of each), and
**Proceed** opens `/cash-app-pay/checkout.html?sdk=<SDK>&cart=prod_1:2,...`. The checkout page
prices the cart from `products.js` (it never trusts an amount in the URL) and only handles checkout.
After the shopper approves, **Tokenize** calls `tokenize()` and the SDK creates a Spreedly
`cash_app_pay` payment method, and **Complete purchase** has this app's server charge it on its
Afterpay gateway.

## What the page does

1. Loads `https://sandbox.kit.cash.app/v1/pay.js`, then the selected SDK bundle.
2. Gets the Pay Kit Client ID and the payment scope (the Cash App Merchant ID, `MMI_…`) from
   `GET /api/v1/cash-app-pay/config`, which reads `CASH_APP_CLIENT_ID_NEW` and
   `CASH_APP_MERCHANT_ID_NEW`. The scope must contain the merchant that the Afterpay gateway's
   account maps to, or the purchase fails with `PAYMENT_INVALID_SCOPE_MISMATCH`; for a gateway on
   another Afterpay account, pass its merchant with `?cashAppScope=MMI_…`. If either variable is
   missing the page shows an error and doesn't start Pay Kit. It fetches fresh auth params from
   `GET /api/v1/auth/params`.
3. Gets an instance from `await SpreedlyCashAppPay.load(config)` (on the Hosted Fields bundle this
   downloads the SDK's `cashAppPay.js` chunk) with `redirectURL` set to this page, registers the
   event handlers, then calls `setup()` and `beginCheckout({ amount })` once, with the cart's total.
   On a mobile redirect return Pay Kit reports the approval during `setup()`, so the page skips
   `beginCheckout()` (it would fail with `UPDATE_REJECTED`) and goes straight to **Tokenize**.
   With no valid cart the page shows "Your cart is empty" and never starts Pay Kit.
4. On `cashAppApproved` (Pay Kit's approval, unmodified) the page keeps the approval, shows the
   cashtag, grant expiry and "Generated" in place of the grant ID (the ID itself stays out of the
   DOM), and enables **Tokenize**. No payment method exists yet.
5. **Tokenize** calls `tokenize(approval, fields)`. The page builds `fields` from its inputs, one
   per Spreedly field: each non-empty input under its field name (`email`, `full_name`,
   `first_name`, `last_name`, `company`, `phone_number`, the billing address fields and the
   `shipping_*` fields), and the **metadata** rows that have a key as `metadata`. The preview under
   the inputs shows that object as you type. `email` is required and `country` must be `US`: the SDK
   rejects anything else with `INVALID_PAYMENT_METHOD` before sending a request. Otherwise it posts
   the fields as given, with `payment_method_type: 'cash_app_pay'`, `country: 'US'` and its `from` /
   `v` tags, to Spreedly's `payment_methods.json`. On `cashAppTokenGenerated` the page shows
   the token and enables **Complete purchase**, which posts
   `{ payment_method_token, grant_id, amount, currency_code, order_id? }` to
   `POST /api/v1/cash-app-pay-purchase`. If `tokenize()` fails with `TOKENIZATION_FAILED`, the page
   fetches new auth details, passes them to `updateAuthDetails()` and leaves **Tokenize** enabled,
   so you can fix a field and retry with the same approval. After `INVALID_PAYMENT_METHOD` no
   request was sent, so it keeps the auth details and you just fix the field.
6. The server purchases on `AFTERPAY_GATEWAY_TOKEN_NEW` with
   `gateway_specific_fields.afterpay.{ grant_id, popup_origin_url: PUBLIC_APP_ORIGIN }`. Without
   that variable the route answers `503 {"error":"not_configured"}`.

Controls:

- **Order total**: read-only on the checkout page, from the cart. Pay Kit rejects an amount change
  once the shopper has started (`UPDATE_REJECTED`), so the page never updates a request in place.
  To change the items, use **Change products** or the back link; the page returns to the product
  page. A mobile redirect return keeps `cart` in the URL, so the total survives it.
- **Reference ID**: the customer request's `referenceId`, also sent as the purchase's `order_id`.
  Changing it rebuilds the checkout with a fresh request (it is not updated in place).
- **Placement** (Express Checkout bundle only): **Inside the Express Checkout form** is the default
  and draws the Cash App Pay button in the wallet row above the card form
  (`expressCheckout({ cashApp })`). **Standalone button** is today's `SpreedlyCashAppPay.load()`
  demo; `?placement=standalone` selects it. **Merchant dialog** embeds that same form in the
  page's own dialog. A card token from the form is logged and does not start the Afterpay
  purchase.
- **Shopper, Billing address, Shipping address, metadata**: read when you press **Tokenize**, so
  you can change them after approving. Empty inputs are left out; an empty `country` lets the SDK
  default it to `US`. `email` is required; the SDK checks only that it is non-empty and that
  `country` is `US` (`INVALID_PAYMENT_METHOD` otherwise). Spreedly validates the rest, and a
  rejected field shows as `TOKENIZATION_FAILED` with Spreedly's reason.
- **Button options**: rebuild the instance.
- **Restart Cash App Pay**: after a decline or a failed request, starts a new request for the same
  cart so the shopper can try again: `restart()` then `beginCheckout()` standalone,
  `restartCashApp()` in Express Checkout (the button hides until the new request is ready).
- **New checkout**: reloads the page as `/cash-app-pay/checkout.html?sdk=<current SDK>&cart=<same cart>`, without Cash App's `cash_request_id`, so a fresh checkout starts with the same items.

Every SDK event is written to the event log.

## Running it locally

1. Until an SDK release includes `tokenize()`, run
   the SDK locally (`npm run dev` in `checkout-web-sdk`) and enable the local-SDK block in
   `src/static/shared/utils.js`. Don't commit that change.
2. `API_BASE_URL` in `shared/utils.js` points at Heroku. To use your local server's routes,
   point it at `http://localhost:3000/api/v1` temporarily. Don't commit that either.
3. Set `AFTERPAY_GATEWAY_TOKEN_NEW` in `.env` to an Afterpay gateway in the same Spreedly
   environment as `SPREEDLY_ENVIRONMENT_KEY_NEW`. Also set `CASH_APP_CLIENT_ID_NEW` and
   `CASH_APP_MERCHANT_ID_NEW` (the sandbox Client ID and the Cash App merchant the gateway maps to).
4. `npm run dev`, open `http://localhost:3000/cash-app-pay/index.html?sdk=hosted-fields` (or
   `?sdk=express-checkout`), add a product and press **Proceed**.

## Testing

- **Automated:** `test/ui/testCases/cash-app-pay.spec.ts` replaces Pay Kit with a stub
  (`installCashAppStub` in `test/ui/pages/cashAppPayPage.ts`) and stubs Spreedly's
  `payment_methods.json` and the purchase route, so nothing is charged. It checks the customer
  request (amount in cents, `scopeId` from the sandbox merchant ID, `redirectURL`), that approval
  alone sends nothing, the `payment_methods.json` body after **Tokenize** (the page's fields,
  `country: US`, no grant), address and metadata inputs built into the preview and sent as given, an email the SDK sends without
  checking its format, a missing email and a non-US country rejected with `INVALID_PAYMENT_METHOD`
  and no request, the redirect return page (approval on init, no new request, one
  `cashAppApproved`), a repeated approval, a second Tokenize after success (no second request),
  restarting after a decline, the
  purchase body (token and `grant_id`), a Core rejection (`TOKENIZATION_FAILED`) and its retry with
  a new nonce on the same approval, decline, dismiss, failure, a read-only total with exactly one
  customer request, a reference ID change that rebuilds the request (no update call), the
  product page's Proceed and cart URL, and the empty-cart state. It skips
  itself if the loaded SDK build has no `SpreedlyCashAppPay`. Run it locally with
  `npm run test:e2e:local -- cash-app-pay`.
- **Manual (sandbox):**
  - Desktop: click the button, scan the QR code with a sandbox Cash App account, and check
    approve (the grant appears; **Tokenize** shows the token; then **Complete purchase**
    succeeds), decline and dismiss.
  - Mobile: open the page over https (Heroku or a tunnel, because Pay Kit needs a secure
    `redirectURL`), approve in Cash App, and confirm the grant appears on return without clicking
    anything; then press **Tokenize**.
  - Check the network panel for Cash App hosts beyond `sandbox.kit.cash.app` and add them to the
    CSP docs.
