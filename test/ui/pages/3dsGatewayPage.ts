import { expect, Page } from "@playwright/test";
import { SELECTORS } from "../util/test-constants";

export const threeDSGatewayPage = {

    selectTheTransactionAmount: async (page: Page, amount: string) => {
        const amountInput = page.locator(`input[value="${amount}"]`);
        await expect(amountInput).toBeVisible();
        await amountInput.click();
    },

    waitForAcsChallengeForm: async (page: Page) => {
        await page.locator(SELECTORS.THREE_DS_GATEWAY_SPECIFIC_ACS_SIMULATOR_IFRAME).waitFor({ state: 'visible' });
    },

    clickOnAllowButton: async (page: Page) => {
        const challengeFrame = page.frameLocator(SELECTORS.THREE_DS_GATEWAY_SPECIFIC_ACS_SIMULATOR_IFRAME);
        const allowButton = challengeFrame.locator(SELECTORS.THREE_DS_GATEWAY_SPECIFIC_ACS_SIMULATOR_ALLOW_BUTTON);
        await expect(allowButton).toBeVisible({ timeout: 15000 });
        await expect(allowButton).toBeEnabled();
        await allowButton.evaluate((el: HTMLElement) => el.click());
    },

    clickOnDenyButton: async (page: Page) => {
        const challengeFrame = page.frameLocator(SELECTORS.THREE_DS_GATEWAY_SPECIFIC_ACS_SIMULATOR_IFRAME);
        const denyButton = challengeFrame.locator(SELECTORS.THREE_DS_GATEWAY_SPECIFIC_ACS_SIMULATOR_DENY_BUTTON);
        await expect(denyButton).toBeVisible({ timeout: 15000 });
        await expect(denyButton).toBeEnabled();
        await denyButton.evaluate((el: HTMLElement) => el.click());
    },

};