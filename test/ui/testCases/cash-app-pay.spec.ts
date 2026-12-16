import { test, expect } from '../util/fixtures';
import { landingPage } from '../pages/landingPage';
import {
  CASH_APP_FIRST_PRODUCT_CENTS,
  CASH_APP_SANDBOX,
  CASH_APP_SYNTHETIC_APPROVAL,
  CASH_APP_SYNTHETIC_TOKEN,
  cashAppPayPage,
} from '../pages/cashAppPayPage';
import { MONOREPO_URLS } from '../util/urls';
import { SELECTORS } from '../util/test-constants';

// The SDK's integration and version tags.
const SDK_TAGS = { from: expect.stringMatching(/^web\/(fields|form)$/), v: expect.any(String) };

// Pay Kit, Spreedly's payment_methods.json and the purchase route are stubbed: scanning a real QR
// code or the mobile redirect can't run here, and nothing is charged. Those are covered by manual
// sandbox QA (docs/cash-app-pay/DEMO_GUIDE.md).
test.describe.skip('Cash App Pay', () => {
  let paymentMethodRequests: Record<string, any>[];

  test.beforeEach(async ({ page }) => {
    await cashAppPayPage.installCashAppStub(page);
    await cashAppPayPage.mockServerRoutes(page);
    paymentMethodRequests = cashAppPayPage.capturePaymentMethodRequests(page);
    await page.goto(MONOREPO_URLS.BASE);
    await landingPage.clickOnCashAppPayButton(page);
    await cashAppPayPage.addProductAndProceed(page);
    await cashAppPayPage.forceStandalone(page);
    cashAppPayPage.requireSdk(await cashAppPayPage.waitForDemo(page));
  });

  test('initializes Pay Kit and sends the customer request in cents', async ({ page }) => {
    const calls = await cashAppPayPage.getStubCalls(page);

    expect(calls.pay).toEqual([{ clientId: CASH_APP_SANDBOX.clientId }]);
    expect(calls.customerRequest).toHaveLength(1);
    expect(calls.customerRequest[0]).toEqual({
      actions: {
        payment: {
          amount: { currency: 'USD', value: CASH_APP_FIRST_PRODUCT_CENTS },
          scopeId: CASH_APP_SANDBOX.merchantId,
        },
      },
      redirectURL: expect.stringContaining(MONOREPO_URLS.CASH_APP_PAY_CHECKOUT),
    });
    expect(calls.render[0]).toEqual({
      options: {
        button: { label: 'cashAppPay', shape: 'round', size: 'medium', theme: 'dark', width: 'full' },
        manage: true,
      },
      target: '#cash-app-pay-container',
    });
  });

  test('waits for Tokenize after approval, then purchases with the grant', async ({ page }) => {
    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_APPROVED', CASH_APP_SYNTHETIC_APPROVAL);

    await expect(page.locator(SELECTORS.CASH_APP_PAY_RESULT_CASHTAG)).toHaveText('$synthetic');
    await expect(page.locator(SELECTORS.CASH_APP_PAY_RESULT_GRANT)).toHaveText('Generated');
    await expect(page.locator('body')).not.toContainText('GRG_SYNTHETIC');
    await expect(page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON)).toBeEnabled();
    await expect(page.locator(SELECTORS.CASH_APP_PAY_PURCHASE_BUTTON)).toBeDisabled();
    // Approval alone doesn't create a payment method.
    expect(paymentMethodRequests).toHaveLength(0);

    // Fields entered after the approval are the ones sent.
    await page.locator(SELECTORS.CASH_APP_PAY_FIRST_NAME).fill('Synthetic');
    await page.locator(SELECTORS.CASH_APP_PAY_LAST_NAME).fill('Shopper');
    await page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON).click();

    await expect(page.locator(SELECTORS.CASH_APP_PAY_RESULT_TOKEN)).toHaveText(
      CASH_APP_SYNTHETIC_TOKEN
    );
    await expect(page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON)).toBeDisabled();
    expect(paymentMethodRequests).toHaveLength(1);
    expect(paymentMethodRequests[0]).toEqual(
      expect.objectContaining({
        environment_key: expect.any(String),
        payment_method: {
          country: 'US',
          email: 'shopper@example.com',
          first_name: 'Synthetic',
          last_name: 'Shopper',
          payment_method_type: 'cash_app_pay',
          ...SDK_TAGS,
        },
      })
    );
    // The grant goes to this app's server with the purchase, never to payment_methods.json.
    expect(JSON.stringify(paymentMethodRequests)).not.toContain('GRG_SYNTHETIC');

    const purchaseRequest = page.waitForRequest(
      request =>
        request.url().includes('/api/v1/cash-app-pay-purchase') && request.method() === 'POST'
    );
    await page.locator(SELECTORS.CASH_APP_PAY_PURCHASE_BUTTON).click();

    expect((await purchaseRequest).postDataJSON()).toEqual({
      amount: CASH_APP_FIRST_PRODUCT_CENTS,
      currency_code: 'USD',
      grant_id: 'GRG_SYNTHETIC',
      payment_method_token: CASH_APP_SYNTHETIC_TOKEN,
    });
    await expect(page.locator(SELECTORS.CASH_APP_PAY_RESULT_TRANSACTION)).toContainText(
      'SyntheticPurchase'
    );
    await expect(page.locator(SELECTORS.CASH_APP_PAY_STATUS)).toContainText('Purchase succeeded.');
  });

  test('builds payment_method from the field inputs and passes it to Spreedly as given', async ({
    page,
  }) => {
    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_APPROVED', CASH_APP_SYNTHETIC_APPROVAL);
    await page.locator(SELECTORS.CASH_APP_PAY_FULL_NAME).fill('Synthetic Shopper');
    await page.locator(SELECTORS.CASH_APP_PAY_PHONE_NUMBER).fill('5555550100');
    await page.locator(SELECTORS.CASH_APP_PAY_SHIPPING_GROUP).click();
    await page.locator(SELECTORS.CASH_APP_PAY_SHIPPING_ZIP).fill('94107');
    await page.locator(SELECTORS.CASH_APP_PAY_METADATA_GROUP).click();
    await page.locator(SELECTORS.CASH_APP_PAY_METADATA_KEY).first().fill('cart');
    await page.locator(SELECTORS.CASH_APP_PAY_METADATA_VALUE).first().fill('synthetic');

    const expectedFields = {
      email: 'shopper@example.com',
      full_name: 'Synthetic Shopper',
      metadata: { cart: 'synthetic' },
      phone_number: '5555550100',
      shipping_zip: '94107',
    };
    const preview = await page.locator(SELECTORS.CASH_APP_PAY_PAYMENT_METHOD_PREVIEW).textContent();
    expect(JSON.parse(preview ?? '')).toEqual(expectedFields);

    await page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON).click();
    await expect(page.locator(SELECTORS.CASH_APP_PAY_RESULT_TOKEN)).toHaveText(
      CASH_APP_SYNTHETIC_TOKEN
    );

    expect(paymentMethodRequests[0]?.payment_method).toEqual({
      ...expectedFields,
      country: 'US',
      payment_method_type: 'cash_app_pay',
      ...SDK_TAGS,
    });
  });

  test('sends a non-empty email as given, without checking its format', async ({ page }) => {
    await page.locator(SELECTORS.CASH_APP_PAY_EMAIL).fill('not-an-email');
    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_APPROVED', CASH_APP_SYNTHETIC_APPROVAL);
    await page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON).click();
    await expect(page.locator(SELECTORS.CASH_APP_PAY_RESULT_TOKEN)).toHaveText(
      CASH_APP_SYNTHETIC_TOKEN
    );
    expect(paymentMethodRequests[0]?.payment_method.email).toBe('not-an-email');
  });

  test('rejects a missing email before any request, and tokenizes once it is filled', async ({
    page,
  }) => {
    await page.locator(SELECTORS.CASH_APP_PAY_EMAIL).fill('');
    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_APPROVED', CASH_APP_SYNTHETIC_APPROVAL);
    await page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON).click();

    await expect(page.locator(SELECTORS.CASH_APP_PAY_STATUS)).toContainText(
      'INVALID_PAYMENT_METHOD'
    );
    expect(paymentMethodRequests).toHaveLength(0);
    await expect(page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON)).toBeEnabled();

    await page.locator(SELECTORS.CASH_APP_PAY_EMAIL).fill('shopper@example.com');
    await page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON).click();
    await expect(page.locator(SELECTORS.CASH_APP_PAY_RESULT_TOKEN)).toHaveText(
      CASH_APP_SYNTHETIC_TOKEN
    );
    expect(paymentMethodRequests).toHaveLength(1);
  });

  test('rejects a country other than US before any request', async ({ page }) => {
    await page.locator(SELECTORS.CASH_APP_PAY_BILLING_GROUP).click();
    await page.locator(SELECTORS.CASH_APP_PAY_COUNTRY).fill('CA');
    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_APPROVED', CASH_APP_SYNTHETIC_APPROVAL);
    await page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON).click();

    await expect(page.locator(SELECTORS.CASH_APP_PAY_STATUS)).toContainText(
      'INVALID_PAYMENT_METHOD'
    );
    expect(paymentMethodRequests).toHaveLength(0);
  });

  test('emits one cashAppApproved when Pay Kit repeats the approval', async ({ page }) => {
    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_APPROVED', CASH_APP_SYNTHETIC_APPROVAL);
    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_APPROVED', CASH_APP_SYNTHETIC_APPROVAL);

    await expect(page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON)).toBeEnabled();
    expect(await cashAppPayPage.countLogEntries(page, 'cashAppApproved:')).toBe(1);
  });

  test('resolves a second tokenize() after success without a second payment method', async ({
    page,
  }) => {
    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_APPROVED', CASH_APP_SYNTHETIC_APPROVAL);
    await page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON).click();
    await expect(page.locator(SELECTORS.CASH_APP_PAY_RESULT_TOKEN)).toHaveText(
      CASH_APP_SYNTHETIC_TOKEN
    );

    // cashAppInstance is a top-level `let`, so it's reachable only from a string expression.
    const second = await page.evaluate(
      `cashAppInstance.tokenize(${JSON.stringify(CASH_APP_SYNTHETIC_APPROVAL)}, { email: 'a@synthetic.test' })`
    );

    expect(second).toEqual(expect.objectContaining({ token: CASH_APP_SYNTHETIC_TOKEN }));
    expect(paymentMethodRequests).toHaveLength(1);
    expect(await cashAppPayPage.countLogEntries(page, 'cashAppTokenGenerated')).toBe(1);
    expect(await cashAppPayPage.countLogEntries(page, 'cashAppError')).toBe(0);
  });

  test('shows a decline, and Restart Cash App Pay starts a new request', async ({ page }) => {
    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_DECLINED');
    await expect(page.locator(SELECTORS.CASH_APP_PAY_STATUS)).toContainText('Declined in Cash App');

    await page.locator(SELECTORS.CASH_APP_PAY_RESTART_BUTTON).click();

    await expect
      .poll(async () => (await cashAppPayPage.getStubCalls(page)).customerRequest.length)
      .toBe(2);
    const calls = await cashAppPayPage.getStubCalls(page);
    expect(calls.restart).toBeGreaterThanOrEqual(1);
    expect(calls.update).toEqual([]);
    await expect(page.locator(SELECTORS.CASH_APP_PAY_STUB_BUTTON)).toBeVisible();
    expect(await cashAppPayPage.countLogEntries(page, 'cashAppError')).toBe(0);
  });

  test('shows a dismissal', async ({ page }) => {
    await cashAppPayPage.emit(page, 'CUSTOMER_DISMISSED', {});
    await expect(page.locator(SELECTORS.CASH_APP_PAY_STATUS)).toContainText('Cash App Pay was closed');
  });

  test('shows a failed customer request', async ({ page }) => {
    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_FAILED', {});
    await expect(page.locator(SELECTORS.CASH_APP_PAY_STATUS)).toContainText('CUSTOMER_REQUEST_FAILED');
  });

  test('shows the cart total read-only and starts the request exactly once', async ({ page }) => {
    // The total is text from the cart, not an input the shopper can change.
    await expect(page.locator(SELECTORS.CASH_APP_PAY_AMOUNT)).toHaveText('$24.00');
    await expect(page.locator(`input${SELECTORS.CASH_APP_PAY_AMOUNT}`)).toHaveCount(0);

    const calls = await cashAppPayPage.getStubCalls(page);
    expect(calls.customerRequest).toHaveLength(1);
    expect(calls.update).toEqual([]);
  });

  test('rebuilds the request, not updates it, when the reference ID changes', async ({ page }) => {
    await page.locator(SELECTORS.CASH_APP_PAY_REFERENCE).fill('order-1001');
    await page.locator(SELECTORS.CASH_APP_PAY_REFERENCE).press('Tab');

    await expect
      .poll(async () => (await cashAppPayPage.getStubCalls(page)).customerRequest.length)
      .toBe(2);
    const calls = await cashAppPayPage.getStubCalls(page);
    expect(calls.update).toEqual([]);
    expect(calls.customerRequest[1]).toEqual(
      expect.objectContaining({
        actions: {
          payment: {
            amount: { currency: 'USD', value: CASH_APP_FIRST_PRODUCT_CENTS },
            scopeId: CASH_APP_SANDBOX.merchantId,
          },
        },
        referenceId: 'order-1001',
      })
    );
  });
});

test.describe.skip('Cash App Pay — redirectURL return page', () => {
  test('tokenizes the approval Pay Kit reports on init, without a new request', async ({ page }) => {
    await cashAppPayPage.installCashAppStub(page, { approveOnInit: CASH_APP_SYNTHETIC_APPROVAL });
    await cashAppPayPage.mockServerRoutes(page);
    const paymentMethodRequests = cashAppPayPage.capturePaymentMethodRequests(page);
    await page.goto(
      `${MONOREPO_URLS.CASH_APP_PAY_CHECKOUT}?sdk=hosted-fields&cart=prod_1:1&placement=standalone&cash_request_id=GRR_SYNTHETIC`
    );
    cashAppPayPage.requireSdk(await cashAppPayPage.waitForPage(page));

    await expect(page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON)).toBeEnabled();
    const calls = await cashAppPayPage.getStubCalls(page);
    expect(calls.customerRequest).toEqual([]);
    expect(calls.render).toEqual([]);
    expect(await cashAppPayPage.countLogEntries(page, 'cashAppApproved:')).toBe(1);
    expect(await cashAppPayPage.countLogEntries(page, 'cashAppError')).toBe(0);

    await page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON).click();
    await expect(page.locator(SELECTORS.CASH_APP_PAY_RESULT_TOKEN)).toHaveText(
      CASH_APP_SYNTHETIC_TOKEN
    );
    expect(paymentMethodRequests).toHaveLength(1);

    // A request started from the return page must not carry the old cash_request_id.
    await page.locator(SELECTORS.CASH_APP_PAY_RESTART_BUTTON).click();
    await expect
      .poll(async () => (await cashAppPayPage.getStubCalls(page)).customerRequest.length)
      .toBe(1);
    const [request] = (await cashAppPayPage.getStubCalls(page)).customerRequest;
    expect(String(request?.redirectURL)).toContain('cart=prod_1%3A1');
    expect(String(request?.redirectURL)).not.toContain('cash_request_id');
  });

  test('tokenizes the approval in Express Checkout placement, without a new request', async ({
    page,
  }) => {
    await cashAppPayPage.installCashAppStub(page, { approveOnInit: CASH_APP_SYNTHETIC_APPROVAL });
    await cashAppPayPage.mockServerRoutes(page);
    const paymentMethodRequests = cashAppPayPage.capturePaymentMethodRequests(page);
    await page.goto(
      `${MONOREPO_URLS.CASH_APP_PAY_CHECKOUT}?sdk=express-checkout&cart=prod_1:1&cash_request_id=GRR_SYNTHETIC`
    );
    cashAppPayPage.requireSdk(await cashAppPayPage.waitForPage(page));

    await expect(page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON)).toBeEnabled();
    const calls = await cashAppPayPage.getStubCalls(page);
    expect(calls.customerRequest).toEqual([]);
    expect(calls.render).toEqual([]);

    await page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON).click();
    await expect(page.locator(SELECTORS.CASH_APP_PAY_RESULT_TOKEN)).toHaveText(
      CASH_APP_SYNTHETIC_TOKEN
    );
    expect(paymentMethodRequests).toHaveLength(1);
  });

  test('New checkout reloads the same cart without cash_request_id', async ({ page }) => {
    await cashAppPayPage.installCashAppStub(page, { approveOnInit: CASH_APP_SYNTHETIC_APPROVAL });
    await cashAppPayPage.mockServerRoutes(page);
    await page.goto(
      `${MONOREPO_URLS.CASH_APP_PAY_CHECKOUT}?sdk=hosted-fields&cart=prod_1:2&placement=standalone&cash_request_id=GRR_SYNTHETIC`
    );
    cashAppPayPage.requireSdk(await cashAppPayPage.waitForPage(page));

    await page.locator(SELECTORS.CASH_APP_PAY_NEW_CHECKOUT_BUTTON).click();
    await page.waitForURL(url => !url.searchParams.has('cash_request_id'));
    const url = new URL(page.url());
    expect(url.pathname).toBe(MONOREPO_URLS.CASH_APP_PAY_CHECKOUT);
    expect(url.searchParams.get('cart')).toBe('prod_1:2');
    expect(url.searchParams.get('sdk')).toBe('hosted-fields');
  });
});

test.describe.skip('Cash App Pay — Express Checkout wallet row', () => {
  test('restartCashApp() draws the button again for a new request', async ({ page }) => {
    await cashAppPayPage.installCashAppStub(page);
    await cashAppPayPage.mockServerRoutes(page);
    await page.goto(`${MONOREPO_URLS.CASH_APP_PAY_CHECKOUT}?sdk=express-checkout&cart=prod_1:1`);
    cashAppPayPage.requireSdk(await cashAppPayPage.waitForPage(page));
    const stubButton = page.locator(SELECTORS.CASH_APP_PAY_STUB_BUTTON);
    await expect(stubButton).toBeVisible();
    await expect.poll(() => cashAppPayPage.countLogEntries(page, 'cashAppReady')).toBe(1);

    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_DECLINED');
    await page.locator(SELECTORS.CASH_APP_PAY_RESTART_BUTTON).click();

    await expect
      .poll(async () => (await cashAppPayPage.getStubCalls(page)).customerRequest.length)
      .toBe(2);
    await expect(stubButton).toBeVisible();
    expect(await cashAppPayPage.countLogEntries(page, 'cashAppError')).toBe(0);
  });
});

test.describe.skip('Cash App Pay — product page', () => {
  test('Proceed needs a product, and carries the cart to checkout', async ({ page }) => {
    await page.goto(`${MONOREPO_URLS.CASH_APP_PAY}?sdk=hosted-fields`);
    await expect(page.locator(SELECTORS.CASH_APP_PAY_PROCEED)).toBeDisabled();

    await page.locator(SELECTORS.CASH_APP_PAY_PRODUCT_ADD).first().click();
    await expect(page.locator(SELECTORS.CASH_APP_PAY_CART_TOTAL)).toHaveText('$24.00');
    await page.locator(SELECTORS.CASH_APP_PAY_PROCEED).click();

    await page.waitForURL(/\/cash-app-pay\/checkout\.html/);
    const url = new URL(page.url());
    expect(url.searchParams.get('sdk')).toBe('hosted-fields');
    expect(url.searchParams.get('cart')).toBe('prod_1:1');
  });

  test('checkout without a valid cart shows the empty-cart state and never starts Pay Kit', async ({
    page,
  }) => {
    await cashAppPayPage.installCashAppStub(page);
    // An amount in the URL is ignored, and unknown products or quantities are dropped.
    await page.goto(
      `${MONOREPO_URLS.CASH_APP_PAY_CHECKOUT}?sdk=hosted-fields&amount=999.00&cart=prod_9:1,prod_1:99`
    );

    await expect(page.locator(SELECTORS.CASH_APP_PAY_EMPTY_CART)).toBeVisible();
    await expect(page.locator(SELECTORS.CASH_APP_PAY_WORKSPACE)).toBeHidden();
    const calls = await cashAppPayPage.getStubCalls(page);
    expect(calls.pay).toEqual([]);
    expect(calls.customerRequest).toEqual([]);
  });
});

test.describe.skip('Cash App Pay — Spreedly rejects the payment method', () => {
  test('shows TOKENIZATION_FAILED with Spreedly’s reason and keeps Tokenize for a retry', async ({
    page,
  }) => {
    await cashAppPayPage.installCashAppStub(page);
    await cashAppPayPage.mockServerRoutes(page, { paymentMethodStatus: 422 });
    const paymentMethodRequests = cashAppPayPage.capturePaymentMethodRequests(page);
    await page.goto(MONOREPO_URLS.BASE);
    await landingPage.clickOnCashAppPayButton(page);
    await cashAppPayPage.addProductAndProceed(page);
    await cashAppPayPage.forceStandalone(page);
    cashAppPayPage.requireSdk(await cashAppPayPage.waitForDemo(page));

    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_APPROVED', CASH_APP_SYNTHETIC_APPROVAL);
    await page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON).click();

    await expect(page.locator(SELECTORS.CASH_APP_PAY_STATUS)).toContainText('TOKENIZATION_FAILED');
    await expect(page.locator(SELECTORS.CASH_APP_PAY_STATUS)).toContainText('Email is invalid');
    await expect(page.locator(SELECTORS.CASH_APP_PAY_PURCHASE_BUTTON)).toBeDisabled();
    await expect(page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON)).toBeEnabled();

    // The retry reuses the approval with fresh auth details.
    await page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON).click();
    await expect.poll(() => paymentMethodRequests.length).toBe(2);
    const [first, retry] = paymentMethodRequests;
    expect(retry?.nonce).toBeTruthy();
    expect(retry?.nonce).not.toBe(first?.nonce);
    expect((await cashAppPayPage.getStubCalls(page)).customerRequest).toHaveLength(1);
  });
});
