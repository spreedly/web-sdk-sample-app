import { test, expect } from '../util/fixtures';
import { MONOREPO_URLS } from '../util/urls';
import { afterpayPage } from '../pages/afterpayPage';
import { SELECTORS } from '../util/test-constants';

const NO_CREDENTIALS = { error: 'Afterpay is not configured on this server.' };

const MERCHANT_CONFIG = {
  environment: 'sandbox',
  mpid: 'mpid-test',
  currency: 'USD',
  minAmount: '1.00',
  maxAmount: '2000.00',
};

test.describe('afterpay page (SpreedlyAfterpay)', () => {

  const ready = async (page: import('@playwright/test').Page) => {
    afterpayPage.requireSdk(await afterpayPage.waitUntilReady(page));
  };

  test('the landing card opens the page and the SDK draws the button and default message', async ({ page }) => {
    await afterpayPage.mockMerchantConfig(page, 503, NO_CREDENTIALS);
    await afterpayPage.open(page, MONOREPO_URLS.BASE);
    await ready(page);
    await expect(afterpayPage.getSdkButton(page)).toBeVisible({ timeout: 20000 });
    await expect(afterpayPage.getDefaultMessage(page)).toContainText('interest-free payments');
    await expect(page.locator('#spreedly-afterpay-messaging-source')).toContainText('standard installment message');
  })

  test('the page runs with Express Checkout', async ({ page }) => {
    await afterpayPage.mockMerchantConfig(page, 503, NO_CREDENTIALS);
    await afterpayPage.goto(page, '?sdk=express-checkout');
    await ready(page);
    await expect(afterpayPage.getSdkButton(page)).toBeVisible({ timeout: 20000 });
  })

  test("messaging uses the backend's Afterpay config and Afterpay's sandbox script", async ({ page }) => {
    await afterpayPage.mockMerchantConfig(page, 200, MERCHANT_CONFIG);
    const scripts = await afterpayPage.stubMessagingScript(page);
    await afterpayPage.goto(page);
    await ready(page);
    const placement = afterpayPage.getPlacement(page);
    await expect(placement).toHaveAttribute('data-mpid', 'mpid-test', { timeout: 20000 });
    await expect(placement).toHaveAttribute('data-page-type', 'product');
    await expect(page.locator('#spreedly-afterpay-messaging-source')).toHaveText('');
    await expect(placement).toHaveAttribute('data-currency', 'USD');
    await expect(placement).toHaveAttribute('data-consumer-locale', 'en-US');
    await expect(placement).toHaveAttribute('data-amount', '50.00');
    expect(scripts[0]).toContain('js-sandbox.squarecdn.com');

    await afterpayPage.setAmount(page, '75.00');
    await expect(placement).toHaveAttribute('data-amount', '75.00');
  })

  test("the button hides outside the merchant's limits and returns when the amount fits", async ({ page }) => {
    await afterpayPage.mockMerchantConfig(page, 200, { ...MERCHANT_CONFIG, maxAmount: '40.00' });
    await afterpayPage.stubMessagingScript(page);
    await afterpayPage.goto(page);
    await ready(page);
    await expect(afterpayPage.getStatusMessage(page)).toContainText("Afterpay isn't available for this amount. It's available for orders from $1.00 to $40.00", { timeout: 20000 });
    await expect(afterpayPage.getSdkButton(page)).toBeHidden();

    await afterpayPage.setAmount(page, '30.00');
    await expect(afterpayPage.getSdkButton(page)).toBeVisible();
    await expect(afterpayPage.getStatusMessage(page)).toBeHidden();
  })

  test("the button type and color pickers show Afterpay's matching official button", async ({ page }) => {
    await afterpayPage.mockMerchantConfig(page, 503, NO_CREDENTIALS);
    await afterpayPage.goto(page);
    await ready(page);
    const image = afterpayPage.getSdkButton(page).locator('img');
    await expect(image).toHaveAttribute('src', /checkout-with-afterpay\/color-on-black\.svg$/, { timeout: 20000 });

    await page.locator(SELECTORS.AFTERPAY_BUTTON_TYPE_SELECT).selectOption('pay');
    await page.locator(SELECTORS.AFTERPAY_BUTTON_COLOR_SELECT).selectOption('green');

    await expect(afterpayPage.getSdkButton(page)).toHaveAttribute('aria-label', 'Pay with Afterpay', { timeout: 20000 });
    await expect(afterpayPage.getSdkButton(page).locator('img')).toHaveAttribute('src', /pay-with-afterpay\/black-on-green\.svg$/);
    await expect(afterpayPage.getSdkButton(page)).toHaveCount(1);
  })

  test('a missing name is rejected by the SDK before Spreedly is called', async ({ page }) => {
    await afterpayPage.mockMerchantConfig(page, 503, NO_CREDENTIALS);
    await afterpayPage.goto(page);
    await ready(page);
    await afterpayPage.fillCustomer(page, '', 'test.buyer@example.com');
    await afterpayPage.clickPay(page);
    await expect(afterpayPage.getStatusMessage(page)).toContainText('CUSTOMER_INVALID');
  })

  test.describe('purchase response handling', () => {
    test('a purchase handled by another gateway is not followed', async ({ page }) => {
      await afterpayPage.mockMerchantConfig(page, 503, NO_CREDENTIALS);
      await afterpayPage.mockPurchase(page, 200, {
        transaction: { token: 'TXN_TEST', gateway_type: 'test', state: 'succeeded', checkout_url: 'https://example.com' },
      });
      await afterpayPage.goto(page);
      await ready(page);
      await afterpayPage.clickPay(page);
      await expect(afterpayPage.getStatusMessage(page)).toContainText('CHECKOUT_FAILED', { timeout: 20000 });
      await expect(page).not.toHaveURL(/example\.com/);
    })

    test('a checkout URL that is not https is not followed', async ({ page }) => {
      await afterpayPage.mockMerchantConfig(page, 503, NO_CREDENTIALS);
      await afterpayPage.mockPurchase(page, 200, {
        transaction: { gateway_type: 'afterpay', state: 'pending', checkout_url: 'javascript:alert(1)' },
      });
      await afterpayPage.goto(page);
      await ready(page);
      await afterpayPage.clickPay(page);
      await expect(afterpayPage.getStatusMessage(page)).toContainText('INVALID_CHECKOUT_URL', { timeout: 20000 });
    })

    test('an unconfigured gateway token is reported and the button works again', async ({ page }) => {
      await afterpayPage.mockMerchantConfig(page, 503, NO_CREDENTIALS);
      await afterpayPage.mockPurchase(page, 503, {
        error: 'Gateway token for "afterpay" is not configured on the server.',
      });
      await afterpayPage.goto(page);
      await ready(page);
      await afterpayPage.clickPay(page);
      await expect(afterpayPage.getStatusMessage(page)).toContainText('CHECKOUT_FAILED', { timeout: 20000 });
      await expect(afterpayPage.getSdkButton(page)).toBeEnabled();
    })
  })

  // Needs AFTERPAY_GATEWAY_TOKEN_NEW. Stops at Afterpay's checkout page.
  test('the SDK button redirects the customer to the Afterpay checkout', async ({ page }) => {
    await afterpayPage.open(page, MONOREPO_URLS.BASE);
    await ready(page);
    await afterpayPage.clickPay(page);
    await afterpayPage.waitForAfterpayCheckout(page);
  })

})

test.describe('afterpay return page', () => {
  const afterpayTransaction = (fields: object) => ({
    token: 'TXN_TEST',
    gateway_type: 'afterpay',
    payment_method: { payment_method_type: 'afterpay' },
    ...fields,
  });

  test('a succeeded transaction shows success and links back to the Afterpay page', async ({ page }) => {
    await afterpayPage.openReturnPage(page, afterpayTransaction({ state: 'succeeded', succeeded: true }));
    await expect(afterpayPage.getReturnTitle(page)).toHaveText('Payment Successful');
    await expect(afterpayPage.getReturnNewPaymentLink(page)).toHaveAttribute('href', '/afterpay/index.html');
  })

  test('a pending transaction shows pending', async ({ page }) => {
    await afterpayPage.openReturnPage(page, afterpayTransaction({ state: 'pending', succeeded: false }));
    await expect(afterpayPage.getReturnTitle(page)).toHaveText('Payment Pending');
  })

  test('a declined or cancelled transaction shows the failure message', async ({ page }) => {
    await afterpayPage.openReturnPage(
      page,
      afterpayTransaction({ state: 'gateway_processing_failed', succeeded: false, message: 'Order was declined' })
    );
    await expect(afterpayPage.getReturnTitle(page)).toHaveText('Payment Failed');
    await expect(page.locator('#redirect-message')).toContainText('Order was declined');
  })

  test('a missing transaction shows an error', async ({ page }) => {
    await afterpayPage.openReturnPage(page, null);
    await expect(afterpayPage.getReturnTitle(page)).toHaveText('Transaction Not Found');
  })

  test('a non-Afterpay transaction keeps the offsite hub link', async ({ page }) => {
    await afterpayPage.openReturnPage(page, {
      token: 'TXN_TEST',
      gateway_type: 'paypal',
      payment_method: { payment_method_type: 'paypal' },
      state: 'succeeded',
      succeeded: true,
    });
    await expect(afterpayPage.getReturnTitle(page)).toHaveText('Payment Successful');
    await expect(afterpayPage.getReturnNewPaymentLink(page)).not.toHaveAttribute('href', '/afterpay/index.html');
  })

  test.describe('capture', () => {
    const processing = () => afterpayTransaction({ state: 'processing', succeeded: false, amount: 5000, currency_code: 'USD' });

    test('a processing purchase offers a capture, and a succeeded capture shows as captured', async ({ page }) => {
      const captureCalls = await afterpayPage.mockCapture(page, 200, {
        transaction: {
          token: 'CAPTURE_TXN',
          state: 'succeeded',
          succeeded: true,
          amount: 5000,
          currency_code: 'USD',
        },
      });
      await afterpayPage.openReturnPage(page, processing());
      await expect(afterpayPage.getReturnTitle(page)).toHaveText('Payment Processing');

      await afterpayPage.getCaptureButton(page).click();

      await expect(afterpayPage.getReturnTitle(page)).toHaveText('Payment Captured');
      await expect(afterpayPage.getCaptureButton(page)).toBeHidden();
      await expect(afterpayPage.getReturnDetails(page)).toContainText('CAPTURE_TXN');
      await expect(afterpayPage.getReturnDetails(page)).toContainText('succeeded');
      await expect(afterpayPage.getReturnDetails(page)).toContainText('TXN_TEST');
      expect(captureCalls).toHaveLength(1);
      expect(captureCalls[0]).toContain('/transactions/TXN_TEST/capture');
    })

    test('a declined capture shows the failure message from the capture transaction', async ({ page }) => {
      await afterpayPage.mockCapture(page, 422, {
        transaction: {
          token: 'CAPTURE_TXN',
          state: 'gateway_processing_failed',
          succeeded: false,
          message: 'Order could not be captured',
        },
      });
      await afterpayPage.openReturnPage(page, processing());

      await afterpayPage.getCaptureButton(page).click();

      await expect(afterpayPage.getReturnTitle(page)).toHaveText('Capture Failed');
      await expect(afterpayPage.getReturnMessage(page)).toContainText('Order could not be captured');
      await expect(afterpayPage.getCaptureButton(page)).toBeHidden();
    })

    test('a capture the server refuses leaves the purchase processing and allows a retry', async ({ page }) => {
      await afterpayPage.mockCapture(page, 503, {
        error: 'Gateway token for "afterpay" is not configured on the server.',
      });
      await afterpayPage.openReturnPage(page, processing());

      await afterpayPage.getCaptureButton(page).click();

      await expect(afterpayPage.getReturnError(page)).toContainText('not configured');
      await expect(afterpayPage.getReturnTitle(page)).toHaveText('Payment Processing');
      await expect(afterpayPage.getCaptureButton(page)).toBeEnabled();
    })

    test('reopening a captured purchase does not offer capture again', async ({ page }) => {
      await page.route('**/api/v1/transactions/*', route =>
        route.fulfill({ json: { transaction: processing(), capture_sent: true } })
      );
      await page.goto('/offsite-payments/handle_redirect.html?transaction_token=TXN_TEST');

      await expect(afterpayPage.getReturnTitle(page)).toHaveText('Capture Already Sent');
      await expect(afterpayPage.getCaptureButton(page)).toBeHidden();
    })

    test('a repeat capture refused by the server removes the button', async ({ page }) => {
      await afterpayPage.mockCapture(page, 409, { error: 'A capture was already sent for this purchase.' });
      await afterpayPage.openReturnPage(page, processing());

      await afterpayPage.getCaptureButton(page).click();

      await expect(afterpayPage.getReturnTitle(page)).toHaveText('Capture Already Sent');
      await expect(afterpayPage.getCaptureButton(page)).toBeHidden();
    })

    test('no capture is offered once the purchase has succeeded', async ({ page }) => {
      await afterpayPage.openReturnPage(page, afterpayTransaction({ state: 'succeeded', succeeded: true }));
      await expect(afterpayPage.getReturnTitle(page)).toHaveText('Payment Successful');
      await expect(afterpayPage.getCaptureButton(page)).toBeHidden();
    })

    test('no capture is offered for a processing purchase on another gateway', async ({ page }) => {
      await afterpayPage.openReturnPage(page, {
        token: 'TXN_TEST',
        gateway_type: 'paypal',
        payment_method: { payment_method_type: 'paypal' },
        state: 'processing',
        succeeded: false,
      });
      await expect(afterpayPage.getReturnTitle(page)).toHaveText('Payment Processing');
      await expect(afterpayPage.getCaptureButton(page)).toBeHidden();
    })
  })
})
