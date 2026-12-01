import { test, expect } from '../util/fixtures';
import { landingPage } from '../pages/landingPage';
import { applePayPage } from '../pages/applePayPage';
import { TEST_DATA, waitForAuthParams } from '../util/test-constants';
import { MONOREPO_URLS } from '../util/urls';

// Apple's sheet can't be automated (apple-pay.spec.ts says the same), so these tests cover the button
// the SDK draws: its label, colour and language. Apple Pay only runs on an https page, so they need an
// https PUBLIC_APP_ORIGIN. The page loads the SDK from the CDN's rc channel, and the tests skip while
// that build has no SpreedlyApplePay yet (they run once the SDK release with Apple Pay reaches rc).
test.describe('Apple Pay payments — button', () => {
  test.beforeEach(async ({ page, baseURL }) => {
    test.skip(
      !baseURL?.startsWith('https://'),
      'Apple Pay only runs on an https page: set PUBLIC_APP_ORIGIN to the https app (npm run test:e2e)'
    );

    await page.goto(MONOREPO_URLS.BASE);
    await landingPage.clickOnApplePayButton(page);
    await applePayPage.addProductAndProceed(page);
    await waitForAuthParams(page);
    test.skip(
      !(await applePayPage.hasApplePayBuild(page)),
      'The SDK build the Apple Pay page loads (CDN rc) has no SpreedlyApplePay yet'
    );
    await applePayPage.waitForButton(page);
  });

  test('Button label: each label changes the text on the Apple Pay button', async ({ page }) => {
    await test.step('Not sent: the SDK draws the logo-only plain button', async () => {
      await applePayPage.expectButtonLabel(page, 'plain', '');
    });

    for (const { value, en } of TEST_DATA.APPLE_PAY_BUTTON_LABELS) {
      await test.step(`label ${value}: "${en || 'Apple Pay logo only'}"`, async () => {
        await applePayPage.selectButtonLabel(page, value);
        await applePayPage.expectButtonLabel(page, value, en);
      });
    }

    await test.step('Back to Not sent: the plain button again', async () => {
      await applePayPage.selectButtonLabel(page, '');
      await applePayPage.expectButtonLabel(page, 'plain', '');
    });
  });

  test('Button colour: each colour changes the Apple Pay button colours', async ({ page }) => {
    const [black, ...otherColours] = TEST_DATA.APPLE_PAY_BUTTON_COLOURS;

    // A labelled button, so the words get coloured too.
    await applePayPage.selectButtonLabel(page, 'buy');
    await applePayPage.expectButtonLabel(page, 'buy', 'Buy with');

    await test.step('Not sent: the SDK draws a black button', async () => {
      await applePayPage.expectButtonColour(page, black);
    });

    // Black last, so the button changes on every pick.
    for (const colour of [...otherColours, black]) {
      await test.step(`colour ${colour.value}`, async () => {
        await applePayPage.selectButtonColour(page, colour.value);
        await applePayPage.expectButtonColour(page, colour);
      });
    }

    await test.step('Back to Not sent: black again', async () => {
      await applePayPage.selectButtonColour(page, 'white');
      await applePayPage.expectButtonColour(page, TEST_DATA.APPLE_PAY_BUTTON_COLOURS[1]);
      await applePayPage.selectButtonColour(page, '');
      await applePayPage.expectButtonColour(page, black);
    });
  });

  test('Button size: width, height, corner radius, padding and box sizing change the Apple Pay button', async ({ page }) => {
    const size = TEST_DATA.APPLE_PAY_BUTTON_SIZE;

    // A labelled button: its minimum width (140px) is the larger one, and the size is above it.
    await applePayPage.selectButtonLabel(page, 'buy');
    await applePayPage.expectButtonLabel(page, 'buy', 'Buy with');

    await test.step('Not sent: the SDK draws a 100% by 44px button', async () => {
      await applePayPage.expectButtonDefaultSize(page);
    });

    await test.step(`${size.width} wide, ${size.height} high, ${size.borderRadius} corners, ${size.padding} padding, content-box`, async () => {
      await applePayPage.setButtonSize(page, size);
      await applePayPage.selectButtonBoxSizing(page, 'content-box');
      // content-box: the padding is added to the width and height.
      await applePayPage.expectButtonSize(page, size, 'content-box');
    });

    await test.step('border-box: the same width and height now include the padding', async () => {
      await applePayPage.selectButtonBoxSizing(page, 'border-box');
      await applePayPage.expectButtonSize(page, size, 'border-box');
    });
  });

  test('Button language: fr-FR shows each label in French', async ({ page }) => {
    const french = TEST_DATA.APPLE_PAY_LOCALE_FRENCH;

    await test.step(`Language ${french}: the button is drawn in French`, async () => {
      await applePayPage.setButtonLanguage(page, french);
      await applePayPage.expectButtonLanguage(page, french);
    });

    for (const { value, fr } of TEST_DATA.APPLE_PAY_BUTTON_LABELS) {
      await test.step(`label ${value} in French: "${fr || 'Apple Pay logo only'}"`, async () => {
        await applePayPage.selectButtonLabel(page, value);
        await applePayPage.expectButtonLabel(page, value, fr);
        await applePayPage.expectButtonLanguage(page, french);
      });
    }

    // The loop above ended on the `tip` label.
    await test.step('Language cleared: the tip label goes back to English', async () => {
      await applePayPage.setButtonLanguage(page, '');
      await applePayPage.expectButtonLabel(page, 'tip', 'Tip with');
      await expect(applePayPage.getButton(page)).not.toHaveAttribute('locale');
    });
  });
});
