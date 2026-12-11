# Cash App Pay — Demo Guide

The demo runs `SpreedlyCashAppPay` against Block's sandbox Pay Kit, in two pages like the Apple Pay
demo. `/cash-app-pay/index.html` is a product page: pick products (three, up to 5 of each), and
**Proceed** opens `/cash-app-pay/checkout.html?sdk=<SDK>&cart=prod_1:2,...`. The checkout page prices the cart from
`products.js`, never from an amount in the URL. After the shopper approves, **Tokenize** creates a
Spreedly `cash_app_pay` payment method, and **Complete purchase** has this app's server charge it
on its Afterpay gateway.

## What the page does

1. Loads `https://sandbox.kit.cash.app/v1/pay.js`, then the selected SDK bundle.
2. Gets the Pay Kit Client ID and scope (the Cash App merchant ID, `MMI_…`) from
   `GET /api/v1/cash-app-pay/config`, and fresh auth details from `GET /api/v1/auth/params`. The
   scope must contain the merchant that the Afterpay gateway's account maps to, or the purchase
   fails with `PAYMENT_INVALID_SCOPE_MISMATCH`.
3. Gets an instance from `await SpreedlyCashAppPay.load(config)` with `redirectURL` set to this
   page, registers the event handlers, then calls `setup()` and `beginCheckout({ amount })` with
   the cart's total. On a mobile redirect return the approval arrives during `setup()`, so the page
   skips `beginCheckout()` and goes straight to **Tokenize**.
4. On `cashAppApproved` the page keeps the approval, shows the cashtag and grant expiry, and
   enables **Tokenize**. The grant ID stays out of the page; it shows "Generated" instead. No
   payment method exists yet.
5. **Tokenize** calls `tokenize(approval, fields)`, with `fields` built from the shopper, billing,
   shipping and metadata inputs (empty inputs are left out; the preview shows the object).
   `email` is required and `country` must be `US`. On `cashAppTokenGenerated` the page shows the
   token and enables **Complete purchase**. After `TOKENIZATION_FAILED` the page passes new auth
   details to `updateAuthDetails()`, so you can fix a field and retry with the same approval.
6. **Complete purchase** posts `{ payment_method_token, grant_id, amount, currency_code, order_id? }`
   to `POST /api/v1/cash-app-pay-purchase`. The server purchases on its Afterpay gateway with
   `gateway_specific_fields.afterpay.{ grant_id, popup_origin_url }` and returns only the
   transaction's `succeeded`, `token`, `state`, `message` and `amount`. The page sends the amount,
   so the server refuses more than $205.00 (the largest cart). Your server should price the order
   itself.

Controls:

- **Order total**: from the cart. Pay Kit rejects an amount change once the shopper has started, so
  use **Change products** to change the items.
- **Reference ID**: the customer request's `referenceId`, also sent as the purchase's `order_id`.
  Changing it starts a new request.
- **Placement** (Express Checkout bundle only): **Inside the Express Checkout form** (default) draws
  the button in the wallet row above the card form (`expressCheckout({ cashApp })`). **Standalone
  button** uses `SpreedlyCashAppPay.load()`; `?placement=standalone` selects it. **Merchant dialog**
  embeds the form in the page's own dialog.
- **Button options**: rebuild the button.
- **Restart Cash App Pay**: after a decline or a failed request, starts a new request for the same
  cart: `restart()` then `beginCheckout()` standalone, `restartCashApp()` in Express Checkout.
- **New checkout**: reloads the page with the same cart and without Cash App's `cash_request_id`,
  so a fresh checkout starts.

Every SDK event is written to the event log.

## Running the demo locally

1. In `.env`, set `AFTERPAY_GATEWAY_TOKEN_NEW` to an Afterpay gateway in the same Spreedly
   environment as `SPREEDLY_ENVIRONMENT_KEY_NEW`, and set `CASH_APP_CLIENT_ID_NEW` and
   `CASH_APP_MERCHANT_ID_NEW` (the sandbox Client ID and the Cash App merchant the gateway maps
   to).
2. `npm run dev`, open `http://localhost:3000/cash-app-pay/index.html?sdk=hosted-fields` (or
   `?sdk=express-checkout`), add a product and press **Proceed**.
3. Click the button, scan the QR code with a sandbox Cash App account and approve, then press
   **Tokenize** and **Complete purchase**.

To try the mobile redirect, open the page on an https host or through a tunnel (Pay Kit needs an
https `redirectURL`), approve in Cash App, and press **Tokenize** when you return.
