import { expect, Page, Route, test } from '@playwright/test';
import { SELECTORS } from '../util/test-constants';

// Sandbox identifiers the server returns from GET /api/v1/cash-app-pay/config.
export const CASH_APP_SANDBOX = {
  merchantId: 'MMI_9n4inqf7blklgqhktm6oqvuw8',
  clientId: 'CAS-CI_AFTERPAY',
};

export const CASH_APP_SYNTHETIC_APPROVAL = {
  customerProfile: { cashtag: '$synthetic', id: 'C_SYNTHETIC' },
  grants: { payment: { expiresAt: '2030-01-01T00:00:00.000Z', grantId: 'GRG_SYNTHETIC' } },
  referenceId: 'order-synthetic',
};

// SYNTHETIC token the stubbed payment_methods.json returns.
export const CASH_APP_SYNTHETIC_TOKEN = 'SyntheticCashAppToken';

type StubState = {
  calls: {
    customerRequest: Record<string, unknown>[];
    pay: Record<string, unknown>[];
    render: { options: Record<string, unknown>; target: string }[];
    restart: number;
    update: Record<string, unknown>[];
  };
};

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({
    body: JSON.stringify(body),
    contentType: 'application/json',
    headers: { 'Access-Control-Allow-Origin': '*' },
    status,
  });

// The first product on the product page, added once (src/static/cash-app-pay/products.js: Jacket).
export const CASH_APP_FIRST_PRODUCT_CENTS = 2400;

export const cashAppPayPage = {
  /** The product page needs a product in the cart before it opens the checkout page. */
  addProductAndProceed: async (page: Page) => {
    await page.locator(SELECTORS.CASH_APP_PAY_PRODUCT_ADD).first().click();
    const proceed = page.locator(SELECTORS.CASH_APP_PAY_PROCEED);
    await expect(proceed).toBeEnabled();
    await proceed.click();
    await page.waitForURL(/\/cash-app-pay\/checkout\.html/);
  },

  /**
   * Replaces Block's Pay Kit with a synthetic window.CashApp. The real pay.js is aborted; the stub
   * records customerRequest / render / update calls in window.__cashAppStub and lets a spec fire
   * Pay Kit events with window.__cashAppStub.emit(type, data). `approveOnInit` reports that
   * approval as soon as the SDK listens, as on the redirectURL page.
   */
  installCashAppStub: async (page: Page, { approveOnInit }: { approveOnInit?: unknown } = {}) => {
    await page.route('**/kit.cash.app/**', route => route.abort());
    await page.addInitScript(approval => {
      const listeners: Record<string, Array<(data?: unknown) => void>> = {};
      const stub = {
        calls: { customerRequest: [], pay: [], render: [], restart: 0, update: [] },
        emit(type: string, data?: unknown) {
          (listeners[type] || []).forEach(listener => listener(data));
        },
        updateResult: true,
      } as Record<string, any>;
      const removeButton = () => document.getElementById('stub-cash-app-button')?.remove();
      const pay = {
        addEventListener(type: string, listener: (data?: unknown) => void) {
          listeners[type] = [...(listeners[type] || []), listener];
          if (approval && type === 'CUSTOMER_REQUEST_APPROVED') {
            listener(approval);
          }
        },
        async customerRequest(request: Record<string, unknown>) {
          stub.calls.customerRequest.push(request);
          return {
            async update(details: Record<string, unknown>) {
              stub.calls.update.push(details);
              return stub.updateResult;
            },
          };
        },
        removeEventListener(type: string, listener: (data?: unknown) => void) {
          listeners[type] = (listeners[type] || []).filter(l => l !== listener);
        },
        async render(target: any, options: any) {
          const targetLabel = typeof target === 'string' ? target : target?.id || '';
          stub.calls.render.push({ options, target: targetLabel });
          const host = typeof target === 'string' ? document.querySelector(target) : target;
          const button = document.createElement('button');
          button.id = 'stub-cash-app-button';
          button.type = 'button';
          button.textContent = 'Cash App Pay (stub)';
          host?.appendChild(button);
          return { begin() {}, destroy: removeButton };
        },
        restart() {
          stub.calls.restart += 1;
          removeButton();
        },
      };
      (window as any).__cashAppStub = stub;
      (window as any).CashApp = {
        async pay(options: Record<string, unknown>) {
          stub.calls.pay.push(options);
          return pay;
        },
      };
    }, approveOnInit ?? null);
  },

  /**
   * Stubs Spreedly Core's payment_methods.json (the SDK's call from tokenize()) and this app's
   * purchase route, so the spec charges nothing. Pass `paymentMethodStatus: 422` to make Core
   * reject the payment method.
   */
  mockServerRoutes: async (page: Page, { paymentMethodStatus = 200 } = {}) => {
    const preflight = (route: Route) =>
      route.fulfill({
        headers: {
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Allow-Methods': 'POST',
          'Access-Control-Allow-Origin': '*',
        },
        status: 204,
      });

    await page.route('**/v1/payment_methods.json', route => {
      if (route.request().method() === 'OPTIONS') return preflight(route);
      if (paymentMethodStatus !== 200) {
        return json(route, paymentMethodStatus, {
          errors: [{ attribute: 'email', key: 'errors.invalid', message: 'Email is invalid' }],
        });
      }
      return json(route, 200, {
        transaction: {
          succeeded: true,
          token: 'SyntheticAddPaymentMethod',
          transaction_type: 'AddPaymentMethod',
          payment_method: {
            payment_method_type: 'cash_app_pay',
            storage_state: 'cached',
            token: CASH_APP_SYNTHETIC_TOKEN,
          },
        },
      });
    });

    await page.route('**/api/v1/cash-app-pay-purchase', route => {
      if (route.request().method() === 'OPTIONS') return preflight(route);
      const body = route.request().postDataJSON();
      return json(route, 200, {
        amount: body.amount,
        message: 'Succeeded!',
        state: 'succeeded',
        succeeded: true,
        token: 'SyntheticPurchase',
      });
    });
  },

  /** The JSON bodies the SDK posted to payment_methods.json */
  capturePaymentMethodRequests: (page: Page) => {
    const bodies: Record<string, any>[] = [];
    page.on('request', request => {
      if (request.url().includes('/v1/payment_methods.json') && request.method() === 'POST') {
        bodies.push(request.postDataJSON());
      }
    });
    return bodies;
  },

  /**
   * The specs below drive `SpreedlyCashAppPay.load()`. The Express Checkout bundle otherwise
   * opens the form placement.
   */
  forceStandalone: async (page: Page) => {
    const url = new URL(page.url());
    if (url.searchParams.get('placement') === 'standalone') return;
    url.searchParams.set('placement', 'standalone');
    await page.goto(url.toString());
  },

  /** Waits for the checkout page; resolves false when the loaded SDK build has no SpreedlyCashAppPay */
  waitForPage: async (page: Page): Promise<boolean> => {
    const error = page.locator(`${SELECTORS.CASH_APP_PAY_ERROR_STATE}:not(.hidden)`);
    // Both cards start hidden; wait for whichever the page reveals.
    await page
      .locator(`${SELECTORS.CASH_APP_PAY_WORKSPACE}:not(.hidden)`)
      .or(error)
      .waitFor({ state: 'visible' });
    if (await error.isVisible()) {
      throw new Error(`Cash App Pay demo failed to load: ${((await error.textContent()) || '').trim()}`);
    }
    return page.evaluate(() => typeof (window as any).SpreedlyCashAppPay?.load === 'function');
  },

  /** Also waits for the button when the SDK build has SpreedlyCashAppPay */
  waitForDemo: async (page: Page): Promise<boolean> => {
    const ready = await cashAppPayPage.waitForPage(page);
    if (ready) {
      await page.locator(SELECTORS.CASH_APP_PAY_STUB_BUTTON).waitFor({ state: 'visible' });
    }
    return ready;
  },

  /** Skips without SpreedlyCashAppPay; with EXPECT_CASH_APP_SDK=true the test fails instead. */
  requireSdk: (ready: boolean) => {
    if (process.env.EXPECT_CASH_APP_SDK === 'true') {
      expect(ready, 'The loaded SDK build has no SpreedlyCashAppPay').toBe(true);
      return;
    }
    test.skip(!ready, 'The loaded SDK build has no SpreedlyCashAppPay');
  },

  /** Event log rows that contain `text` */
  countLogEntries: (page: Page, text: string) =>
    page.locator('#event-log .event-log-entry', { hasText: text }).count(),

  getStubCalls: (page: Page) =>
    page.evaluate(() => (window as any).__cashAppStub.calls as StubState['calls']),

  emit: (page: Page, type: string, data?: unknown) =>
    page.evaluate(([eventType, payload]) => (window as any).__cashAppStub.emit(eventType, payload), [
      type,
      data,
    ] as const),

};
