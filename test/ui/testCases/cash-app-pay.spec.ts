import { test, expect } from '../util/fixtures';
import { landingPage } from '../pages/landingPage';
import {
  CASH_APP_SANDBOX,
  CASH_APP_SYNTHETIC_APPROVAL,
  CASH_APP_SYNTHETIC_TOKEN,
  cashAppPayPage,
} from '../pages/cashAppPayPage';
import { MONOREPO_URLS } from '../util/urls';
import { SELECTORS } from '../util/test-constants';

// Pay Kit, Spreedly's payment_methods.json and the purchase route are stubbed: scanning a real QR
// code or the mobile redirect can't run here, and nothing is charged. Those are covered by manual
// sandbox QA (docs/cash-app-pay/DEMO_GUIDE.md).
test.describe('Cash App Pay', () => {
  let paymentMethodRequests: Record<string, any>[];

  test.beforeEach(async ({ page }) => {
    await cashAppPayPage.installCashAppStub(page);
    await cashAppPayPage.mockServerRoutes(page);
    paymentMethodRequests = cashAppPayPage.capturePaymentMethodRequests(page);
    await page.goto(MONOREPO_URLS.BASE);
    await landingPage.clickOnCashAppPayButton(page);
    await cashAppPayPage.forceStandalone(page);
    const ready = await cashAppPayPage.waitForDemo(page);
    test.skip(!ready, 'The loaded SDK build has no SpreedlyCashAppPay yet');
  });

  test('initializes Pay Kit and sends the customer request in cents', async ({ page }) => {
    const calls = await cashAppPayPage.getStubCalls(page);

    expect(calls.pay).toEqual([{ clientId: CASH_APP_SANDBOX.clientId }]);
    expect(calls.customerRequest).toHaveLength(1);
    expect(calls.customerRequest[0]).toEqual({
      actions: {
        payment: {
          amount: { currency: 'USD', value: 1234 },
          scopeId: CASH_APP_SANDBOX.merchantId,
        },
      },
      redirectURL: expect.stringContaining(MONOREPO_URLS.CASH_APP_PAY),
    });
    expect(calls.render[0]).toEqual({
      options: {
        button: { shape: 'round', size: 'medium', theme: 'dark', width: 'full' },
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
      amount: 1234,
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
    });
  });

  test('does not validate the email itself', async ({ page }) => {
    await page.locator(SELECTORS.CASH_APP_PAY_EMAIL).fill('not-an-email');
    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_APPROVED', CASH_APP_SYNTHETIC_APPROVAL);
    await page.locator(SELECTORS.CASH_APP_PAY_TOKENIZE_BUTTON).click();
    await expect(page.locator(SELECTORS.CASH_APP_PAY_RESULT_TOKEN)).toHaveText(
      CASH_APP_SYNTHETIC_TOKEN
    );
    expect(paymentMethodRequests[0]?.payment_method.email).toBe('not-an-email');
  });

  test('shows a decline', async ({ page }) => {
    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_DECLINED');
    await expect(page.locator(SELECTORS.CASH_APP_PAY_STATUS)).toContainText('Declined in Cash App');
  });

  test('shows a dismissal', async ({ page }) => {
    await cashAppPayPage.emit(page, 'CUSTOMER_DISMISSED', {});
    await expect(page.locator(SELECTORS.CASH_APP_PAY_STATUS)).toContainText('Cash App Pay was closed');
  });

  test('shows a failed customer request', async ({ page }) => {
    await cashAppPayPage.emit(page, 'CUSTOMER_REQUEST_FAILED', {});
    await expect(page.locator(SELECTORS.CASH_APP_PAY_STATUS)).toContainText('CUSTOMER_REQUEST_FAILED');
  });

  test('updates the open request when the total changes', async ({ page }) => {
    await page.locator(SELECTORS.CASH_APP_PAY_AMOUNT).fill('20.00');
    await page.locator(SELECTORS.CASH_APP_PAY_AMOUNT).press('Tab');

    await expect
      .poll(async () => (await cashAppPayPage.getStubCalls(page)).update)
      .toEqual([
        {
          actions: {
            payment: {
              amount: { currency: 'USD', value: 2000 },
              scopeId: CASH_APP_SANDBOX.merchantId,
            },
          },
        },
      ]);
    expect((await cashAppPayPage.getStubCalls(page)).customerRequest).toHaveLength(1);
  });

  test('reports UPDATE_REJECTED once the shopper has started', async ({ page }) => {
    await cashAppPayPage.setUpdateResult(page, false);
    await page.locator(SELECTORS.CASH_APP_PAY_AMOUNT).fill('20.00');
    await page.locator(SELECTORS.CASH_APP_PAY_AMOUNT).press('Tab');
    await expect(page.locator(SELECTORS.CASH_APP_PAY_STATUS)).toContainText('UPDATE_REJECTED');
  });
});

test.describe('Cash App Pay — Spreedly rejects the payment method', () => {
  test('shows TOKENIZATION_FAILED with Spreedly’s reason and keeps Tokenize for a retry', async ({
    page,
  }) => {
    await cashAppPayPage.installCashAppStub(page);
    await cashAppPayPage.mockServerRoutes(page, { paymentMethodStatus: 422 });
    const paymentMethodRequests = cashAppPayPage.capturePaymentMethodRequests(page);
    await page.goto(MONOREPO_URLS.BASE);
    await landingPage.clickOnCashAppPayButton(page);
    await cashAppPayPage.forceStandalone(page);
    const ready = await cashAppPayPage.waitForDemo(page);
    test.skip(!ready, 'The loaded SDK build has no SpreedlyCashAppPay yet');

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
