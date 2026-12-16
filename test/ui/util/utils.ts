import { Page } from "@playwright/test";
import { expect } from "../util/fixtures";
import { getMaskedCardNumber, ERROR_MESSAGES,  getValidYearString } from "../util/test-constants";
import { SELECTORS, TEST_DATA, LABELS, PLACEHOLDERS as TEST_PLACEHOLDERS } from "../util/test-constants";
import { ppcpPage } from "../pages/ppcpPage";

export const TEST_ID = {
    EXPRESS_CHECKOUT_SUBMIT_BUTTON: 'express-checkout-submit-btn',
}

export const PLACEHOLDERS = {
    ACH_FIRST_NAME: "Bob",
    ACH_LAST_NAME: "Smith",
    ACH_BANK_NAME: "First Bank of Elbonia",
    EXPRESS_FIRST_NAME: "Joe",
    EXPRESS_LAST_NAME: "Jones",
    EXPRESS_CARD_NUMBER: "1234 5678 9012 3456",
    EXPRESS_CVV: "123",
    RECACHE_CVV: "•••",
    EXPRESS_MONTH: "MM",
    EXPRESS_YEAR: "YYYY",
    EXPRESS_ZIP: "10001",
    EXPRESS_COUNTRY: "US",
    EXPRESS_STATE: "NY",
    EXPRESS_HOUSE_NUMBER_OR_NAME: "123",
    EXPRESS_STREET: "Main St",
    EXPRESS_STREET_LINE2: "Apt 1",
    EXPRESS_SHIPPING_HOUSE_NUMBER_OR_NAME: "123",
    EXPRESS_SHIPPING_STREET: "Main St",
    EXPRESS_SHIPPING_STREET_LINE2: "Apt 1",
  };

  export const helperFunctions = {
    fillExpressCheckoutForm: async (
        page: Page, 
        cardNumber: string,
        options?: {
            firstName?: string;
            lastName?: string;
            cvv?: string;
            expiryMonth?: string;
            expiryYear?: string;
            zip?: string;
            country?: string;
            state?: string;
            house_number_or_name?: string;
            street?: string;
            street_line2?: string;
            shipping_house_number_or_name?: string;
            shipping_street?: string;
            shipping_street_line2?: string;
        }
    ) => {
        await expect(page.locator(SELECTORS.EXPRESS_IFRAME)).toBeVisible();
        const expressCheckoutIframe = page.frameLocator(SELECTORS.EXPRESS_IFRAME);
        await expressCheckoutIframe
            .getByPlaceholder(PLACEHOLDERS.EXPRESS_CARD_NUMBER)
            .fill(cardNumber);
        if (options?.firstName) {
            await expressCheckoutIframe
                .getByPlaceholder(PLACEHOLDERS.EXPRESS_FIRST_NAME)
                .fill(options.firstName);
        }
        
        if (options?.lastName) {
            await expressCheckoutIframe
                .getByPlaceholder(PLACEHOLDERS.EXPRESS_LAST_NAME)
                .fill(options.lastName);
        }
        
        if (options?.cvv) {
            await expressCheckoutIframe
                .getByTestId('verification_value').locator('input')
                .fill(options.cvv);
        }
        
        if (options?.expiryMonth) {
            await expressCheckoutIframe
                .locator(`input[placeholder="${PLACEHOLDERS.EXPRESS_MONTH}"]`)
                .fill(options.expiryMonth);
        }
        
        if (options?.expiryYear) {
            await expressCheckoutIframe
                .locator(`input[placeholder="${PLACEHOLDERS.EXPRESS_YEAR}"]`)
                .fill(options.expiryYear);
        }
        if (options?.zip) {
            await expressCheckoutIframe
                .locator(`input[placeholder="${PLACEHOLDERS.EXPRESS_ZIP}"]`)
                .fill(options.zip);
        }
        if (options?.country) {
            await expressCheckoutIframe
                .locator(`input[placeholder="${PLACEHOLDERS.EXPRESS_COUNTRY}"]`)
                .fill(options.country);
        }
        if (options?.state) {
            await expressCheckoutIframe
                .locator(`input[placeholder="${PLACEHOLDERS.EXPRESS_STATE}"]`)
                .fill(options.state);
        }
        if (options?.house_number_or_name) {
            await expressCheckoutIframe
                .getByTestId('house_number_or_name').locator('input')
                .fill(options.house_number_or_name);
        }
        if (options?.street) {
            await expressCheckoutIframe
                .getByTestId('street').locator('input')
                .fill(options.street);
        }
        if (options?.street_line2) {
            await expressCheckoutIframe
                .getByTestId('street_line2').locator('input')
                .fill(options.street_line2);
        }
        if (options?.shipping_house_number_or_name) {
            await expressCheckoutIframe
                .getByTestId('shipping_house_number_or_name').locator('input')
                .fill(options.shipping_house_number_or_name);
        }
        if (options?.shipping_street) {
            await expressCheckoutIframe
                .getByTestId('shipping_street').locator('input')
                .fill(options.shipping_street);
        }
        if (options?.shipping_street_line2) {
            await expressCheckoutIframe
                .getByTestId('shipping_street_line2').locator('input')
                .fill(options.shipping_street_line2);
        }
    },

    getExpiredYearErrorMessage: async (page: Page) => {
        return page.frameLocator(SELECTORS.EXPRESS_IFRAME).locator(`[aria-label$="${ERROR_MESSAGES.CARD_EXPIRED}"]`);
    },

    getTokenizationFailedMessage: async (page: Page) => {
        return await page.locator(SELECTORS.tokenizationFailedMessage);
    },

    clickOnNewCardButton: async (page: Page) => {
        const newCardButton = page.locator(SELECTORS.NEW_CARD_BUTTON);
        await expect(newCardButton).toBeVisible();
        await newCardButton.click();
    },
    clickOnSavedCardButton: async (page: Page) => {
        const savedCardButton = page.locator(SELECTORS.SAVED_CARD_BUTTON);
        await expect(savedCardButton).toBeVisible();
        await savedCardButton.click();
    },
   
    clickOnExpressCheckoutSubmitButton: async (page: Page) => {
        const expressCheckoutIframe = page.frameLocator(SELECTORS.EXPRESS_IFRAME);
        const payButton = expressCheckoutIframe.getByTestId(TEST_ID.EXPRESS_CHECKOUT_SUBMIT_BUTTON);
        await expect(payButton).toBeEnabled();
        await payButton.evaluate((el: HTMLElement) => el.click());
    },

    clickOnHostedFieldsSubmitButton: async (page: Page) => {
        const submitButton = page.locator(SELECTORS.HOSTED_SUBMIT_BUTTON);
        await expect(submitButton).toBeEnabled();
        await submitButton.click();
    },

    clickOnThreeDS2PayButton: async (page: Page) => {
        const payButton = page.locator(SELECTORS.THREE_DS2_PAY_BUTTON);
        const sdkNotReadyStatus = page.getByText('SDK not ready. Please wait.');
        for (let attempt = 0; attempt < 20; attempt++) {
            await expect(payButton).toBeEnabled();
            await payButton.click();
            await page.waitForTimeout(500);
            if (!(await sdkNotReadyStatus.isVisible())) {
                return;
            }
        }
    },

    getExpressCheckoutCardNumberField: async (page: Page) => {
        return page.frameLocator(SELECTORS.EXPRESS_IFRAME).getByPlaceholder(PLACEHOLDERS.EXPRESS_CARD_NUMBER);
    },
    getExpressCheckoutCvvField: async (page: Page) => {
        return page.frameLocator(SELECTORS.EXPRESS_IFRAME).locator(`input[placeholder="${PLACEHOLDERS.EXPRESS_CVV}"]`);
    },
    getExpressCheckoutMonthField: async (page: Page) => {
        return page.frameLocator(SELECTORS.EXPRESS_IFRAME).getByPlaceholder(PLACEHOLDERS.EXPRESS_MONTH);
    },
    getExpressCheckoutYearField: async (page: Page) => {
        return page.frameLocator(SELECTORS.EXPRESS_IFRAME).getByPlaceholder(PLACEHOLDERS.EXPRESS_YEAR);
    },
    getExpressCheckoutFirstNameField: async (page: Page) => {
        return page.frameLocator(SELECTORS.EXPRESS_IFRAME).getByPlaceholder(PLACEHOLDERS.EXPRESS_FIRST_NAME);
    },
    getExpressCheckoutLastNameField: async (page: Page) => {
        return page.frameLocator(SELECTORS.EXPRESS_IFRAME).getByPlaceholder(PLACEHOLDERS.EXPRESS_LAST_NAME);
    },
    getExpressCheckoutSubmitButton: async (page: Page) => {
        return page.frameLocator(SELECTORS.EXPRESS_IFRAME).getByTestId(TEST_ID.EXPRESS_CHECKOUT_SUBMIT_BUTTON);
    },

    getHostedFieldsFirstNameField: async (page: Page) => {
        return page.getByLabel(LABELS.FIRST_NAME);
    },

    getHostedFieldsIframeFirstNameField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_FIRST_NAME_FIELD_IFRAME).getByLabel(LABELS.FIRST_NAME_CATALOGUE_FIELDS);
    },

    getHostedFieldsIframeLastNameField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_LAST_NAME_FIELD_IFRAME).getByLabel(LABELS.LAST_NAME_CATALOGUE_FIELDS);
    },

    getHostedFieldsIframeExpiryMonthField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_MONTH_FIELD_IFRAME).getByLabel(LABELS.MONTH_CATALOGUE_FIELDS);
    },

    getHostedFieldsIframeExpiryYearField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_YEAR_FIELD_IFRAME).getByLabel(LABELS.YEAR_CATALOGUE_FIELDS);
    },
    getHostedFieldsIframeTwoDigitExpiryField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_TWO_DIGIT_EXPIRY_FIELD_IFRAME).getByLabel(LABELS.TWO_DIGIT_EXPIRY_CATALOGUE_FIELDS);
    },
    getHostedFieldsIframeZipField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_ZIP_FIELD_IFRAME).getByLabel(LABELS.ZIP_CATALOGUE_FIELDS);
    },
    getHostedFieldsIframeCountryField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_COUNTRY_FIELD_IFRAME).getByLabel(LABELS.COUNTRY_CATALOGUE_FIELDS);
    },
    getHostedFieldsIframeStateField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_STATE_FIELD_IFRAME).getByLabel(LABELS.STATE_CATALOGUE_FIELDS);
    },
    getHostedFieldsIframeHouseNumberOrNameField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_HOUSE_NUMBER_OR_NAME_FIELD_IFRAME).getByLabel(LABELS.HOUSE_NUMBER_OR_NAME_CATALOGUE_FIELDS);
    },
    getHostedFieldsIframeStreetField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_STREET_FIELD_IFRAME).getByLabel(LABELS.STREET_CATALOGUE_FIELDS);
    },
    getHostedFieldsIframeStreetLine2Field: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_STREET_LINE2_FIELD_IFRAME).getByLabel(LABELS.STREET_LINE2_CATALOGUE_FIELDS);
    },
    getHostedFieldsIframeShippingHouseNumberOrNameField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_SHIPPING_HOUSE_NUMBER_OR_NAME_FIELD_IFRAME).getByLabel(LABELS.SHIPPING_HOUSE_NUMBER_OR_NAME_CATALOGUE_FIELDS);
    },
    getHostedFieldsIframeShippingStreetField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_SHIPPING_STREET_FIELD_IFRAME).getByLabel(LABELS.SHIPPING_STREET_CATALOGUE_FIELDS);
    },
    getHostedFieldsIframeShippingStreetLine2Field: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_SHIPPING_STREET_LINE2_FIELD_IFRAME).getByLabel(LABELS.SHIPPING_STREET_LINE2_CATALOGUE_FIELDS);
    },
    getHostedFieldsLastNameField: async (page: Page) => {
        return page.getByLabel(LABELS.LAST_NAME);
    },
    getHostedFieldsExpiryMonthField: async (page: Page) => {
        return page.locator(SELECTORS.EXPIRY_MONTH);
    },
    getHostedFieldsExpiryYearField: async (page: Page) => {
        return page.locator(SELECTORS.EXPIRY_YEAR);
    },
    getHostedFieldsCvvField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_CVV_IFRAME).locator('input[data-testid="hosted-cvv-field"]');
    },
    getHostedFieldsCardNumberField: async (page: Page) => {
        return page.frameLocator(SELECTORS.HOSTED_CARD_IFRAME).getByRole("textbox", { name: LABELS.CARD_NUMBER });
    },
    getHostedFieldsSubmitButton: async (page: Page) => {
        return page.locator(SELECTORS.HOSTED_SUBMIT_BUTTON);
    },

    getACHAccountNumberField: async (page: Page) => {
        return page.frameLocator(SELECTORS.ACH_ACCOUNT_IFRAME).locator(SELECTORS.ACH_ACCOUNT_HOSTED_INPUT);
    },
    getACHRoutingNumberField: async (page: Page) => {
        return page.frameLocator(SELECTORS.ACH_ROUTING_IFRAME).locator(SELECTORS.ACH_ROUTING_HOSTED_INPUT);
    },
    
    getACHFirstNameField: async (page: Page) => {
        return page.getByPlaceholder(PLACEHOLDERS.ACH_FIRST_NAME);
    },
    getACHLastNameField: async (page: Page) => {
        return page.getByPlaceholder(PLACEHOLDERS.ACH_LAST_NAME);
    },
    getACHBankNameField: async (page: Page) => {
        return page.getByPlaceholder(PLACEHOLDERS.ACH_BANK_NAME);
    },
    getExpressCheckoutACHField: async (page: Page, field: string) => {
        return page.frameLocator(SELECTORS.ACH_FORM_IFRAME).getByTestId(field).locator('input');
    },
    getExpressCheckoutACHSelect: async (page: Page, field: string) => {
        return page.frameLocator(SELECTORS.ACH_FORM_IFRAME).getByTestId(field);
    },
    getHostedFieldsTwoDigitExpiryField: async (page: Page) => {
        return page.locator(SELECTORS.TWO_DIGIT_EXPIRY);
    },

    verifyFormFieldsHostedFields: async (page: Page, cardNumber: string, options?: {
        firstName?: string;
        lastName?: string;
        cvv?: string;
        expiryMonth?: string;
        expiryYear?: string;
        twoDigitExpiry?: string;
    }) => {
        // TODO: Change to masked once implemented
        await expect(await helperFunctions.getHostedFieldsCardNumberField(page)).toHaveValue(cardNumber);
        if (options?.firstName) {
            await expect(await helperFunctions.getHostedFieldsFirstNameField(page)).toHaveValue(options?.firstName);
        }
        if (options?.lastName) {
            await expect(await helperFunctions.getHostedFieldsLastNameField(page)).toHaveValue(options?.lastName);
        }
        if (options?.expiryMonth) {
            await expect(await helperFunctions.getHostedFieldsExpiryMonthField(page)).toHaveValue(options?.expiryMonth);
        }
        if (options?.expiryYear) {
            await expect(await helperFunctions.getHostedFieldsExpiryYearField(page)).toHaveValue(options?.expiryYear);
        }
        if (options?.cvv) {
            await expect(await helperFunctions.getHostedFieldsCvvField(page)).toHaveValue(options?.cvv);
        }
        if (options?.twoDigitExpiry) {
            await expect(await helperFunctions.getHostedFieldsTwoDigitExpiryField(page)).toHaveValue(options.twoDigitExpiry);
        }
    },

    verifyFormFieldsHostedFieldsWithCatalogueFields: async (page: Page, cardNumber: string, options?: {
        firstName?: string;
        lastName?: string;
        cvv?: string;
        expiryMonth?: string;
        expiryYear?: string;
        twoDigitExpiry?: string;
    }) => {
        await expect(await helperFunctions.getHostedFieldsCardNumberField(page)).toHaveValue(cardNumber);
        if (options?.firstName) {
            await expect(await helperFunctions.getHostedFieldsIframeFirstNameField(page)).toHaveValue(options.firstName);
        }
        if (options?.lastName) {
            await expect(await helperFunctions.getHostedFieldsIframeLastNameField(page)).toHaveValue(options.lastName);
        }
        if (options?.expiryMonth) {
            await expect(await helperFunctions.getHostedFieldsIframeExpiryMonthField(page)).toHaveValue(options.expiryMonth);
        }
        if (options?.expiryYear) {
            await expect(await helperFunctions.getHostedFieldsIframeExpiryYearField(page)).toHaveValue(options.expiryYear);
        }
        if (options?.cvv) {
            await expect(await helperFunctions.getHostedFieldsCvvField(page)).toHaveValue(options.cvv);
        }
        if (options?.twoDigitExpiry) {
            await expect(await helperFunctions.getHostedFieldsIframeTwoDigitExpiryField(page)).toHaveValue(options.twoDigitExpiry);
        }
    },

    verifyFormFieldsExpressCheckout: async (page: Page, cardNumber: string,
        options?: {
            firstName?: string;
            lastName?: string;
            cvv?: string;
            expiryMonth?: string;
            expiryYear?: string;
        }) => {
        
        await expect(await helperFunctions.getExpressCheckoutCardNumberField(page)).toHaveValue(getMaskedCardNumber(cardNumber));
        if (options?.firstName) {
            await expect(await helperFunctions.getExpressCheckoutFirstNameField(page)).toHaveValue(options?.firstName);
        }
        if (options?.lastName) {
            await expect(await helperFunctions.getExpressCheckoutLastNameField(page)).toHaveValue(options?.lastName);
        }
        if (options?.cvv) {
            await expect(await helperFunctions.getExpressCheckoutCvvField(page)).toHaveValue(options?.cvv);
        }
        if (options?.expiryMonth) {
            await expect(await helperFunctions.getExpressCheckoutMonthField(page)).toHaveValue(options?.expiryMonth);
        }
        if (options?.expiryYear) {
            await expect(await helperFunctions.getExpressCheckoutYearField(page)).toHaveValue(options?.expiryYear);
        }
    },

    fillHostedFieldsForm: async (page: Page, cardNumber: string, options?: {
        firstName?: string;
        lastName?: string;
        cvv?: string;
        expiryMonth?: string;
        expiryYear?: string;
        twoDigitExpiry?: string;
    }) => {
    const firstNameField = await helperFunctions.getHostedFieldsFirstNameField(page);
    const lastNameField = await helperFunctions.getHostedFieldsLastNameField(page);
    const expiryMonthField = await helperFunctions.getHostedFieldsExpiryMonthField(page);
    const expiryYearField = await helperFunctions.getHostedFieldsExpiryYearField(page);
    const cardNumberField = await helperFunctions.getHostedFieldsCardNumberField(page);
    const cvvField = await helperFunctions.getHostedFieldsCvvField(page);
    const twoDigitExpiryField = await helperFunctions.getHostedFieldsTwoDigitExpiryField(page);
    await cardNumberField.type(cardNumber, { delay: 50 });
    if (options?.firstName) {
        await firstNameField.fill(options.firstName);
    }
    if (options?.lastName) {
        await lastNameField.fill(options.lastName);
    }
    if (options?.expiryMonth) {
        await expiryMonthField.fill(options.expiryMonth);
    }
    if (options?.expiryYear) {
        await expiryYearField.fill(options.expiryYear);
    }
    if (options?.cvv) {
        await cvvField.fill(options.cvv);
    }
    if (options?.twoDigitExpiry) {
        await twoDigitExpiryField.fill(options.twoDigitExpiry);
    }
    },

    fillHostedFieldsFormWithCatalogueFields: async (page: Page, cardNumber: string, options?: {
        firstName?: string;
        lastName?: string;
        cvv?: string;
        expiryMonth?: string;
        expiryYear?: string;
        twoDigitExpiry?: string;
        zip?: string;
        country?: string;
        state?: string;
        house_number_or_name?: string;
        street?: string;
        street_line2?: string;
        shipping_house_number_or_name?: string;
        shipping_street?: string;
        shipping_street_line2?: string;
    }) => {
    const firstNameField = await helperFunctions.getHostedFieldsIframeFirstNameField(page);
    const lastNameField = await helperFunctions.getHostedFieldsIframeLastNameField(page);
    const expiryMonthField = await helperFunctions.getHostedFieldsIframeExpiryMonthField(page);
    const expiryYearField = await helperFunctions.getHostedFieldsIframeExpiryYearField(page);
    const cardNumberField = await helperFunctions.getHostedFieldsCardNumberField(page);
    const cvvField = await helperFunctions.getHostedFieldsCvvField(page);
    const twoDigitExpiryField = await helperFunctions.getHostedFieldsIframeTwoDigitExpiryField(page);
    const zipField = await helperFunctions.getHostedFieldsIframeZipField(page);
    const countryField = await helperFunctions.getHostedFieldsIframeCountryField(page);
    const stateField = await helperFunctions.getHostedFieldsIframeStateField(page);
    const houseNumberOrNameField = await helperFunctions.getHostedFieldsIframeHouseNumberOrNameField(page);
    const streetField = await helperFunctions.getHostedFieldsIframeStreetField(page);
    const streetLine2Field = await helperFunctions.getHostedFieldsIframeStreetLine2Field(page);
    const shippingHouseNumberOrNameField = await helperFunctions.getHostedFieldsIframeShippingHouseNumberOrNameField(page);
    const shippingStreetField = await helperFunctions.getHostedFieldsIframeShippingStreetField(page);
    const shippingStreetLine2Field = await helperFunctions.getHostedFieldsIframeShippingStreetLine2Field(page);
    await cardNumberField.type(cardNumber, { delay: 50 });
    if (options?.firstName) {
        await firstNameField.fill(options.firstName);
    }
    if (options?.lastName) {
        await lastNameField.fill(options.lastName);
    }
    if (options?.expiryMonth) {
        await expiryMonthField.fill(options.expiryMonth);
    }
    if (options?.expiryYear) {
        await expiryYearField.fill(options.expiryYear);
    }
    if (options?.cvv) {
        await cvvField.fill(options.cvv);
    }
    if (options?.twoDigitExpiry) {
        await twoDigitExpiryField.fill(options.twoDigitExpiry);
    }
    if (options?.zip) {
        await zipField.fill(options.zip);
    }
    if (options?.country) {
        await countryField.fill(options.country);
    }
    if (options?.state) {
        await stateField.fill(options.state);
    }
    if (options?.house_number_or_name) {
        await houseNumberOrNameField.fill(options.house_number_or_name);
    }
    if (options?.street) {
        await streetField.fill(options.street);
    }
    if (options?.street_line2) {
        await streetLine2Field.fill(options.street_line2);
    }
    if (options?.shipping_house_number_or_name) {
        await shippingHouseNumberOrNameField.fill(options.shipping_house_number_or_name);
    }
    if (options?.shipping_street) {
        await shippingStreetField.fill(options.shipping_street);
    }
    if (options?.shipping_street_line2) {
        await shippingStreetLine2Field.fill(options.shipping_street_line2);
    }
    },
    


    formatExpiryYear: (year: string, month: string) => {
        return `${month}/${year.slice(-2)}`;
    },

    verifyResultCard: async (page: Page, cardFirstSixDigits: string, cardLastFourDigits: string, storageState: string, options?: {
        expiryDate?: { year: string, month: string };
    }) => {
        await expect(page.locator('.result-card')).toBeVisible();
         const firstSixValue = page.locator('.result-label:has-text("First Six")')
        .locator('+ .result-value');
        await expect(firstSixValue).toHaveText(cardFirstSixDigits);
         const storageStateValue = page.locator('.result-label:has-text("Storage State")')
        .locator('+ .result-value');
        await expect(storageStateValue).toHaveText(storageState);
        const lastFourValue = page.locator('.result-label:has-text("Last Four")')
        .locator('+ .result-value');
        await expect(lastFourValue).toHaveText(cardLastFourDigits); 
        if (options?.expiryDate?.year && options?.expiryDate?.month) {
            const expiryValue = page.locator('.result-label:has-text("Expiry")')
                .locator('+ .result-value');
            await expect(expiryValue).toHaveText(
                helperFunctions.formatExpiryYear(options.expiryDate.year, options.expiryDate.month)
            );
        }
    },

    verifyRequestPayloadData: async (apiRequestPayload: any, firstName: string, lastName: string, cardNumber: string, cvv: string, month: string, year: string) => {
     const { firstNameInRequest, lastNameInRequest, cardNumberInRequest, cvvInRequest, monthInRequest, yearInRequest } = helperFunctions.requestPayloadData(apiRequestPayload);
      await expect(firstNameInRequest).toBe(firstName);
      await expect(lastNameInRequest).toBe(lastName);
      await expect(cardNumberInRequest).toBe(cardNumber);
      await expect(cvvInRequest).toBe(cvv);
      await expect(monthInRequest).toBe(month);
      await expect(yearInRequest).toBe(year); 

      },

    async tokenGenerationScenarioToHave(page: Page, apiResponse: any) {
        expect(apiResponse).toHaveProperty('transaction');
        const paymentMethod = apiResponse.transaction.payment_method;
            expect(apiResponse.transaction).toHaveProperty('token');
            expect(apiResponse.transaction).toHaveProperty('succeeded');
            expect(apiResponse.transaction).toHaveProperty('state');
            expect(apiResponse.transaction).toHaveProperty('message');
            expect(apiResponse.transaction).toHaveProperty('transaction_type');
            expect(apiResponse.transaction).toHaveProperty('payment_method');
            expect(paymentMethod).toHaveProperty('token');
            expect(paymentMethod).toHaveProperty('last_four_digits');
            expect(paymentMethod).toHaveProperty('first_six_digits');
            expect(paymentMethod).toHaveProperty('card_type');
            expect(paymentMethod).toHaveProperty('first_name');
            expect(paymentMethod).toHaveProperty('last_name');
            expect(paymentMethod).toHaveProperty('month');
            expect(paymentMethod).toHaveProperty('year');
            expect(paymentMethod).toHaveProperty('test');
            expect(paymentMethod).toHaveProperty('payment_method_type');
            expect(paymentMethod).toHaveProperty('storage_state');
            expect(paymentMethod).toHaveProperty('eligible_for_card_updater');
            expect(paymentMethod).toHaveProperty('issuer_identification_number');
            expect(paymentMethod).toHaveProperty('managed');
            expect(paymentMethod).toHaveProperty('fingerprint');
            expect(paymentMethod).toHaveProperty('verification_value');
            expect(paymentMethod).toHaveProperty('number');
            expect(paymentMethod).toHaveProperty('created_at');
            expect(paymentMethod).toHaveProperty('updated_at');
            expect(paymentMethod.bin_metadata).toHaveProperty('card_brand');
            expect(paymentMethod.bin_metadata).toHaveProperty('issuing_bank');
            expect(paymentMethod.bin_metadata).toHaveProperty('card_type');
            expect(paymentMethod.bin_metadata.card_brand).toBe('VISA');
        return paymentMethod;
      },

      requestPayloadData: (apiRequestPayload: any) => {
        const firstNameInRequest = apiRequestPayload.payment_method.credit_card.first_name;
        const lastNameInRequest = apiRequestPayload.payment_method.credit_card.last_name;
        const cardNumberInRequest = apiRequestPayload.payment_method.credit_card.number;
        const cvvInRequest = apiRequestPayload.payment_method.credit_card.verification_value;
        const monthInRequest = apiRequestPayload.payment_method.credit_card.month;
        const yearInRequest = apiRequestPayload.payment_method.credit_card.year;
        return { firstNameInRequest, lastNameInRequest, cardNumberInRequest, cvvInRequest, monthInRequest, yearInRequest };
      },

      verifyApiResponse: async (page: Page, apiResponse: any,succeeded: boolean,state: string, message: string, transactionType: string, lastFourDigits: string, firstSixDigits: string, cardType: string, firstName: string, lastName: string, month: number, year: number, paymentMethodType: string, issuerIdentificationNumber: string, eligibleForCardUpdater: boolean, managed: boolean, number: string) => {
        const paymentMethod = await helperFunctions.tokenGenerationScenarioToHave(page, apiResponse);
        expect(apiResponse.transaction.succeeded).toBe(succeeded);
        expect(apiResponse.transaction.state).toBe(state);
        expect(apiResponse.transaction.message).toMatch(message);
        expect(apiResponse.transaction.transaction_type).toBe(transactionType);
        expect(paymentMethod.last_four_digits).toBe(lastFourDigits);
        expect(paymentMethod.first_six_digits).toBe(firstSixDigits);
        expect(paymentMethod.card_type).toBe(cardType);
        expect(paymentMethod.first_name).toBe(firstName);
        expect(paymentMethod.last_name).toBe(lastName);
        expect(paymentMethod.month).toBe(month);
        expect(paymentMethod.year).toBe(year);
        expect(paymentMethod.payment_method_type).toBe(paymentMethodType);
        expect(paymentMethod.issuer_identification_number).toBe(issuerIdentificationNumber);
        expect(paymentMethod.eligible_for_card_updater).toBe(eligibleForCardUpdater);
        expect(paymentMethod.managed).toBe(managed);
        expect(paymentMethod.number).toMatch(new RegExp(`XXXX-XXXX-XXXX-${number.slice(-4)}`));
      },

      fillACHFieldsForm: async (page: Page, options?: {
        accountNumber?: string;
        routingNumber?: string;
        firstName?: string;
        lastName?: string;
        bankName?: string;
      }) => {
        const accountNumberField = await helperFunctions.getACHAccountNumberField(page);
        const routingNumberField = await helperFunctions.getACHRoutingNumberField(page);
        const firstNameField = await helperFunctions.getACHFirstNameField(page);
        const lastNameField = await helperFunctions.getACHLastNameField(page);
        const bankNameField = await helperFunctions.getACHBankNameField(page);
      if (options?.accountNumber) {
        await accountNumberField.fill(options.accountNumber);
      }
      if (options?.routingNumber) {
        await routingNumberField.fill(options.routingNumber);
      }
      if (options?.firstName) {
        await firstNameField.fill(options.firstName);
      }
      if (options?.lastName) {
        await lastNameField.fill(options.lastName);
      }
      if (options?.bankName) {
        await bankNameField.fill(options.bankName);
      }
    },

    fillExpressCheckoutACHForm: async (page: Page, options?: {
      fullName?: string;
      bankName?: string;
      routingNumber?: string;
      accountNumber?: string;
      accountType?: string;
      accountHolderType?: string;
      email?: string;
      phoneNumber?: string;
      address1?: string;
      address2?: string;
      city?: string;
      state?: string;
      zip?: string;
      country?: string;
    }) => {
      const contactFields = [
        options?.email && 'email',
        options?.phoneNumber && 'phone_number',
        options?.address1 && 'address1',
        options?.address2 && 'address2',
        options?.city && 'city',
        options?.state && 'state',
        options?.zip && 'zip',
        options?.country && 'country',
      ].filter((field): field is string => Boolean(field));

      const lastContactField = contactFields[contactFields.length - 1];
      if (lastContactField) {
        await page.evaluate(fields => {
          fields.forEach(field => {
            const select = document.getElementById(`config-field-${field}`) as HTMLSelectElement | null;
            if (select) select.value = 'optional';
          });
          document
            .getElementById(`config-field-${fields[fields.length - 1]}`)
            ?.dispatchEvent(new Event('change', { bubbles: true }));
        }, contactFields);
        await expect(
          page.frameLocator(SELECTORS.ACH_FORM_IFRAME).getByTestId(lastContactField)
        ).toBeVisible({ timeout: 20000 });
      }

      const fullNameField = await helperFunctions.getExpressCheckoutACHField(page, 'full_name');
      const bankNameField = await helperFunctions.getExpressCheckoutACHField(page, 'bank_name');
      const routingNumberField = await helperFunctions.getExpressCheckoutACHField(page, 'bank_routing_number');
      const accountNumberField = await helperFunctions.getExpressCheckoutACHField(page, 'bank_account_number');
      const emailField = await helperFunctions.getExpressCheckoutACHField(page, 'email');
      const phoneNumberField = await helperFunctions.getExpressCheckoutACHField(page, 'phone_number');
      const address1Field = await helperFunctions.getExpressCheckoutACHField(page, 'address1');
      const address2Field = await helperFunctions.getExpressCheckoutACHField(page, 'address2');
      const cityField = await helperFunctions.getExpressCheckoutACHField(page, 'city');
      const stateField = await helperFunctions.getExpressCheckoutACHField(page, 'state');
      const zipField = await helperFunctions.getExpressCheckoutACHField(page, 'zip');
      const countryField = await helperFunctions.getExpressCheckoutACHField(page, 'country');
      const accountTypeField = await helperFunctions.getExpressCheckoutACHSelect(page, 'bank_account_type');
      const accountHolderTypeField = await helperFunctions.getExpressCheckoutACHSelect(page, 'bank_account_holder_type');
      const selectLabels: Record<string, string> = {
        checking: 'Checking',
        savings: 'Savings',
        personal: 'Personal',
        business: 'Business',
      };
      const choose = async (field: Awaited<ReturnType<typeof helperFunctions.getExpressCheckoutACHSelect>>, value: string) => {
        const label = selectLabels[value] || value;
        await field.click();
        await page
          .frameLocator(SELECTORS.ACH_FORM_IFRAME)
          .getByRole('option', { name: label, exact: true })
          .evaluate((element: HTMLElement) => element.click());
      };

      if (options?.fullName) {
        await fullNameField.fill(options.fullName);
      }
      if (options?.bankName) {
        await bankNameField.fill(options.bankName);
      }
      if (options?.routingNumber) {
        await routingNumberField.fill(options.routingNumber);
      }
      if (options?.accountNumber) {
        await accountNumberField.fill(options.accountNumber);
      }
      if (options?.accountType) {
        await choose(accountTypeField, options.accountType);
      }
      if (options?.accountHolderType) {
        await choose(accountHolderTypeField, options.accountHolderType);
      }
      if (options?.email) {
        await emailField.fill(options.email);
      }
      if (options?.phoneNumber) {
        await phoneNumberField.fill(options.phoneNumber);
      }
      if (options?.address1) {
        await address1Field.fill(options.address1);
      }
      if (options?.address2) {
        await address2Field.fill(options.address2);
      }
      if (options?.city) {
        await cityField.fill(options.city);
      }
      if (options?.state) {
        await stateField.fill(options.state);
      }
      if (options?.zip) {
        await zipField.fill(options.zip);
      }
      if (options?.country) {
        await countryField.fill(options.country);
      }
    },

    waitForResultCardToBeVisible: async (page: Page) => {
        await expect(page.locator('.result-card')).toBeVisible({ timeout: 10000 });
    },

    clickOnValidateButton: async (page: Page) => {
        const validateButton = page.getByText(SELECTORS.VALIDATE_BUTTON);
        await expect(validateButton).toBeEnabled();
        await validateButton.click();
    },
        

    waitForPaypalPopupToBeVisible: async (
        page: Page,
        clickButton: (page: Page) => Promise<void>
    ) => {
        const [popup] = await Promise.all([
            page.waitForEvent('popup'),
            clickButton(page)
        ]);
    
        await popup.waitForLoadState();
        return popup;
    },

    loginToPaypal: async (page: Page, email: string, password: string) => {
        await page.getByPlaceholder(TEST_PLACEHOLDERS.PAYPAL_EMAIL).fill(email);
        const nextButton = page.locator(SELECTORS.PAYPAL_NEXT_BUTTON);
        if (await nextButton.isVisible()) {
            await nextButton.click();
        }
        await page.getByPlaceholder(TEST_PLACEHOLDERS.PAYPAL_PASSWORD).fill(password);
        const paypalPasswordSubmit = page.getByRole('button').getByText(SELECTORS.PAYPAL_PASSWORD_SUBMIT_BUTTON);
        await expect(paypalPasswordSubmit).toBeEnabled();
        await paypalPasswordSubmit.click();
    },

    clickOnPaypalPayNowButton: async (page: Page) => {
        const payNowButton = page.getByTestId('one-time-cta');
        await expect(payNowButton).toBeEnabled();
        await payNowButton.click();
    },
}

