import { test, expect } from '../util/fixtures';
import { MONOREPO_URLS } from '../util/urls';
import { afterpayPage } from '../pages/afterpayPage';

test.describe('afterpay offsite flow', () => {

  test('afterpay card on the landing page opens the Afterpay page ready to submit', async ({ page }) => {
    await afterpayPage.open(page, MONOREPO_URLS.BASE);
    await afterpayPage.waitUntilReady(page);
    await expect(afterpayPage.getJsonPreview(page)).toContainText('"paymentMethodType": "afterpay"');
    await expect(afterpayPage.getJsonPreview(page)).toContainText('"country": "US"');
  })

  test('afterpay config preview follows the customer inputs', async ({ page }) => {
    await afterpayPage.open(page, MONOREPO_URLS.BASE);
    await afterpayPage.waitUntilReady(page);
    await afterpayPage.fillCustomer(page, 'Test Buyer', 'test.buyer@example.com');
    await expect(afterpayPage.getJsonPreview(page)).toContainText('"fullName": "Test Buyer"');
    await expect(afterpayPage.getJsonPreview(page)).toContainText('"email": "test.buyer@example.com"');
  })

  test('afterpay page runs with Express Checkout', async ({ page }) => {
    await afterpayPage.goto(page, '?sdk=express-checkout');
    await afterpayPage.waitUntilReady(page);
    await expect(afterpayPage.getJsonPreview(page)).toContainText('"paymentMethodType": "afterpay"');
  })

  test.describe('input validation', () => {
    test('a missing name or email is rejected before the SDK is called', async ({ page }) => {
      await afterpayPage.open(page, MONOREPO_URLS.BASE);
      await afterpayPage.waitUntilReady(page);
      await afterpayPage.fillCustomer(page, '', '');
      await afterpayPage.clickPay(page);
      await expect(afterpayPage.getStatusMessage(page)).toContainText('Enter a name and an email.');
    })

    for (const amount of ['0', '-5']) {
      test(`an amount of ${amount} is rejected`, async ({ page }) => {
        await afterpayPage.open(page, MONOREPO_URLS.BASE);
        await afterpayPage.waitUntilReady(page);
        await afterpayPage.setAmount(page, amount);
        await afterpayPage.clickPay(page);
        await expect(afterpayPage.getStatusMessage(page)).toContainText('Enter an amount greater than zero.');
      })
    }
  })

  // The purchase call is replaced here, so these only need the SDK to create the payment
  // method, not a working Afterpay gateway.
  test.describe('purchase response handling', () => {
    test('a purchase handled by another gateway is rejected', async ({ page }) => {
      await afterpayPage.mockPurchase(page, 200, {
        transaction: { token: 'TXN_TEST', gateway_type: 'test', state: 'succeeded' },
      });
      await afterpayPage.open(page, MONOREPO_URLS.BASE);
      await afterpayPage.waitUntilReady(page);
      await afterpayPage.clickPay(page);
      await expect(afterpayPage.getStatusMessage(page)).toContainText('not Afterpay', { timeout: 20000 });
    })

    test('a purchase with no gateway_type is rejected', async ({ page }) => {
      await afterpayPage.mockPurchase(page, 200, { transaction: { token: 'TXN_TEST', state: 'succeeded' } });
      await afterpayPage.open(page, MONOREPO_URLS.BASE);
      await afterpayPage.waitUntilReady(page);
      await afterpayPage.clickPay(page);
      await expect(afterpayPage.getStatusMessage(page)).toContainText('an unknown gateway', { timeout: 20000 });
    })

    test('a checkout URL that is not https is rejected', async ({ page }) => {
      await afterpayPage.mockPurchase(page, 200, {
        transaction: { gateway_type: 'afterpay', state: 'pending', checkout_url: 'javascript:alert(1)' },
      });
      await afterpayPage.open(page, MONOREPO_URLS.BASE);
      await afterpayPage.waitUntilReady(page);
      await afterpayPage.clickPay(page);
      await expect(afterpayPage.getStatusMessage(page)).toContainText('not a valid https URL', { timeout: 20000 });
    })

    test('an unconfigured gateway token shows the server error and re-enables the button', async ({ page }) => {
      await afterpayPage.mockPurchase(page, 503, {
        error: 'Gateway token for "afterpay" is not configured on the server.',
      });
      await afterpayPage.open(page, MONOREPO_URLS.BASE);
      await afterpayPage.waitUntilReady(page);
      await afterpayPage.clickPay(page);
      await expect(afterpayPage.getStatusMessage(page)).toContainText('is not configured on the server', { timeout: 20000 });
      await expect(page.locator('#submit-btn')).toBeEnabled();
    })
  })

  // Needs a working Afterpay gateway behind the sample app (AFTERPAY_GATEWAY_TOKEN_NEW).
  // It only checks the redirect to Afterpay's hosted checkout. Approving the order on
  // Afterpay's sandbox pages is not automated.
  test('afterpay redirects the customer to the Afterpay checkout', async ({ page }) => {
    await afterpayPage.open(page, MONOREPO_URLS.BASE);
    await afterpayPage.waitUntilReady(page);
    await afterpayPage.clickPay(page);
    await afterpayPage.waitForAfterpayCheckout(page);
  })

})

// What the customer sees when Afterpay sends them back (handle_redirect.html). The transaction
// read is replaced, so every outcome can be shown without an Afterpay sandbox approval.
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
})
