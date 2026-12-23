import 'dotenv/config';
import { test, expect } from '../util/fixtures';
import { landingPage } from '../pages/landingPage';
import { afterpayPage } from '../pages/afterpayPage';
import { SELECTORS, waitForAuthParams } from '../util/test-constants';
import { MONOREPO_URLS } from '../util/urls';

const BUTTON_TYPES = [
  { value: 'checkout', label: 'Checkout with Afterpay', slug: 'checkout-with-afterpay' },
  { value: 'continue', label: 'Continue with Afterpay', slug: 'continue-with-afterpay' },
  { value: 'pay', label: 'Pay with Afterpay', slug: 'pay-with-afterpay' },
  { value: 'buy', label: 'Buy with Afterpay', slug: 'buy-with-afterpay' },
] as const;

const BUTTON_COLORS = [
  { value: 'black', asset: 'color-on-black.svg' },
  { value: 'green', asset: 'black-on-green.svg' },
] as const;

test.describe('Afterpay payments', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(MONOREPO_URLS.BASE);
    await landingPage.clickOnAfterpayButton(page);
    await waitForAuthParams(page);
    afterpayPage.requireSdk(await afterpayPage.waitUntilReady(page));
    await expect(afterpayPage.getSdkButton(page)).toBeVisible({ timeout: 20000 });
  });

  test('verifies all button type and button color combinations', async ({ page }) => {
    const typeSelect = page.locator(SELECTORS.AFTERPAY_BUTTON_TYPE_SELECT);
    const colorSelect = page.locator(SELECTORS.AFTERPAY_BUTTON_COLOR_SELECT);
    const button = afterpayPage.getSdkButton(page);

    for (const color of BUTTON_COLORS) {
      await expect(colorSelect).toBeEnabled({ timeout: 20000 });
      await colorSelect.selectOption(color.value);

      for (const type of BUTTON_TYPES) {
        await expect(typeSelect).toBeEnabled({ timeout: 20000 });
        await typeSelect.selectOption(type.value);

        await expect(button).toBeVisible({ timeout: 20000 });
        await expect(button).toHaveAttribute('aria-label', type.label);
        await expect(button.locator('img')).toHaveAttribute(
          'src',
          new RegExp(`${type.slug}/${color.asset}$`)
        );
      }
    }
  });

  test('completes Afterpay checkout, captures payment, and verifies payment and capture API responses', async ({ page, baseURL }) => {
    const afterpayPassword = process.env.AFTERPAY_PASSWORD;
    test.skip(!afterpayPassword, 'AFTERPAY_PASSWORD is not set in .env');
    test.setTimeout(180000);

    // Capture the purchase API response via route interception: reading response.json()
    // after the click races with the redirect to Afterpay sandbox, which discards the body.
    let purchaseStatus = 0;
    let purchaseBody: any = null;
    await page.route('**/api/v1/create-purchase', async route => {
      if (route.request().method() !== 'POST') return route.continue();
      const upstream = await route.fetch();
      purchaseStatus = upstream.status();
      purchaseBody = await upstream.json().catch(() => null);
      await route.fulfill({ response: upstream });
    });

    await afterpayPage.clickPay(page);
    await page.waitForURL(url => /afterpay\.com/i.test(url.hostname), { timeout: 30000 }).catch(() => {});
    await page.unroute('**/api/v1/create-purchase');

    expect(purchaseStatus).toBe(200);
    const purchaseTransaction = purchaseBody?.transaction;
    expect(purchaseTransaction?.token).toBeTruthy();
    expect(purchaseTransaction?.checkout_url).toBeTruthy();
    expect(purchaseTransaction?.gateway_type).toBe('afterpay');

    await afterpayPage.waitForAfterpayCheckout(page);

    // Log in to Afterpay sandbox with AFTERPAY_PASSWORD and confirm the payment
    const passwordInput = page.locator('input[type="password"]');
    await expect(passwordInput).toBeVisible({ timeout: 30000 });
    await passwordInput.fill(afterpayPassword!);
    await page.getByRole('button', { name: /^Continue$/i }).click();

    const localOrigin = baseURL ? new URL(baseURL).origin : '';
    const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(localOrigin);

    const confirmButton = page.getByRole('button', { name: /^Confirm$/i });
    await expect(confirmButton).toBeVisible({ timeout: 30000 });
    // The return request means Spreedly has processed the approval, even if that page fails to load.
    const returnRequest = page.waitForRequest(
      request => new URL(request.url()).pathname === '/offsite-payments/handle_redirect.html',
      { timeout: 60000 }
    );
    await confirmButton.click();
    await returnRequest;

    let transactionStatus = 0;
    let transactionBody: any = null;
    await page.route(`**/api/v1/transactions/${purchaseTransaction.token}`, async route => {
      if (route.request().method() !== 'GET') return route.continue();
      const upstream = await route.fetch();
      transactionStatus = upstream.status();
      transactionBody = await upstream.json().catch(() => null);
      await route.fulfill({ response: upstream });
    });

    if (isLocalhost) {
      // Spreedly returns to PUBLIC_APP_ORIGIN, which can't look up a purchase made on localhost.
      await page.goto(
        `${localOrigin}/offsite-payments/handle_redirect.html?transaction_token=${purchaseTransaction.token}`
      );
    }
    await expect(afterpayPage.getCaptureButton(page)).toBeVisible({ timeout: 30000 });
    await page.unroute(`**/api/v1/transactions/${purchaseTransaction.token}`);
    expect(new URL(page.url()).origin).toBe(localOrigin);

    expect(transactionStatus).toBe(200);
    afterpayPage.verifyTransactionApiResponse(
      transactionBody,
      purchaseTransaction.token,
      false,
      'processing',
      'Processing',
      'OffsitePurchase',
      5000,
      'USD',
      'afterpay',
      'afterpay',
      'used',
      true,
      'The shopper authorized the payment; capture is pending.'
    );

    await expect(afterpayPage.getReturnTitle(page)).toHaveText('Payment Processing', { timeout: 20000 });

    let captureStatus = 0;
    let captureBody: any = null;
    await page.route('**/api/v1/transactions/*/capture', async route => {
      if (route.request().method() !== 'POST') return route.continue();
      const upstream = await route.fetch();
      captureStatus = upstream.status();
      captureBody = await upstream.json().catch(() => null);
      await route.fulfill({ response: upstream });
    });

    await afterpayPage.getCaptureButton(page).click();

    await expect(afterpayPage.getReturnTitle(page)).toHaveText('Payment Captured', { timeout: 30000 });
    await page.unroute('**/api/v1/transactions/*/capture');

    expect(captureStatus).toBe(200);
    afterpayPage.verifyCaptureApiResponse(
      captureBody,
      true,
      'succeeded',
      'Succeeded!',
      'Capture',
      5000,
      'USD',
      'afterpay',
      true,
      'APPROVED'
    );

    await expect(afterpayPage.getReturnTitle(page)).toHaveText('Payment Captured', { timeout: 20000 });
    await expect(afterpayPage.getCaptureButton(page)).toBeHidden();
  });

  test('cancels Afterpay checkout and shows payment failed after redirection', async ({ page, baseURL }) => {
    test.setTimeout(120000);

    let purchaseStatus = 0;
    let purchaseBody: any = null;
    await page.route('**/api/v1/create-purchase', async route => {
      if (route.request().method() !== 'POST') return route.continue();
      const upstream = await route.fetch();
      purchaseStatus = upstream.status();
      purchaseBody = await upstream.json().catch(() => null);
      await route.fulfill({ response: upstream });
    });

    await afterpayPage.clickPay(page);
    await page.waitForURL(url => /afterpay\.com/i.test(url.hostname), { timeout: 30000 }).catch(() => {});
    await page.unroute('**/api/v1/create-purchase');

    expect(purchaseStatus).toBe(200);
    const purchaseTransaction = purchaseBody?.transaction;
    expect(purchaseTransaction?.token).toBeTruthy();

    await afterpayPage.waitForAfterpayCheckout(page);

    const localOrigin = baseURL ? new URL(baseURL).origin : '';
    const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(localOrigin);

    const closeButton = page.getByRole('button', { name: /close|cancel|back/i }).first();
    await expect(closeButton).toBeVisible({ timeout: 30000 });

    const returnRequest = page.waitForRequest(
      request => new URL(request.url()).pathname === '/offsite-payments/handle_redirect.html',
      { timeout: 60000 }
    );
    await closeButton.click();
    await returnRequest;

    let transactionStatus = 0;
    let transactionBody: any = null;
    await page.route(`**/api/v1/transactions/${purchaseTransaction.token}`, async route => {
      if (route.request().method() !== 'GET') return route.continue();
      const upstream = await route.fetch();
      transactionStatus = upstream.status();
      transactionBody = await upstream.json().catch(() => null);
      await route.fulfill({ response: upstream });
    });

    if (isLocalhost) {
      await page.goto(
        `${localOrigin}/offsite-payments/handle_redirect.html?transaction_token=${purchaseTransaction.token}`
      );
    }

    await expect(afterpayPage.getReturnTitle(page)).toHaveText('Payment Failed', { timeout: 20000 });
    await page.unroute(`**/api/v1/transactions/${purchaseTransaction.token}`);

    expect(transactionStatus).toBe(200);
    afterpayPage.verifyTransactionApiResponse(
      transactionBody,
      purchaseTransaction.token,
      false,
      'gateway_processing_failed',
      'The payment was cancelled.',
      'OffsitePurchase',
      5000,
      'USD',
      'afterpay',
      'afterpay',
      'used',
      false,
      'The payment was cancelled.',
      'CANCELLED'
    );
    await expect(afterpayPage.getReturnMessage(page)).toHaveText('The payment was cancelled.');
    await expect(afterpayPage.getCaptureButton(page)).toBeHidden();
  });
});
