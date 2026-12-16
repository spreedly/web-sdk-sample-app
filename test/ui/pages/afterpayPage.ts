import { expect, Page } from "@playwright/test";
import { SELECTORS } from "../util/test-constants";
import { landingPage } from "./landingPage";

// Page object for the Afterpay flow (afterpay/index.html) and its return page
// (offsite-payments/handle_redirect.html).
export const afterpayPage = {
  // Landing page card -> Afterpay page.
  open: async (page: Page, baseUrl: string) => {
    await page.goto(baseUrl);
    await landingPage.clickOnAfterpayButton(page);
    await expect(page).toHaveURL(/\/afterpay\/index\.html/);
  },

  // Direct navigation, e.g. to run the page with Express Checkout (?sdk=express-checkout).
  goto: async (page: Page, query: string = '') => {
    await page.goto(`/afterpay/index.html${query}`);
  },

  getStatusMessage: (page: Page) => page.locator(SELECTORS.AFTERPAY_STATUS_MESSAGE),

  getSdkButton: (page: Page) => page.locator(SELECTORS.AFTERPAY_SDK_BUTTON),

  getPlacement: (page: Page) => page.locator(SELECTORS.AFTERPAY_PLACEMENT),

  getDefaultMessage: (page: Page) => page.locator(SELECTORS.AFTERPAY_DEFAULT_MESSAGE),

  fillCustomer: async (page: Page, fullName: string, email: string) => {
    await page.locator(SELECTORS.AFTERPAY_FULL_NAME_INPUT).fill(fullName);
    await page.locator(SELECTORS.AFTERPAY_EMAIL_INPUT).fill(email);
  },

  setAmount: async (page: Page, amount: string) => {
    await page.locator(SELECTORS.AFTERPAY_AMOUNT_INPUT).fill(amount);
  },

  // The page shows the form once the SDK has loaded, or its error state when the SDK has no
  // SpreedlyAfterpay. Resolves whether SpreedlyAfterpay is there, so a test can skip itself.
  waitUntilReady: async (page: Page): Promise<boolean> => {
    await expect(
      page.locator(`${SELECTORS.AFTERPAY_PAYMENT_SECTION}, #error-state`).locator('visible=true')
    ).toHaveCount(1, { timeout: 20000 });
    return page.evaluate(() => typeof (window as unknown as { SpreedlyAfterpay?: unknown }).SpreedlyAfterpay === 'function');
  },

  clickPay: async (page: Page) => {
    const button = page.locator(SELECTORS.AFTERPAY_SDK_BUTTON);
    await expect(button).toBeVisible({ timeout: 20000 });
    await button.scrollIntoViewIfNeeded();
    await button.click();
  },

  // Match on the hostname: the sample app's own path also contains "afterpay".
  waitForAfterpayCheckout: async (page: Page, timeout: number = 30000) => {
    await page.waitForURL(url => /afterpay\.com/i.test(url.hostname), { timeout });
  },

  // Replace the backend's Afterpay config (what getAfterpayConfig reads). Call before the page
  // loads. A non-200 status makes getAfterpayConfig reject, so the SDK shows its fallback.
  mockMerchantConfig: async (page: Page, status: number, body: object) => {
    await page.route('**/api/v1/afterpay/merchant-config', route =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    );
  },

  // Stand in for Afterpay's messaging script: define <square-placement> and record the URL.
  stubMessagingScript: async (page: Page) => {
    const requested: string[] = [];
    await page.route('https://js*.squarecdn.com/**', route => {
      requested.push(route.request().url());
      return route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: "customElements.get('square-placement') || customElements.define('square-placement', class extends HTMLElement {});",
      });
    });
    return requested;
  },

  // Replace the backend purchase call, so a test can drive the page's handling of any
  // response without needing a working Afterpay gateway.
  mockPurchase: async (page: Page, status: number, body: object) => {
    await page.route('**/api/v1/create-purchase', route =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    );
  },

  // Return page: the backend call that reads the transaction is replaced, so each outcome
  // can be shown without an Afterpay sandbox approval.
  openReturnPage: async (page: Page, transaction: object | null, status: number = 200) => {
    await page.route('**/api/v1/transactions/*', route =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(transaction ? { transaction } : {}),
      })
    );
    await page.goto('/offsite-payments/handle_redirect.html?transaction_token=TXN_TEST');
  },

  getReturnTitle: (page: Page) => page.locator(SELECTORS.REDIRECT_TITLE),

  getReturnNewPaymentLink: (page: Page) => page.locator(SELECTORS.REDIRECT_NEW_PAYMENT_LINK),

  getReturnMessage: (page: Page) => page.locator(SELECTORS.REDIRECT_MESSAGE),

  getReturnError: (page: Page) => page.locator(SELECTORS.REDIRECT_ERROR_MESSAGE),

  getReturnDetails: (page: Page) => page.locator(SELECTORS.REDIRECT_DETAILS),

  getCaptureButton: (page: Page) => page.locator(SELECTORS.REDIRECT_CAPTURE_BUTTON),

  // Replace the backend capture call and record the transaction token it was made for. Call it
  // before openReturnPage. (The transaction read mock only matches /transactions/<token>.)
  mockCapture: async (page: Page, status: number, body: object) => {
    const captured: string[] = [];
    await page.route('**/api/v1/transactions/*/capture', route => {
      captured.push(route.request().url());
      return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    });
    return captured;
  },
};
