import { expect, Page, test } from "@playwright/test";
import { SELECTORS } from "../util/test-constants";
import { landingPage } from "./landingPage";

export const afterpayPage = {
  open: async (page: Page, baseUrl: string) => {
    await page.goto(baseUrl);
    await landingPage.clickOnAfterpayButton(page);
    await expect(page).toHaveURL(/\/afterpay\/index\.html/);
  },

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

  // Resolves false when the loaded SDK has no SpreedlyAfterpay.
  waitUntilReady: async (page: Page): Promise<boolean> => {
    await expect(
      page.locator(`${SELECTORS.AFTERPAY_PAYMENT_SECTION}, #error-state`).locator('visible=true')
    ).toHaveCount(1, { timeout: 20000 });
    return page.evaluate(
      () =>
        typeof (window as unknown as { SpreedlyAfterpay?: { load?: unknown } }).SpreedlyAfterpay?.load ===
        'function'
    );
  },

  /** Skips without SpreedlyAfterpay; with EXPECT_AFTERPAY_SDK=true the test fails instead. */
  requireSdk: (ready: boolean) => {
    if (process.env.EXPECT_AFTERPAY_SDK === 'true') {
      expect(ready, 'The loaded SDK build has no SpreedlyAfterpay').toBe(true);
      return;
    }
    test.skip(!ready, 'The loaded SDK build has no SpreedlyAfterpay');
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

  // Call before the page loads.
  mockMerchantConfig: async (page: Page, status: number, body: object) => {
    await page.route('**/api/v1/afterpay/merchant-config', route =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    );
  },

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

  mockPurchase: async (page: Page, status: number, body: object) => {
    await page.route('**/api/v1/create-purchase', route =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    );
  },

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

  // Call before openReturnPage.
  mockCapture: async (page: Page, status: number, body: object) => {
    const captured: string[] = [];
    await page.route('**/api/v1/transactions/*/capture', route => {
      captured.push(route.request().url());
      return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    });
    return captured;
  },

  verifyTransactionApiResponse: (
    apiResponse: any,
    expectedToken: string,
    succeeded: boolean,
    state: string,
    message: string,
    transactionType: string,
    amount: number,
    currencyCode: string,
    gatewayType: string,
    paymentMethodType: string,
    storageState: string,
    responseSuccess: boolean,
    responseMessage: string,
    responseErrorCode: string | null = null
  ) => {
    const transaction = apiResponse?.transaction;
    expect(transaction?.token).toBe(expectedToken);
    expect(transaction?.state).toBe(state);
    expect(transaction?.succeeded).toBe(succeeded);
    expect(transaction?.message).toBe(message);
    expect(transaction?.transaction_type).toBe(transactionType);
    expect(transaction?.amount).toBe(amount);
    expect(transaction?.currency_code).toBe(currencyCode);
    expect(transaction?.gateway_type).toBe(gatewayType);
    expect(transaction?.warning).toBeNull();
    expect(transaction?.checkout_url).toBeTruthy();
    expect(transaction?.required_action).toBe('none');
    expect(transaction?.payment_method?.token).toBeTruthy();
    expect(transaction?.payment_method?.payment_method_type).toBe(paymentMethodType);
    expect(transaction?.payment_method?.storage_state).toBe(storageState);
    expect(transaction?.response?.success).toBe(responseSuccess);
    expect(transaction?.response?.message).toBe(responseMessage);
    expect(transaction?.response?.error_code).toBe(responseErrorCode);
  },

  verifyCaptureApiResponse: (
    apiResponse: any,
    succeeded: boolean,
    state: string,
    message: string,
    transactionType: string,
    amount: number,
    currencyCode: string,
    gatewayType: string,
    responseSuccess: boolean,
    responseMessage: string
  ) => {
    const transaction = apiResponse?.transaction;
    expect(transaction?.token).toBeTruthy();
    expect(transaction?.state).toBe(state);
    expect(transaction?.succeeded).toBe(succeeded);
    expect(transaction?.message).toBe(message);
    expect(transaction?.transaction_type).toBe(transactionType);
    expect(transaction?.amount).toBe(amount);
    expect(transaction?.currency_code).toBe(currencyCode);
    expect(transaction?.gateway_type).toBe(gatewayType);
    expect(transaction?.warning).toBeNull();
    expect(transaction?.response?.success).toBe(responseSuccess);
    expect(transaction?.response?.message).toBe(responseMessage);
    expect(transaction?.response?.error_code).toBeNull();
  },
};
