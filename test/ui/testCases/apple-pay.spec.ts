import { test, expect } from "../util/fixtures";
import { MONOREPO_URLS } from "../util/urls";
import { showFlowCard } from "../pages/landingPage";
import { applePayPage } from "../pages/applePayPage";

// Server checks for Apple Pay and a smoke test of the Apple Pay demo pages. They run against any
// deployment, with or without the APPLE_PAY_* settings. Apple's sheet can't be automated, so
// payments are tested by hand on a device.

test.describe.configure({ mode: "serial" });

const getServerConfig = async (request: any) => {
  const response = await request.get("/api/v1/apple-pay/config");
  expect(response.status()).toBe(200);
  return response.json() as Promise<{ merchantIdentifier: string | null; configured: boolean }>;
};


test.describe("Apple Pay demo", () => {
  test("serves the domain association file only when it is configured, with no redirect", async ({ request }) => {
    const response = await request.get(
      "/.well-known/apple-developer-merchantid-domain-association",
      { maxRedirects: 0 }
    );
    expect([200, 404]).toContain(response.status());
    if (response.status() === 200) {
      expect(response.headers()["content-type"]).toContain("text/plain");
      expect((await response.text()).length).toBeGreaterThan(0);
    }
  });

  test("other dotfiles are still not served", async ({ request }) => {
    const response = await request.get("/.env");
    expect(response.status()).toBe(404);
  });

  test("the validate route answers no-store, and 503 when Apple Pay isn't configured", async ({ request }) => {
    const { configured } = await getServerConfig(request);
    test.skip(configured, "Configured servers would call Apple; checked by hand on a device");

    const response = await request.post("/api/v1/apple-pay/validate", {
      data: { validationURL: "https://example.com/not-apple" },
    });
    expect(response.status()).toBe(503);
    expect(response.headers()["cache-control"]).toBe("no-store");
    expect(await response.json()).toEqual({ error: "not_configured" });
  });

  test("the validate route is rate-limited to 10 requests a minute", async ({ request }) => {
    const { configured } = await getServerConfig(request);
    test.skip(configured, "Configured servers would call Apple ten times");

    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      const response = await request.post("/api/v1/apple-pay/validate", { data: {} });
      statuses.push(response.status());
    }
    expect(statuses).toContain(429);
  });

  test("the checkout page loads without script errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));

    await page.goto(MONOREPO_URLS.APPLE_PAY_CHECKOUT);

    await expect(page.getByRole("heading", { name: "Apple Pay checkout" })).toBeVisible();
    await expect(page.locator(".test-cards-banner")).toContainText("Demo. Payments here go to Spreedly's Test gateway");
    await expect(page.locator("#event-log")).toContainText("server Apple Pay config");
    expect(errors).toEqual([]);
  });

  test("the landing page's Apple Pay card opens the Apple Pay product page with the chosen bundle", async ({ page }) => {
    await page.goto(MONOREPO_URLS.BASE);
    await page.locator("label.sdk-option", { has: page.locator('input[value="express-checkout"]') }).click();
    await (await showFlowCard(page, '[data-flow="apple-pay"]')).click();

    await expect(page).toHaveURL(/\/apple-pay\/index\.html\?sdk=express-checkout$/);
    await expect(page.getByRole("heading", { name: "Apple Pay", exact: true })).toBeVisible();
  });

  test("the product page needs a product, then opens the checkout page with the cart total", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(`${MONOREPO_URLS.APPLE_PAY}?sdk=hosted-fields`);
    const proceed = page.locator("#proceed");

    await expect(proceed).toBeDisabled();
    await expect(page.locator("#proceed-hint")).toHaveText("Add at least one product.");

    // Synthetic products: 2 × $1.00 + 1 × $0.50 = $2.50.
    const addOne = (index: number) => page.locator(".product-card").nth(index).locator('[data-delta="1"]').click();
    await addOne(0);
    await addOne(0);
    await addOne(2);
    await expect(page.locator("#cart-total")).toHaveText("$2.50");
    await expect(proceed).toBeEnabled();

    await proceed.click();
    await expect(page).toHaveURL(/\/apple-pay\/checkout\.html\?sdk=hosted-fields&cart=prod_1%3A2%2Cprod_3%3A1$/);
    await expect(page.locator("#amount")).toHaveValue("2.50");
    await expect(page.locator("#back-link")).toHaveAttribute("href", "./index.html?sdk=hosted-fields");
    expect(errors).toEqual([]);
  });

  test("the product page works with the keyboard alone", async ({ page }) => {
    await page.goto(`${MONOREPO_URLS.APPLE_PAY}?sdk=hosted-fields`);
    const focusedIs = (selector: string) =>
      page.evaluate(sel => document.activeElement?.matches(sel) ?? false, selector);
    const tabTo = async (selector: string) => {
      for (let i = 0; i < 20 && !(await focusedIs(selector)); i++) {
        await page.keyboard.press("Tab");
      }
      expect(await focusedIs(selector)).toBe(true);
    };

    await tabTo('[data-delta="1"]');
    await page.keyboard.press("Enter");
    await tabTo("#proceed");
    await expect(page.locator("#proceed")).toBeEnabled();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/apple-pay\/checkout\.html\?sdk=hosted-fields&cart=prod_1%3A1$/);
  });

  test("the checkout page prices the cart itself and ignores an amount in the URL", async ({ page }) => {
    // Unknown products and quantities over 5 are dropped: only 3 × Coffee Cup ($1.50) is kept.
    await page.goto(`${MONOREPO_URLS.APPLE_PAY_CHECKOUT}?amount=999.00&cart=prod_2:3,prod_9:1,prod_1:99`);
    await expect(page.locator("#amount")).toHaveValue("4.50");
  });

  test("the product page stops at 5 of each product", async ({ page }) => {
    await page.goto(`${MONOREPO_URLS.APPLE_PAY}?sdk=hosted-fields`);
    const plus = page.locator(".product-card").nth(1).locator('[data-delta="1"]');
    for (let i = 0; i < 5; i++) {
      await plus.click();
    }
    await expect(plus).toBeDisabled();
    await expect(page.locator("#cart-total")).toHaveText("$7.50");
  });

  test("the purchase route refuses more than $15.00, before calling Spreedly", async ({ request }) => {
    const purchase = (data: Record<string, unknown>) => request.post("/api/v1/apple-pay/purchase", { data });
    const token = "PaymentMethodToken123";

    for (const amount of [1501, 0, -100, 9.99, "1000"]) {
      const response = await purchase({ payment_method_token: token, amount });
      expect(response.status()).toBe(400);
      expect((await response.json()).error).toBe("invalid_amount");
    }
    expect((await purchase({ payment_method_token: "not a token!", amount: 100 })).status()).toBe(400);
    expect((await purchase({ payment_method_token: token, amount: 100, currency_code: "usd;" })).status()).toBe(400);
  });

  test("the US-only shipping rule flags a non-US address in the sheet without charging", async ({ page }) => {
    // Apple's sheet can't be automated, so a stand-in for SpreedlyApplePay keeps the config the page
    // builds, and the test calls the page's processPayment the way the SDK would.
    await page.route(/(localhost:5000\/index\.js|\/checkout\/sdk\/[^/]+\/index\.js)$/, route =>
      route.fulfill({
        contentType: "application/javascript",
        body: `window.SpreedlyApplePay = class {
          constructor(config) { window.lastApplePayConfig = config; }
          on() {}
          async mount() { return {}; }
          setTotal() {}
          destroy() {}
        };`,
      })
    );
    let purchases = 0;
    await page.route("**/api/v1/apple-pay/purchase", route => {
      purchases += 1;
      return route.fulfill({ json: { success: true, transaction: { succeeded: true, state: "succeeded" } } });
    });

    await page.goto(`${MONOREPO_URLS.APPLE_PAY_CHECKOUT}?sdk=hosted-fields`);
    await applePayPage.openSettingsSection(page, "charge-mode");
    await page.locator('input[name="charge-mode"][value="process-payment"]').check();
    await applePayPage.openSettingsSection(page, "us-shipping-only");
    await page.locator('input[name="us-shipping-only"]').check();
    await expect
      .poll(() => page.evaluate(() => (window as any).lastApplePayConfig?.requiredShippingContactFields))
      .toContain("postalAddress");

    const pay = (countryCode: string) =>
      page.evaluate(
        code => (window as any).lastApplePayConfig.processPayment({ token: "PaymentMethodToken123", shippingContact: { countryCode: code } }),
        countryCode
      );

    expect(await pay("GB")).toEqual({
      success: false,
      message: "We ship to the US only.",
      errors: [{ code: "addressUnserviceable", contactField: "postalAddress", message: "We ship to the US only." }],
    });
    expect(purchases).toBe(0);

    expect(await pay("US")).toEqual({ success: true });
    expect(purchases).toBe(1);
  });
});
