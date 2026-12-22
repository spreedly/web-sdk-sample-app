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
});
