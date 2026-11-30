import { type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { expect } from '../util/fixtures';
import { SELECTORS, TEST_DATA } from '../util/test-constants';

type ButtonColour = (typeof TEST_DATA.APPLE_PAY_BUTTON_COLOURS)[number];
type ButtonSize = typeof TEST_DATA.APPLE_PAY_BUTTON_SIZE;
type BoxSizing = 'content-box' | 'border-box';

// Everything on the two SDK dev servers: the scripts, and the pages the SDK puts in its iframes
// (Express Checkout's card form comes from :5173).
const LOCAL_SDK_PATTERNS = ['http://localhost:5000/**', 'http://localhost:5173/**'];

// Apple's button text, as the shopper reads it: "<words> Apple Pay", or just "Apple Pay" for `plain`.
const accessibleName = (words: string): string => (words ? `${words} Apple Pay` : 'Apple Pay');

export const applePayPage = {
  /**
   * Apple Pay isn't on the CDN yet, so the page loads the SDK from the dev servers on this computer
   * (`npm run dev` in checkout-web-sdk). Resolves false when they aren't running.
   */
  isLocalSdkRunning: async (request: APIRequestContext): Promise<boolean> => {
    try {
      const response = await request.get(TEST_DATA.APPLE_PAY_LOCAL_SDK_URL, { timeout: 3000 });
      return response.ok();
    } catch {
      return false;
    }
  },

  /**
   * Serves the local SDK (scripts and iframe pages) from the test process. Apple Pay only runs on an
   * https page, and Chrome blocks a public https page from loading anything from http://localhost
   * (Local Network Access), so the browser never asks localhost: Playwright fetches the file and
   * hands it over.
   */
  routeLocalSdk: async (page: Page) => {
    for (const pattern of LOCAL_SDK_PATTERNS) {
      await page.route(pattern, async route => {
        const response = await route.fetch();
        await route.fulfill({
          response,
          headers: { ...response.headers(), 'access-control-allow-origin': '*' },
        });
      });
    }
  },

  /**
   * Whether this app serves the staging SDK (core-test): the server rewrites the SDK host in
   * shared/utils.js from SDK_BASE_URL. Only the staging SDK's card form tokenizes at core-test, and
   * only its `rc` build has Apple Pay.
   */
  servesCoreTestSdk: async (request: APIRequestContext): Promise<boolean> => {
    try {
      const response = await request.get('/shared/utils.js');
      return response.ok() && TEST_DATA.APPLE_PAY_CORE_TEST_SDK_ORIGIN_LINE.test(await response.text());
    } catch {
      return false;
    }
  },

  /**
   * The page loads a pinned SDK version (1.9.0), which has no Apple Pay: only the `rc` build does.
   * Serves `rc` from the same host in place of whichever version the page asks for.
   */
  routeRcSdk: async (page: Page) => {
    await page.route(/\/checkout\/(elements|sdk)\/\d+\.\d+\.\d+\/(express-checkout|index)\.js$/, async route => {
      const url = new URL(route.request().url());
      url.pathname = url.pathname.replace(/\/\d+\.\d+\.\d+\//, '/rc/');
      await route.fulfill({ response: await route.fetch({ url: url.toString() }) });
    });
  },

  /**
   * Reloads the Apple Pay page with `sdk-source=cdn`, so it loads the SDK from the CDN and not from
   * the dev servers on this computer. Keeps the rest of the address (the SDK bundle, the amount).
   */
  useCdnSdk: async (page: Page) => {
    await expect(page).toHaveURL(/apple-pay-local-sdk/);
    const url = new URL(page.url());
    url.searchParams.set('sdk-source', 'cdn');
    await page.goto(url.toString());
  },

  /** The Apple Pay start page needs a product in the cart before it opens the Apple Pay page. */
  addProductAndProceed: async (page: Page) => {
    await page.locator(SELECTORS.APPLE_PAY_PRODUCT_ADD).first().click();
    const proceed = page.locator(SELECTORS.APPLE_PAY_PROCEED);
    await expect(proceed).toBeEnabled();
    await proceed.click();
  },

  /**
   * Starts listening for the card form's tokenize call: the first POST to a `payment_methods` URL, from
   * the page or its iframes. Call it before clicking Pay, then await the result. The test checks the
   * URL itself, so a card form that tokenizes somewhere else fails with the address it used.
   */
  waitForTokenizeCall: (page: Page) =>
    page.waitForResponse(
      response => response.url().includes('payment_methods') && response.request().method() === 'POST',
      { timeout: 30000 }
    ),

  /** The Express Checkout card form, inside the Apple Pay page's container. */
  expectExpressCheckoutForm: async (page: Page) => {
    await expect(page.locator(`${SELECTORS.APPLE_PAY_EC_CONTAINER} ${SELECTORS.EXPRESS_IFRAME}`)).toBeVisible({
      timeout: 20000,
    });
  },

  /** Apple's `<apple-pay-button>` element the SDK draws. */
  getButton: (page: Page): Locator => page.locator(SELECTORS.APPLE_PAY_BUTTON),

  /** The real `<button>` inside the element's shadow root. */
  getInnerButton: (page: Page): Locator =>
    page.locator(SELECTORS.APPLE_PAY_BUTTON).locator(SELECTORS.APPLE_PAY_BUTTON_INNER),

  waitForButton: async (page: Page) => {
    await expect(page.locator(SELECTORS.APPLE_PAY_BUTTON)).toBeVisible({ timeout: 20000 });
    await expect(applePayPage.getInnerButton(page)).toBeVisible();
  },

  /** Picks a Button label radio. '' is "Not sent". The page redraws the button. */
  selectButtonLabel: async (page: Page, label: string) => {
    await page.locator(SELECTORS.APPLE_PAY_BUTTON_TYPE_RADIO(label)).check();
  },

  /** Picks a Button colour radio. '' is "Not sent". The page redraws the button. */
  selectButtonColour: async (page: Page, colour: string) => {
    await page.locator(SELECTORS.APPLE_PAY_BUTTON_STYLE_RADIO(colour)).check();
  },

  /** Types a Button language. The page reads it on `change`, which a text field fires on blur. */
  setButtonLanguage: async (page: Page, locale: string) => {
    const input = page.locator(SELECTORS.APPLE_PAY_BUTTON_LOCALE_INPUT);
    await input.fill(locale);
    await input.blur();
  },

  /** Types the Button size values (width, height, corner radius, padding). Each field redraws the button. */
  setButtonSize: async (page: Page, size: Pick<ButtonSize, 'width' | 'height' | 'borderRadius' | 'padding'>) => {
    const fields = [
      [SELECTORS.APPLE_PAY_BUTTON_WIDTH_INPUT, size.width],
      [SELECTORS.APPLE_PAY_BUTTON_HEIGHT_INPUT, size.height],
      [SELECTORS.APPLE_PAY_BUTTON_RADIUS_INPUT, size.borderRadius],
      [SELECTORS.APPLE_PAY_BUTTON_PADDING_INPUT, size.padding],
    ] as const;
    for (const [selector, value] of fields) {
      const input = page.locator(selector);
      await input.fill(value);
      await input.blur(); // the page reads a text field on `change`, which fires on blur
    }
  },

  /** Picks the Button size's boxSizing. '' is "Not sent". The page redraws the button. */
  selectButtonBoxSizing: async (page: Page, boxSizing: BoxSizing | '') => {
    await page.locator(SELECTORS.APPLE_PAY_BUTTON_BOX_SIZING_SELECT).selectOption(boxSizing);
  },

  /** No size was sent: the SDK's 100% by 44px, and Apple's own 4px corner radius and no padding. */
  expectButtonDefaultSize: async (page: Page) => {
    const defaults = TEST_DATA.APPLE_PAY_BUTTON_DEFAULT_SIZE;
    const button = applePayPage.getButton(page);
    const inner = applePayPage.getInnerButton(page);
    await expect(button).toHaveCSS('--apple-pay-button-width', defaults.width);
    await expect(button).toHaveCSS('--apple-pay-button-height', defaults.height);
    await expect(button).toHaveCSS('height', defaults.height);
    await expect(inner).toHaveCSS('border-top-left-radius', defaults.borderRadius);
    await expect(inner).toHaveCSS('padding-left', defaults.padding);
  },

  /**
   * The button was drawn with this size and boxSizing. Checks that each value reached the element
   * (its CSS variables), that the browser applied them (size, corner radius, padding, box-sizing), and
   * the box the button really takes up: content-box adds the padding on top of the width and height,
   * border-box keeps the padding inside them.
   */
  expectButtonSize: async (page: Page, size: ButtonSize, boxSizing: BoxSizing) => {
    const button = applePayPage.getButton(page);
    const inner = applePayPage.getInnerButton(page);
    const vertical = `${size.paddingVerticalPx}px`;
    const horizontal = `${size.paddingHorizontalPx}px`;

    await expect(button).toHaveCSS('--apple-pay-button-width', size.width);
    await expect(button).toHaveCSS('--apple-pay-button-height', size.height);
    await expect(button).toHaveCSS('--apple-pay-button-border-radius', size.borderRadius);
    await expect(button).toHaveCSS('--apple-pay-button-padding', size.padding);
    await expect(button).toHaveCSS('--apple-pay-button-box-sizing', boxSizing);

    await expect(button).toHaveCSS('width', size.width);
    await expect(button).toHaveCSS('height', size.height);
    await expect(inner).toHaveCSS('border-top-left-radius', size.borderRadius);
    await expect(inner).toHaveCSS('border-bottom-right-radius', size.borderRadius);
    await expect(inner).toHaveCSS('padding-top', vertical);
    await expect(inner).toHaveCSS('padding-bottom', vertical);
    await expect(inner).toHaveCSS('padding-left', horizontal);
    await expect(inner).toHaveCSS('padding-right', horizontal);
    await expect(inner).toHaveCSS('box-sizing', boxSizing);

    const paddingAdded = boxSizing === 'content-box';
    const box = await inner.boundingBox();
    expect(box?.width).toBeCloseTo(size.widthPx + (paddingAdded ? 2 * size.paddingHorizontalPx : 0), 0);
    expect(box?.height).toBeCloseTo(size.heightPx + (paddingAdded ? 2 * size.paddingVerticalPx : 0), 0);
  },

  /**
   * The button was drawn with `label` and shows `words` (the text before the Apple logo; '' for the
   * logo-only `plain` button): the type attribute, the accessible name, and the visible words.
   */
  expectButtonLabel: async (page: Page, label: string, words: string) => {
    await expect(applePayPage.getButton(page)).toHaveAttribute('type', label);
    const inner = applePayPage.getInnerButton(page);
    await expect(inner).toHaveAttribute('aria-label', accessibleName(words));
    const visibleWords = inner.locator(SELECTORS.APPLE_PAY_BUTTON_WORDS);
    if (words) {
      await expect(visibleWords).toHaveText(words);
    } else {
      await expect(visibleWords).toHaveCount(0);
    }
  },

  /** The button was drawn with this colour: the style attribute, its class, and the computed colours. */
  expectButtonColour: async (page: Page, colour: ButtonColour) => {
    await expect(applePayPage.getButton(page)).toHaveAttribute('buttonstyle', colour.value);
    const inner = applePayPage.getInnerButton(page);
    // Exact class: `white` must not match `white-outline`.
    await expect(inner).toHaveClass(new RegExp(`(^|\\s)${colour.value}(\\s|$)`));
    await expect(inner).toHaveCSS('background-color', colour.background);
    await expect(inner).toHaveCSS('color', colour.text);
    await expect(inner).toHaveCSS('border-top-width', colour.borderWidth);
    await expect(inner).toHaveCSS('border-top-style', colour.borderStyle);
    // A labelled button also has words to colour; the logo-only `plain` button has none.
    const words = inner.locator(SELECTORS.APPLE_PAY_BUTTON_WORDS);
    if ((await words.count()) > 0) {
      await expect(words).toHaveAttribute('fill', colour.textFill);
    }
  },

  /** The button was drawn in this language: the locale attribute and the language class. */
  expectButtonLanguage: async (page: Page, locale: string) => {
    await expect(applePayPage.getButton(page)).toHaveAttribute('locale', locale);
    await expect(page.locator(SELECTORS.APPLE_PAY_BUTTON).locator(SELECTORS.APPLE_PAY_BUTTON_WRAPPER)).toHaveClass(
      new RegExp(`(^|\\s)${locale}(\\s|$)`)
    );
  },
};
