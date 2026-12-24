import { type Page } from '@playwright/test';
import { test, expect } from '../util/fixtures';
import { landingPage } from '../pages/landingPage';
import { applePayPage } from '../pages/applePayPage';
import { helperFunctions } from '../util/utils';
import { getValidYearString, SELECTORS, TEST_DATA, waitForAuthParams } from '../util/test-constants';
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
    await applePayPage.openButtonSettings(page);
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

test.describe('Apple Pay payments — Express Checkout card form', () => {
  // The staging app loads the core-test SDK, and the production app loads the core SDK.
  let tokenizeUrl: string;

  test.beforeEach(async ({ page, baseURL, request }) => {
    test.skip(
      !baseURL?.startsWith('https://'),
      'Apple Pay only runs on an https page: set PUBLIC_APP_ORIGIN to the https app (npm run test:e2e)'
    );
    tokenizeUrl = TEST_DATA.APPLE_PAY_TOKENIZE_URL(
      (await applePayPage.servesCoreTestSdk(request))
        ? TEST_DATA.APPLE_PAY_CORE_TEST_ORIGIN
        : TEST_DATA.APPLE_PAY_CORE_ORIGIN
    );

    await page.goto(MONOREPO_URLS.BASE);
    await landingPage.clickOnExpressCheckoutButton(page);
    await landingPage.clickOnApplePayButton(page);
    await applePayPage.addProductAndProceed(page);
    await waitForAuthParams(page);
  });

  // The form is open: fill it, click Pay, and check the call to Spreedly and what the SDK reports.
  const payAndValidate = async (page: Page) => {
    await helperFunctions.fillExpressCheckoutForm(page, TEST_DATA.CARD_NUMBER, {
      firstName: TEST_DATA.FIRST_NAME,
      lastName: TEST_DATA.LAST_NAME,
      cvv: TEST_DATA.CVV,
      expiryMonth: TEST_DATA.EXPIRY_MONTH,
      expiryYear: getValidYearString(),
    });

    const tokenizeCall = applePayPage.waitForTokenizeCall(page);
    await helperFunctions.clickOnExpressCheckoutSubmitButton(page);
    const response = await tokenizeCall;
    const request = response.request();

    await test.step('The card goes to restricted.json on the SDK\'s Spreedly host, from the iframe', async () => {
      expect(request.method()).toBe('POST');
      const url = new URL(request.url());
      expect(`${url.origin}${url.pathname}`).toBe(tokenizeUrl);
      // SDK 1.15.0 and later tag the request with from=checkout-web, v (the SDK version) and ui=form
      // (Express Checkout). Older builds send from=iframe. Drop the else branch once every SDK channel
      // the app loads is 1.15.0 or later.
      if (url.searchParams.get('from') === 'checkout-web') {
        expect(url.searchParams.get('ui')).toBe('form');
        expect(url.searchParams.get('v')).toBeTruthy();
      } else {
        expect(url.search).toBe('?from=iframe');
      }
      expect(request.headers()['content-type']).toContain('application/json');

      const body = request.postDataJSON();
      expect(body.payment_method.credit_card).toEqual(
        expect.objectContaining({
          number: TEST_DATA.CARD_NUMBER,
          verification_value: TEST_DATA.CVV,
          first_name: TEST_DATA.FIRST_NAME,
          last_name: TEST_DATA.LAST_NAME,
          month: TEST_DATA.EXPIRY_MONTH,
          year: getValidYearString(),
        })
      );
      // Signed with the auth params the page fetched.
      for (const field of ['environment_key', 'nonce', 'timestamp', 'signature', 'certificate_token']) {
        expect(body[field], `${field} is sent`).toBeTruthy();
      }
    });

    await test.step('Core accepts it and returns a payment method for the card', async () => {
      const responseText = await response.text();
      expect(response.ok(), `status ${response.status()}: ${responseText}`).toBe(true);

      const { transaction } = JSON.parse(responseText);
      expect(transaction.succeeded).toBe(true);
      expect(transaction.payment_method.token).toBeTruthy();
      expect(transaction.payment_method.payment_method_type).toBe('credit_card');
      expect(transaction.payment_method.last_four_digits).toBe(TEST_DATA.CARD_NUMBER.slice(-4));
    });

    // The SDK emits tokenGenerated with Core's transaction once the call succeeds; the page logs it.
    await test.step('The SDK reports the token to the page as tokenGenerated', async () => {
      await expect(page.locator(SELECTORS.APPLE_PAY_EVENT_LOG)).toContainText('tokenGenerated (card form)', {
        timeout: 20000,
      });
    });
  };

  test('Pay tokenizes the card with payment_methods/restricted.json (form in the page)', async ({ page }) => {
    await applePayPage.selectFormPlacement(page, 'embedded');
    await applePayPage.expectExpressCheckoutForm(page, 'embedded');
    await payAndValidate(page);
  });

  test('Pay tokenizes the card with payment_methods/restricted.json (form in a pop-up)', async ({ page }) => {
    await applePayPage.selectFormPlacement(page, 'dialog');
    await applePayPage.openCheckoutDialog(page);
    await applePayPage.expectExpressCheckoutForm(page, 'dialog');
    await payAndValidate(page);
  });
});
