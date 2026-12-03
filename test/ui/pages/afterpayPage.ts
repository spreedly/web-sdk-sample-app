import { expect, Page } from "@playwright/test";
import { SELECTORS } from "../util/test-constants";
import { landingPage } from "./landingPage";

// Page object for the Afterpay flow (afterpay/index.html) and its return page
// (offsite-payments/handle_redirect.html).
export const afterpayPage = {
  // Landing page card -> Afterpay page, ready to submit.
  open: async (page: Page, baseUrl: string) => {
    await page.goto(baseUrl);
    await landingPage.clickOnAfterpayButton(page);
    await expect(page).toHaveURL(/\/afterpay\/index\.html/);
  },

  // Direct navigation, e.g. to run the page with Express Checkout (?sdk=express-checkout).
  goto: async (page: Page, query: string = '') => {
    await page.goto(`/afterpay/index.html${query}`);
  },

  getJsonPreview: (page: Page) => page.locator(SELECTORS.AFTERPAY_JSON_PREVIEW),

  getStatusMessage: (page: Page) => page.locator(SELECTORS.AFTERPAY_STATUS_MESSAGE),

  fillCustomer: async (page: Page, fullName: string, email: string) => {
    await page.locator(SELECTORS.AFTERPAY_FULL_NAME_INPUT).fill(fullName);
    await page.locator(SELECTORS.AFTERPAY_EMAIL_INPUT).fill(email);
  },

  setAmount: async (page: Page, amount: string) => {
    await page.locator(SELECTORS.AFTERPAY_AMOUNT_INPUT).fill(amount);
  },

  waitUntilReady: async (page: Page) => {
    await expect(page.locator(SELECTORS.HOSTED_SUBMIT_BUTTON)).toBeEnabled({ timeout: 20000 });
  },

  clickPay: async (page: Page) => {
    const submitButton = page.locator(SELECTORS.HOSTED_SUBMIT_BUTTON);
    await submitButton.scrollIntoViewIfNeeded();
    await submitButton.click();
  },

  // Match on the hostname: the sample app's own path also contains "afterpay".
  waitForAfterpayCheckout: async (page: Page, timeout: number = 30000) => {
    await page.waitForURL(url => /afterpay\.com/i.test(url.hostname), { timeout });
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
