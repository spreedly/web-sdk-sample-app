export const URLS = {
  BASE: "/"
} as const;

export const API_ENDPOINTS = {
  AUTH_PARAMS: "/api/v1/auth/params",
} as const;

export const SELECTORS = {
  // Checkboxes
  //ALLOW_BLANK_NAME: "#allow_blank_name",
  ALLOW_BLANK_NAME: "allow-blank-name",
  //TWO_DIGIT_EXPIRY: "#two_digit_expiry",
  TWO_DIGIT_EXPIRY: "#expiry_date",
  //ALLOW_EXPIRED_DATE: "#allow_expired_date",
  ALLOW_EXPIRED_DATE: "allow-expired-date",
  //OPEN_IN_EMBEDDED_MODE: "#open_in_embedded_mode",
  OPEN_IN_EMBEDDED_MODE: "open-in-embedded-mode",
  RETAIN_PAYMENT_OPTION: "retain-payment-method",
  SAVE_PAYMENT_METHOD_OPTION: "[data-testid='save-card-checkbox'] input",
  // Buttons
  EXPRESS_BUTTON: "btn-express",
  HOSTED_FIELDS_BUTTON: "btn-hosted-fields",
  RESTART_BUTTON: "btn-restart",

  // Express Checkout (inside iframe)
  EXPRESS_IFRAME: "iframe[title='Spreedly Secure Payment Form']",
  EMBEDDED_IFRAME_CONTAINER: "#checkout-plugin-container iframe.checkout-plugin",
  RECACHE_IFRAME: ".checkout-plugin-recache",
  // EXPRESS_PAY_BUTTON: 'button:has-text("Pay")',
  EXPIRY_MM_YY: 'input[placeholder="MM/YY"]',
  CLOSE_PAYMENT_FORM: 'button[aria-label="Close payment form"]',
  EXPRESS_SUBMIT_BUTTON: 'express-checkout-submit-btn',

  // Hosted Fields
  HOSTED_SUBMIT_BUTTON: "#submit-btn",
  HOSTED_CARD_IFRAME: 'iframe[src*="numberField.html"]',
  HOSTED_CVV_IFRAME: 'iframe[src*="cvvField.html"]',
  //HOSTED_CARD_INPUT: "#spreedly-hosted-number-input",
  //HOSTED_CVV_INPUT: "#spreedly-hosted-cvv-input",
  HOSTED_NUMBER_FIELD: "#spreedly-hosted-number-input",
  HOSTED_CVV_FIELD: "#spreedly-hosted-cvv-input",
  HOSTED_SHIPPING_ADDRESS_FIELD: "input-shipping-address",
  // Catalogue fields share formField.html; title is unique per type.
  HOSTED_FIRST_NAME_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-first_name"]',
  HOSTED_LAST_NAME_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-last_name"]',
  HOSTED_MONTH_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-month"]',
  HOSTED_YEAR_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-year"]',
  HOSTED_TWO_DIGIT_EXPIRY_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-expiry"]',
  HOSTED_CARD_EXPIRY_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-card-expiry"]',
  HOSTED_ZIP_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-zip"]',
  HOSTED_COUNTRY_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-country"]',
  HOSTED_STATE_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-state"]',
  // Form Fields(hosted fields data-testid)
  EXPIRY_MONTH: "#expiry_month, #month",
  EXPIRY_YEAR: "#expiry_year, #year",

  EXPIRY_FIELDS: ".expiry-fields",
  EXPIRY_SINGLE: "#expiry-single",

  // Messages
  TOKEN_CONTAINER: "#token-container",
  TOKEN_CONTAINER_MESSAGE: "#token-container-message",
  CARD_EXPIRED_ERROR: "#expiry-error",
  EXPIRY_YEAR_ERROR: "#expiry-year-error",
  EXPIRY_MONTH_ERROR: "#expiry-month-error",
  tokenizationFailedMessage: '#status-message',
  TOKENIZATION_FAILED_MESSAGE_SELECTOR: '#status-message.status-message.visible.error',


  BIN_CARD_LABEL:".MuiChip-label",
  SAVE_CARD_CONTENT:".saved-card-content",
  USE_CARD_BUTTON:".saved-card-use-button",
  SAVED_CARD_CHECKMARK:".saved-card-checkmark",
  RECACHE_TILE:"#payment-form-title",
  THREE_DS_BUTTON: "[data-flow='purchase-with-3ds']",
  EXPRESS_CHECKOUT_BUTTON: '.sdk-option-title:has-text("Express Checkout")',
  TOKENIZE_BUTTON: '[data-flow="tokenize"]',
  ADD_PRODUCT: '.product-card[data-product-id="prod_1"] .quantity-btn.increase-qty',
  NEW_CARD_BUTTON: '[data-tab="new"]',
  SAVED_CARD_BUTTON: '[data-tab="saved"]',
  THREE_DS2_PAY_BUTTON: ".btn-text",
  THREE_DS2_AUTHENTICATING_TEXT: '.btn-text:has-text("Authenticating...")',
  THREE_DS2_BUTTON_TEXT: '.btn-text',
  THREE_DS_GATEWAY_SPECIFIC_ACS_SIMULATOR_IFRAME: 'iframe.challenge-iframe',
  THREE_DS_GATEWAY_SPECIFIC_BUTTON: '[data-flow="purchase-with-3ds-gateway-specific"]',
  THREE_DS_GATEWAY_SPECIFIC_ACS_SIMULATOR_FORM: 'h2:has-text("Spreedly ACS Simulator")',
  THREE_DS_GATEWAY_SPECIFIC_ACS_SIMULATOR_ALLOW_BUTTON: 'input[value="Allow"]',
  THREE_DS_GATEWAY_SPECIFIC_ACS_SIMULATOR_DENY_BUTTON: 'input[value="Deny"]',
  STRIPE_APM_FRAME_LOCATOR: '.__PrivateStripeElement iframe',
  OFFSITE_PAYMENTS_BUTTON: '[data-flow="offsite-payments"]',
  AFTERPAY_BUTTON: '[data-flow="afterpay"]',
  AFTERPAY_STATUS_MESSAGE: '#spreedly-afterpay-status',
  AFTERPAY_SDK_BUTTON: '#spreedly-afterpay-button button[data-spreedly-afterpay-button]',
  AFTERPAY_MESSAGING: '#spreedly-afterpay-messaging',
  AFTERPAY_PLACEMENT: '#spreedly-afterpay-messaging square-placement',
  AFTERPAY_DEFAULT_MESSAGE: '#spreedly-afterpay-messaging [data-spreedly-afterpay-default-message]',
  AFTERPAY_PAYMENT_SECTION: '#payment-section',
  AFTERPAY_BUTTON_TYPE_SELECT: '#spreedly-afterpay-button-type',
  AFTERPAY_BUTTON_COLOR_SELECT: '#spreedly-afterpay-button-color',
  AFTERPAY_FULL_NAME_INPUT: '#full-name-input',
  AFTERPAY_EMAIL_INPUT: '#email-input',
  AFTERPAY_AMOUNT_INPUT: '#amount-input',
  REDIRECT_NEW_PAYMENT_LINK: '#new-payment-link',
  REDIRECT_CAPTURE_BUTTON: '#capture-btn',
  REDIRECT_MESSAGE: '#redirect-message',
  REDIRECT_ERROR_MESSAGE: '#error-message',
  REDIRECT_DETAILS: '#details-content',
  PAYPAL_BUTTON: '.payment-method-name:has-text("PayPal")',
  STRIPE_APM_BUTTON: '.payment-method-name:has-text("Stripe APM")',
  STRIPE_APM_ADDRESS_FIELD: '#payment-addressLine1Input',
  STRIPE_APM_CITY_FIELD: '#payment-localityInput',
  STRIPE_APM_ZIP_FIELD: '#payment-postalCodeInput',
  STRIPE_APM_COUNTRY_SELECTOR: '#payment-countryInput',
  STRIPE_APM_COUNTRY_STATE_FIELD: '#payment-administrativeAreaInput',
  STRIPE_APM_BANK_FIELD: '#payment-bankInput',
  AUTHORIZE_BUTTON: 'a[data-testid="authorize-test-payment-button"]',
  DENY_BUTTON: 'a[data-testid="fail-test-payment-button"]',
  REDIRECT_TITLE: '#redirect-title',
  ADDITIONAL_PAYMENT_METHOD_DROP_DOWN: '.p-AdditionalPaymentMethods-menu',
  STRIPE_APM_EMAIL_FIELD: '#payment-emailInput',
  EBANX_PAYMENT_METHOD_DROP_DOWN: '#payment-method-select',
  EBANX_OXXO_REDIRECT_PAGE_IMAGE: '.oxxo-logo-img',
  EBANX_BOLETO_BANCARIO_REDIRECT_PAGE_IMAGE: 'img[src*="logo_ebanx"]',
  EBANX_PIX_REDIRECT_PAGE_IMAGE: 'img.voucher-header__logo[alt="Pix"]',
  EBANX_PIX_REDIRECT_QR_CODE_IMAGE: 'img.qrc-code-img[alt="QR Code"]',
  EBANX_NUPAY_REDIRECT_PAGE_IMAGE: 'p.nupay img[alt="NuPay"]',
  NUPAY_TEST_ENVIRONMENT_SIMULATOR: 'h2:has-text("Test Environment Simulator")',
  NUPAY_AUTHORIZE_YES_BUTTON: 'a:has-text("Authorized = YES")',
  NUPAY_AUTHORIZE_NO_BUTTON: 'a:has-text("Authorized = NO")',
  NUPAY_AUTHORIZE_PENDING_BUTTON: 'a:has-text("Leave Pending")',
  PARITY_OPTION_CARD_UPDATER: '#config-eligible-for-card-updater',
  PARITY_OPTION_IS_LOADED_RESULT: '#hf-demo-is-loaded-result',
  ACH_PAYMENTS_BUTTON: '[data-flow="ach-payments"]',
  ACH_ACCOUNT_NUMBER_INPUT: '#ach-account',
  ACH_ROUTING_NUMBER_INPUT: '#ach-routing',
  ACH_ERROR_MESSAGE: '.status-message.visible',
  ACH_ROUTING_PLACEHOLDER_INPUT: '#hf-routing-placeholder',
  ACH_ACCOUNT_PLACEHOLDER_INPUT: '#hf-account-placeholder',
  ACH_CUSTOM_FIELD_STYLES: '#hf-custom-styles',
  ACH_MASK_ACCOUNT_CHECKBOX: '#hf-masked',
  ACH_ROUTING_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-ach-routing"]',
  ACH_ACCOUNT_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-ach-account"]',
  ACH_ROUTING_HOSTED_INPUT: '[data-testid="ach-routing-field"]',
  ACH_ACCOUNT_HOSTED_INPUT: '[data-testid="ach-account-field"]',
  ACH_FORM_IFRAME: 'iframe[title="Spreedly Secure Bank Account Form"]',
  ACH_FORM_SUBMIT: '[data-testid="ach-form-submit-btn"]',
  STRIPE_RADAR_BUTTON: '[data-flow="stripe-radar"]',
  CASH_APP_PAY_BUTTON: '[data-flow="cash-app-pay"]',
  CASH_APP_PAY_WORKSPACE: '#cap-workspace',
  CASH_APP_PAY_ERROR_STATE: '#error-state',
  CASH_APP_PAY_STUB_BUTTON: '#stub-cash-app-button',
  CASH_APP_PAY_PRODUCT_ADD: '.product-card [data-delta="1"]',
  CASH_APP_PAY_PROCEED: '#proceed',
  CASH_APP_PAY_CART_TOTAL: '#cart-total',
  CASH_APP_PAY_EMPTY_CART: '#empty-cart-state',
  CASH_APP_PAY_REFERENCE: '#cap-reference',
  CASH_APP_PAY_AMOUNT: '#cap-amount',
  CASH_APP_PAY_EMAIL: '#cap-email',
  CASH_APP_PAY_FULL_NAME: '#cap-full-name',
  CASH_APP_PAY_FIRST_NAME: '#cap-first-name',
  CASH_APP_PAY_LAST_NAME: '#cap-last-name',
  CASH_APP_PAY_PHONE_NUMBER: '#cap-phone-number',
  CASH_APP_PAY_SHIPPING_GROUP: '#cap-shipping-group > summary',
  CASH_APP_PAY_SHIPPING_ZIP: '#cap-shipping-zip',
  CASH_APP_PAY_METADATA_GROUP: '#cap-metadata-group > summary',
  CASH_APP_PAY_METADATA_KEY: '#cap-metadata-rows .cap-metadata-key',
  CASH_APP_PAY_METADATA_VALUE: '#cap-metadata-rows .cap-metadata-value',
  CASH_APP_PAY_PAYMENT_METHOD_PREVIEW: '#cap-payment-method-preview',
  CASH_APP_PAY_TOKENIZE_BUTTON: '#cap-tokenize-btn',
  CASH_APP_PAY_RESULT_TOKEN: '#result-token',
  CASH_APP_PAY_RESULT_GRANT: '#result-grant',
  CASH_APP_PAY_RESULT_CASHTAG: '#result-cashtag',
  CASH_APP_PAY_RESULT_TRANSACTION: '#result-transaction',
  CASH_APP_PAY_PURCHASE_BUTTON: '#cap-purchase-btn',
  CASH_APP_PAY_RESTART_BUTTON: '#cap-restart-btn',
  CASH_APP_PAY_NEW_CHECKOUT_BUTTON: '#cap-new-checkout-btn',
  CASH_APP_PAY_COUNTRY: '#cap-country',
  CASH_APP_PAY_BILLING_GROUP: '#cap-billing-group > summary',
  CASH_APP_PAY_STATUS: '#status-message',
  CASH_APP_PAY_BTN_LABEL: '#cap-btn-label',
  CASH_APP_PAY_BTN_THEME: '#cap-btn-theme',
  CASH_APP_PAY_BTN_SHAPE: '#cap-btn-shape',
  CASH_APP_PAY_BTN_SIZE: '#cap-btn-size',
  CASH_APP_PAY_BTN_WIDTH: '#cap-btn-width',
  CASH_APP_PAY_BTN_ENVIRONMENT: '#cap-workspace input[value="sandbox"][disabled]',
  CASH_APP_PAY_RENDERED_BUTTON: '[data-testid="cap-btn"]',
  STRIPE_RADAR_PAY_BUTTON: '#pay-btn',
  HOSTED_CATALOGUE_FIELDS_DROPDOWN: 'Hosted catalogue fields',
  HOSTED_CATALOGUE_FIELDS_DROPDOWN_EXPRESS_CHECKOUT: 'Extra fields in Express Checkout',
  TOKENIZE_WITH_SDK_BUTTON: '[data-flow="tokenize-catalogue"]',
  CUSTOM_FIELD_VALIDATOR_DROPDOWN: 'Custom field validators',
  VALIDATE_BUTTON: 'Validate',
  CUSTOM_FIELD_VALIDATOR_ZIP_FORMAT: 'cv-zip-format',
  CUSTOM_CROSS_FIELD_VALIDATION: 'cv-state-country',
  CONDITIONAL_REQUIREMENT_ON_ZIP_VALIDATION: 'cv-conditional-zip',
  DESTROY_SDK_BUTTON: 'Destroy SDK',
  HOSTED_HOUSE_NUMBER_OR_NAME_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-house_number_or_name"]',
  HOSTED_STREET_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-street"]',
  HOSTED_STREET_LINE2_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-street_line2"]',
  HOSTED_SHIPPING_HOUSE_NUMBER_OR_NAME_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-shipping_house_number_or_name"]',
  HOSTED_SHIPPING_STREET_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-shipping_street"]',
  HOSTED_SHIPPING_STREET_LINE2_FIELD_IFRAME: 'iframe[title="Spreedly hosted field iframe - spreedly-hosted-shipping_street_line2"]',                           
  PPCP_DIRECT_BUTTON: '[data-flow="ppcp"]',
  PAYPAL_NEXT_BUTTON: '#btnNext',
  PAYPAL_PASSWORD_SUBMIT_BUTTON: 'Log In',
  ORDER_STATUS_BODY: '.toast-body',
  PAY_BUTTON_PAYPAL: 'Complete Purchase',
  PAY_BUTTON_PAYPAL_LATER: 'submit-button-initial',
  // Google Pay
  GOOGLE_PAY_BUTTON: '[data-flow="google-pay"]',
  GOOGLE_PAY_BUTTON_CONTAINER: '#google-pay-button-container',
  GOOGLE_PAY_RENDERED_BUTTON: '#google-pay-button-container button, #google-pay-button-container .gpay-button',
  GOOGLE_PAY_STUB_BUTTON: '#google-pay-button-container #gpay-stub-button',
  GOOGLE_PAY_EC_CONTAINER: '#gp-express-checkout-container',
  GOOGLE_PAY_EC_STUB_BUTTON: '#gp-express-checkout-container #gpay-stub-button',
  GOOGLE_PAY_EC_WALLET_ROW: '#gp-express-checkout-container [data-spreedly-ec="wallet-row"]',
  GOOGLE_PAY_EC_DISPLAY: (display: 'embedded' | 'dialog') =>
    `input[name="gp-ec-display"][value="${display}"]`,
  GOOGLE_PAY_EC_OPEN_BUTTON: '#gp-ec-open-btn',
  GOOGLE_PAY_EC_DIALOG: '#gp-ec-dialog',
  GOOGLE_PAY_EC_DIALOG_CONTAINER: '#gp-ec-dialog-container',
  GOOGLE_PAY_EC_DIALOG_STUB_BUTTON: '#gp-ec-dialog-container #gpay-stub-button',
  GOOGLE_PAY_CONFIG_SNIPPET: '#gp-config-snippet',
  GOOGLE_PAY_COPY_CONFIG: '#gp-copy-config',
  GOOGLE_PAY_FALLBACK: '#gp-fallback',
  GOOGLE_PAY_RESULT_CARD: '#result-card',
  GOOGLE_PAY_EVENT_LOG: '#event-log',
  GOOGLE_PAY_PURCHASE_BUTTON: '#gp-purchase-btn',
  GOOGLE_PAY_RESULT_TITLE: '#result-title',
  GOOGLE_PAY_3DS_MODE: (mode: 'gateway' | 'global' | 'none') => `input[name="gp-3ds-mode"][value="${mode}"]`,
  GOOGLE_PAY_3DS_SCENARIO: (scenario: string) => `input[name="gp-3ds-scenario"][value="${scenario}"]`,
  GOOGLE_PAY_AUTH_PAN: '#gp-auth-pan',
  GOOGLE_PAY_AUTH_CRYPTOGRAM: '#gp-auth-cryptogram',
  GOOGLE_PAY_NETWORK: (network: string) => `.gp-network[value="${network}"]`,
  GOOGLE_PAY_BILLING: '#gp-billing',
  GOOGLE_PAY_SHIPPING: '#gp-shipping',
  GOOGLE_PAY_EMAIL: '#gp-email',
  GOOGLE_PAY_PROMO: '#gp-promo',
  GOOGLE_PAY_NO_PREPAID: '#gp-no-prepaid',
  GOOGLE_PAY_NO_CREDIT: '#gp-no-credit',
  GOOGLE_PAY_ASSURANCE: '#gp-assurance',
  GOOGLE_PAY_PAYMENT_SHEET_CHECKBOX: (label: string) =>
    `label:has-text("${label}") input[type="checkbox"]`,
  GOOGLE_PAY_CHECKOUT_OPTION: '#gp-checkout-option',
  GOOGLE_PAY_TX_TYPE: '#gp-tx-type',
  GOOGLE_PAY_BTN_COLOR: '#gp-btn-color',
  GOOGLE_PAY_BTN_TYPE: '#gp-btn-type',
  GOOGLE_PAY_BTN_SIZE: '#gp-btn-size',
  GOOGLE_PAY_BTN_RADIUS: '#gp-btn-radius',
  GOOGLE_PAY_LOADING: '#loading-state',
  // Apple Pay (apple-pay-local-sdk page)
  APPLE_PAY_FLOW_CARD: '[data-flow="apple-pay"]',
  APPLE_PAY_PRODUCT_ADD: '.product-card [data-delta="1"]',
  APPLE_PAY_PROCEED: '#proceed',
  APPLE_PAY_EC_CONTAINER: '#ec-container',
  APPLE_PAY_EVENT_LOG: '#event-log',
  APPLE_PAY_STATUS_MESSAGE: '#status-message',
  // Express Checkout: where the card form opens ("In the page" is `embedded`, "In a pop-up" is `dialog`).
  // The settings sections are <details>, closed until opened: the one that holds the named field.
  APPLE_PAY_SETTINGS_SECTION: (fieldName: string) => `details.cfg-section:has([name="${fieldName}"])`,
  APPLE_PAY_PLACEMENT_RADIO: (placement: string) => `input[name="ec-placement"][value="${placement}"]`,
  APPLE_PAY_OPEN_CHECKOUT: '#open-checkout',
  // Apple's web component. Its content is in an open shadow root, which Playwright locators pierce.
  APPLE_PAY_BUTTON: '#apple-pay-button-container apple-pay-button',
  APPLE_PAY_BUTTON_INNER: 'button.apple-pay-btn',
  APPLE_PAY_BUTTON_WORDS: 'svg text',
  APPLE_PAY_BUTTON_WRAPPER: '.apple-pay-btn-wrapper',
  APPLE_PAY_BUTTON_TYPE_RADIO: (label: string) => `input[name="button-type"][value="${label}"]`,
  APPLE_PAY_BUTTON_STYLE_RADIO: (colour: string) => `input[name="button-style"][value="${colour}"]`,
  APPLE_PAY_BUTTON_LOCALE_INPUT: 'input[name="button-locale"]',
  APPLE_PAY_BUTTON_WIDTH_INPUT: 'input[name="button-width"]',
  APPLE_PAY_BUTTON_HEIGHT_INPUT: 'input[name="button-height"]',
  APPLE_PAY_BUTTON_RADIUS_INPUT: 'input[name="button-radius"]',
  APPLE_PAY_BUTTON_PADDING_INPUT: 'input[name="button-padding"]',
  APPLE_PAY_BUTTON_BOX_SIZING_SELECT: 'select[name="button-box-sizing"]',
} as const;

export const THREE_DS_SELECTORS = {
  productsGrid: '#products-grid',
  wirelessHeadphoneCard: '.product-card[data-product-id="prod_1"]',
  wirelessHeadphoneIncreaseButton: '.product-card[data-product-id="prod_1"] .quantity-btn.increase-qty',
  smartWatchCard: '.product-card[data-product-id="prod_2"]',
  laptopStandCard: '.product-card[data-product-id="prod_3"]',
  quantityControl: '.quantity-control',
  increaseQtyButton: '.quantity-btn.increase-qty',
  decreaseQtyButton: '.quantity-btn.decrease-qty',
  quantityInput: '.quantity-input',
  PROCEED_TO_PAYMENT_BUTTON: '#proceed-to-payment',
  // 3DS Challenge Form Selectors
  CHALLENGE_IFRAME: 'iframe.challenge-iframe, iframe#challenge-iframe',
  CHALLENGE_FORM: 'form#mainForm',
  CHALLENGE_CODE_SECTION: '.code-section',
  CHALLENGE_OTP_INPUT: 'input[type="text"], input[type="number"], input[name*="code"], input[name*="otp"], input[name*="pin"]',
  CHALLENGE_OTP_LABEL: 'label:has-text("Enter the code")',
  CHALLENGE_ACTIONS_FOOTER: '.actions-footer',
  CHALLENGE_PAY_BUTTON: 'button:has-text("Pay"), button[type="submit"]:has-text("Pay")',
  CHALLENGE_CANCEL_BUTTON: 'button:has-text("Cancel")',
  CHALLENGE_WHITELIST_CHECKBOX: 'input[type="checkbox"]',
  CHALLENGE_OVERLAY: '#challenge-overlay',
  CHALLENGE_PASS_BUTTON: 'button[name="challengeStatus"][value="pass"]',
  CHALLENGE_FAIL_BUTTON: 'button[name="challengeStatus"][value="fail"]',
  // 3DS Success Page Selectors
  RESULT_SECTION: '#result-section',
  RESULT_TITLE: '.result-title',
  RESULT_TITLE_SUCCESS: '.result-title:has-text("3DS Payment Successful!")',
  RESULT_MESSAGE: '.result-message',
  RESULT_DETAILS: '.result-details',
  RESULT_DETAIL_ROW: '.result-detail-row',
  RESULT_DETAIL_LABEL: '.result-detail-label',
  RESULT_DETAIL_VALUE: '.result-detail-value',
  RESULT_ICON_SUCCESS: '.result-icon.success',
  RESULT_ICON_ERROR: '.result-icon.error',
  RESULT_TITLE_ERROR: '.result-title:has-text("Payment Failed")',
  RESULT_TITLE_PENDING: '.result-title:has-text("Payment Pending")',
  MAKE_ANOTHER_PURCHASE_BUTTON: 'button:has-text("Make Another Purchase")',
  TRY_AGAIN_BUTTON: 'button:has-text("Try Again")',
  START_OVER_BUTTON: 'button:has-text("Start Over")',
}

export const PLACEHOLDERS = {
  // Express Checkout
  EXPRESS_FIRST_NAME: "Joe",
  EXPRESS_LAST_NAME: "Jones",
  EXPRESS_CARD_NUMBER: "1234 5678 9012 3456",
  EXPRESS_CVV: "123",
  RECACHE_CVV: "•••",
  EXPRESS_MONTH: "MM",
  EXPRESS_YEAR: "YYYY",

  // Hosted Fields
  HOSTED_FIRST_NAME: "Enter first name",
  HOSTED_LAST_NAME: "Enter last name",

  // stripe apm
  STRIPE_APM_IBAN: "DE00 0000 0000 0000 0000 00",
  STRIPE_APM_NAME: "First and last name",
  STRIPE_APM_EMAIL: "you@example.com",
  PAYPAL_EMAIL: "Email or mobile number",
  PAYPAL_PASSWORD: "Password",
};

export const LABELS = {
  FIRST_NAME: "First Name",
  LAST_NAME: "Last Name",
  FIRST_NAME_CATALOGUE_FIELDS: "First name",
  LAST_NAME_CATALOGUE_FIELDS: "Last name",
  MONTH_CATALOGUE_FIELDS: "Expiration month",
  YEAR_CATALOGUE_FIELDS: "Expiration year",
  TWO_DIGIT_EXPIRY_CATALOGUE_FIELDS: "Expiration date",
  SHIPPING_ADDRESS: "Shipping Address",
  CARD_NUMBER: "Card number",
  CVV_NUMBER: "CVV security code",
  ZIP_CATALOGUE_FIELDS: "ZIP / Postal code",
  COUNTRY_CATALOGUE_FIELDS: "Country",
  STATE_CATALOGUE_FIELDS: "State",
  HOUSE_NUMBER_OR_NAME_CATALOGUE_FIELDS: "House number or name",
  STREET_CATALOGUE_FIELDS: "Street",
  STREET_LINE2_CATALOGUE_FIELDS: "Street line 2",
  SHIPPING_HOUSE_NUMBER_OR_NAME_CATALOGUE_FIELDS: "Shipping house number or name",
  SHIPPING_STREET_CATALOGUE_FIELDS: "Shipping street",
  SHIPPING_STREET_LINE2_CATALOGUE_FIELDS: "Shipping street line 2",
  PAYPAL_BUTTON: "PayPal",
  VENMO_BUTTON: "Pay with Venmo",
  PAY_LATER_BUTTON: "Pay later",
  PAYPAL_CREDIT_BUTTON: "PayPal Credit",
  GOOGLE_PAY_CRYPTOGRAM_3DS: "CRYPTOGRAM_3DS",
  GOOGLE_PAY_NETWORK_AMEX: "AMEX",
  GOOGLE_PAY_NETWORK_DISCOVER: "DISCOVER",
  GOOGLE_PAY_NETWORK_JCB: "JCB",
  GOOGLE_PAY_NETWORK_MASTERCARD: "MASTERCARD",
  GOOGLE_PAY_NETWORK_VISA: "VISA",
  GOOGLE_PAY_BILLING_ADDRESS: "Billing address",
  GOOGLE_PAY_SHIPPING_ADDRESS: "Shipping address",
  GOOGLE_PAY_EMAIL: "Email",
  GOOGLE_PAY_PROMO_CODES: "Promo codes",
  GOOGLE_PAY_REFUSE_PREPAID: "Refuse prepaid",
  GOOGLE_PAY_REFUSE_CREDIT: "Refuse credit",
  GOOGLE_PAY_ASSURANCE_DETAILS: "Assurance details",
};

export const TEST_DATA = {
  // Payment Information
  CARD_NUMBER: "4111111111111111",
  INVALID_CARD_NUMBER: "4111111111111112",
  CARD_NUMBER_TOO_SHORT: "411111111111", // 12 digits
  CARD_NUMBER_TOO_LONG: "41111111111111111111", // 20 digits
  CARD_NUMBER_FORMATTED: "4111 1111 1111 1111",
  INVALID_CARD_NUMBER_FORMATTED: "4111 1111 1111 1112",
  AMEX_CARD_NUMBER: "3782 822463 10005",
  MASKED_CARD_NUMBER:"•••• •••• •••• 1111",
  NUMBER_FORMAT_MASKED: "****************",
  CVV: "123",
  INVALID_CVV_LONG: "1234",
  INVALID_CVV_SHORT: "12",
  AMEX_CVV: "1234",
  EXPIRY_MONTH: "12",
  EXPIRY_YEAR_2_DIGIT: "25", // For MM/YY format
  EXPIRED_MONTH: "01",
  MM_YY_FORMAT: "12/25",
  // Personal Information
  FIRST_NAME: "John",
  LAST_NAME: "Doe",
  EMPTY_STRING: "",
  SHIPPING_ADDRESS: "123 Main St",
  // Timeout Values
  TIMEOUT_SHORT: 2000,
  TIMEOUT_LONG: 10000,
  STATUS_CODE_UNAUTHORIZED: 500,
  STATUS_CODE_INVALID_YEAR: 500,
  HIDDEN_CVV_VALUE: "XXX",
  CARD_LAST_FOUR_DIGITS_VISA: "1111",
  CARD_FIRST_SIX_DIGITS_VISA: "411111",
  CACHED_STORAGE_STATE: "cached",
  BLANK_DATE_RESULT_CARD: "00/",
  PRODUCT_ID_WIRELESS_HEADPHONE: "prod_1",
  PRODUCT_ID_SMART_WATCH: "prod_2",
  PRODUCT_ID_LAPTOP_STAND: "prod_3",
  THREE_DS2_CHALLENGE_FLOW_CARD_NUMBER: "5111 2200 0000 0009",
  THREE_DS2_FRUCTIONLESS_SUCCESS_CARD_NUMBER: "5222 2200 0000 0005",
  THREE_DS2_FRUCTIONLESS_FAILURE_CARD_NUMBER: "5248 4811 1120 0179",
  THREE_DS2_CHALLENGE_FLOW_SUCCESS_PIN: "1234",
  THREE_DS2_CHALLENGE_FLOW_FAILED_PIN: "4567",
  THREE_DS2_GATEWAY_SPECIFIC_VALID_CARD_NUMBER: "4556 7610 2998 3886",
  THREE_DS2_GATEWAY_SPECIFIC_INVALID_CARD_NUMBER: "4024 0071 0193 4890",
  STRIPE_APM_IBAN: "IE64 IRCE 9205 0112 3456 78",
  STRIPE_APM_NAME: "John Doe",
  STRIPE_APM_EMAIL: "john.doe@example.com",
  STRIPE_APM_CITY: "Dublin",
  STRIPE_APM_ZIP: "d02af30",
  STRIPE_APM_SEPA_COUNTRY: "IE",
  STRIPE_APM_SEPA_COUNTRY_STATE: "Dublin",
  STRIPE_APM_BANK_NAME_EPS: "Bank Austria",
  STRIPE_APM_BANK_NAME_PRZELEWY24: "alior_bank",
  ACH_ACCOUNT_NUMBER: "9876543210",
  ACH_ACCOUNT_NUMBER_INVALID: "9876543211",
  ACH_ROUTING_NUMBER: "021000021",
  ACH_ROUTING_NUMBER_INVALID: "021000022",
  ACH_FIRST_NAME: "Bob",
  ACH_LAST_NAME: "Smith",
  ACH_BANK_NAME: "First Bank of Elbonia",
  ACH_FULL_NAME: "Bob Smith",
  ACH_ACCOUNT_TYPE: "checking",
  ACH_HOLDER_TYPE: "personal",
  ACH_EMAIL: "bob@example.com",
  ACH_PHONE: "5551234567",
  ACH_ADDRESS1: "123 Main St",
  ACH_ADDRESS2: "Apt 4",
  ACH_CITY: "Durham",
  ACH_STATE: "NC",
  ACH_ZIP: "27701",
  ACH_COUNTRY: "US",
  ACH_ROUTING_PLACEHOLDER: "routing number",
  ACH_ACCOUNT_PLACEHOLDER: "accountnmener",
  VALID_ZIP_CODE: "10001",
  INVALID_ZIP_CODE: "100",
  COUNTRY_US: "US",
  STATE_VALID_FORMAT: "CA",
  COUNTRY_NON_US: "IND",
  STATE_INVALID_FORMAT: "California",
  HOUSE_NUMBER_OR_NAME: "HouseName",
  STREET: "StreetName",
  STREET_LINE2: "StreetLine2Name",
  SHIPPING_HOUSE_NUMBER_OR_NAME: "ShippingHouseName",
  SHIPPING_STREET: "ShippingStreetName",
  SHIPPING_STREET_LINE2: "ShippingStreetLine2Name",
  PAYPAL_GOLD_BUTTON_COLOR: "rgb(255, 196, 57)",
  PAYPAL_LATER_GOLD_BUTTON_COLOR: "rgb(255, 196, 57)",
  PAYPAL_BLUE_BUTTON_COLOR: "rgb(0, 112, 186)",
  PAYPAL_LATER_BLUE_BUTTON_COLOR: "rgb(0, 112, 186)",
  PAYPAL_WHITE_BUTTON_COLOR: "rgb(255, 255, 255)",
  PAYPAL_LATER_WHITE_BUTTON_COLOR: "rgb(255, 255, 255)",
  PAYPAL_BLACK_BUTTON_COLOR: "rgb(44, 46, 47)",
  PAYPAL_LATER_BLACK_BUTTON_COLOR: "rgb(44, 46, 47)",
  VENMO_BLUE_BUTTON_COLOR: "rgb(0, 140, 255)",
  VENMO_BLACK_BUTTON_COLOR: "rgb(44, 46, 47)",
  ORDER_STATUS_SUCCESS: "Payment SuccessfulOrder",
  ORDER_STATUS_CANCELLED: "paypal payment was cancelled",
  ORDER_STATUS_CANCELLED_PAYLATER: "paylater payment was cancelled",
  // Google Pay — SYNTHETIC envelope and Spreedly response. Nothing here decrypts; the Spreedly
  // call is fulfilled by page.route in the spec.
  GOOGLE_PAY_BUTTON_COLORS: ['default', 'black', 'white'] as const,
  GOOGLE_PAY_BUTTON_TYPES: ['buy', 'pay', 'checkout', 'order', 'plain'] as const,
  GOOGLE_PAY_BUTTON_CORNER_RADIUS: 20,
  GOOGLE_PAY_SYNTHETIC_TOKEN: JSON.stringify({
    signature: "synthetic-google-signature",
    protocolVersion: "ECv2",
    signedMessage: JSON.stringify({ encryptedMessage: "synthetic-ciphertext" }),
  }),
  GOOGLE_PAY_SYNTHETIC_CORE_RESPONSE: {
    transaction: {
      token: "synthetic_transaction_token",
      succeeded: true,
      payment_method: {
        token: "synthetic_google_pay_pm_token",
        payment_method_type: "google_pay",
        storage_state: "cached",
        google_pay_type: "NON_TOKENIZED_CARD",
      },
    },
  },
  // Apple Pay button. What the Apple Pay page says when the SDK build it loaded (the CDN's rc channel
  // by default) has no SpreedlyApplePay yet. The button tests skip on it.
  APPLE_PAY_NO_BUILD_MESSAGE: 'has no SpreedlyApplePay',
  APPLE_PAY_LOCALE_FRENCH: 'fr-FR',
  // Where the Express Checkout card form sends the card when the shopper pays. The SDK sends it to the
  // Spreedly host it was built for: core-test for the staging SDK, core for the production SDK.
  APPLE_PAY_TOKENIZE_URL: (coreOrigin: string) => `${coreOrigin}/v1/payment_methods/restricted.json?from=iframe`,
  APPLE_PAY_CORE_TEST_ORIGIN: 'https://core-test.spreedly.com',
  APPLE_PAY_CORE_ORIGIN: 'https://core.spreedly.com',
  // The line of shared/utils.js the server rewrites from SDK_BASE_URL: it names the staging SDK host.
  APPLE_PAY_CORE_TEST_SDK_ORIGIN_LINE: /SDK_SCRIPT_ORIGIN = "https:\/\/core-test\.spreedly\.com"/,
  // The words Apple's button shows before the Apple logo, in English and in French (fr-FR). `plain`
  // is the logo alone. The button's accessible name is "<words> Apple Pay".
  APPLE_PAY_BUTTON_LABELS: [
    { value: 'plain', en: '', fr: '' },
    { value: 'buy', en: 'Buy with', fr: 'Acheter avec' },
    { value: 'pay', en: 'Pay with', fr: 'Payer avec' },
    { value: 'check-out', en: 'Check out with', fr: 'Payer avec' },
    { value: 'continue', en: 'Continue with', fr: 'Poursuivre avec' },
    { value: 'order', en: 'Order with', fr: 'Commander avec' },
    { value: 'book', en: 'Book with', fr: 'Réserver avec' },
    { value: 'rent', en: 'Rent with', fr: 'Louer avec' },
    { value: 'subscribe', en: 'Subscribe with', fr: 'S’abonner avec' },
    { value: 'add-money', en: 'Add Money with', fr: 'Ajouter de l’argent avec' },
    { value: 'reload', en: 'Reload with', fr: 'Recharger avec' },
    { value: 'top-up', en: 'Top Up with', fr: 'Recharger avec' },
    { value: 'contribute', en: 'Contribute with', fr: 'Contribuer avec' },
    { value: 'donate', en: 'Donate with', fr: 'Faire un don avec' },
    { value: 'support', en: 'Support with', fr: 'Soutenir avec' },
    { value: 'tip', en: 'Tip with', fr: 'Laisser un pourboire avec' },
  ] as const,
  // Button size options, all above Apple's minimums (30px high; 100px wide for plain, 140px with
  // words), so the SDK uses them as given. The same numbers in px sit beside them: with content-box
  // the padding is added on top of the width and height, with border-box it is inside them.
  APPLE_PAY_BUTTON_SIZE: {
    width: '300px',
    height: '60px',
    borderRadius: '20px',
    padding: '8px 16px',
    widthPx: 300,
    heightPx: 60,
    paddingVerticalPx: 8,
    paddingHorizontalPx: 16,
  },
  // The SDK's size when none is sent, and Apple's own corner radius and padding.
  APPLE_PAY_BUTTON_DEFAULT_SIZE: { width: '100%', height: '44px', borderRadius: '4px', padding: '0px' },
  // The button's colours as the browser computes them, and the fill of the words and logo. The page
  // sends no style until one is picked, and the SDK then uses black.
  APPLE_PAY_BUTTON_COLOURS: [
    { value: 'black', background: 'rgb(0, 0, 0)', text: 'rgb(255, 255, 255)', textFill: '#FFF', borderWidth: '0px', borderStyle: 'none' },
    { value: 'white', background: 'rgb(255, 255, 255)', text: 'rgb(0, 0, 0)', textFill: '#000', borderWidth: '0px', borderStyle: 'none' },
    { value: 'white-outline', background: 'rgb(255, 255, 255)', text: 'rgb(0, 0, 0)', textFill: '#000', borderWidth: '1px', borderStyle: 'solid' },
  ] as const,
};

export const HEADINGS = {
  RESULT_TITLE_SUCCESS: "Payment Method Created",
  EXPRESS_TITLE: "Pay with Card",
  HOSTED_FIELDS_TITLE: "Hosted Fields Payment Demo",
  PERSONAL_INFO: "Personal Information",
  PAYMENT_DETAILS: "Payment Details",
};

export const ERROR_PATTERNS = {
  REQUIRED: "text=*required*",
  NAME_REQUIRED: "text=*name*required*",
  FIRST_NAME_REQUIRED: "text=*first*name*required*",
  LAST_NAME_REQUIRED: "text=*last*name*required*",
  FIRST_NAME_TEXT: "text=*first*name*",
  LAST_NAME_TEXT: "text=*last*name*",
  ERROR_TEXT: "text=*error*",
  ERROR_CLASSES: /error|invalid|warning/,
};

export const ERROR_MESSAGES = {
  CARD_EXPIRED: "Card has expired",
  HOSTED_FIELDS_CARD_EXPIRED: "Card has expired",
  FIRST_NAME_REQUIRED_EXPRESS_CHECKOUT: "First Name is required",
  LAST_NAME_REQUIRED_EXPRESS_CHECKOUT: "Last Name is required",
  YEAR_REQUIRED_EXPRESS_CHECKOUT: "Year is required",
  MONTH_REQUIRED_EXPRESS_CHECKOUT: "Month is required",
  INVALID_MONTH: "Month must be between 1 and 12",
  HOSTED_FIELDS_INVALID_MONTH: "Month must be between 1 and 12",
  INVALID_CARD_NUMBER: "Please enter a valid card number",
  HOSTED_FIELDS_INVALID_CARD_NUMBER: "Invalid card number",
  CARD_NUMBER_LENGTH: "Card number must be between 13 and 19 digits",
  HOSTED_FIELDS_CARD_NUMBER_LENGTH: "Card number must be between 13 and 19 digits",
  INVALID_CVV: "Please enter a valid CVV",
  HOSTED_FIELDS_INVALID_CVV: "Please enter a valid CVV",
  AMEX_INVALID_CVV: "CVV must be 4 digits",
  HOSTED_FIELDS_AMEX_INVALID_CVV: "CVV must be 4 digits",
  ERROR_MESSAGE_UNAUTHORIZED: "Request failed with status code 401",
  ERROR_MESSAGE_INVALID_YEAR: "Request failed with status code 422",
  TOKENIZATION_FAILED_MESSAGE: "Tokenization failed. Please try again.",
  ACH_INVALID_ROUTING_NUMBER: "Routing number is invalid",
  ACH_INVALID_ACCOUNT_NUMBER: "Request failed with status code 422",
  FIRST_NAME_REQUIRED_HOSTED_FIELDS: "First name is required",
  CARD_EXPIRED_HOSTED_FIELDS: "Card has expired",
  MONTH_REQUIRED_HOSTED_FIELDS: "Month is required",
  YEAR_REQUIRED_HOSTED_FIELDS: "Year is required",
  INVALID_CARD_NUMBER_HOSTED_FIELDS: "Invalid card number",
  HOSTED_FIELD_ZIP_ERROR_HOSTED_FIELDS: "Enter a valid US ZIP code (12345 or 12345-6789)",
  HOSTED_FIELD_STATE_ERROR_HOSTED_FIELDS: "Use a two-letter state code for US addresses",
  HOSTED_FIELD_ZIP_REQUIRED_ERROR: "ZIP is required for US addresses",
  ZIP_ERROR_EXPRESS_CHECKOUT: "Enter a valid US ZIP code (12345 or 12345-6789)",
  STATE_ERROR_EXPRESS_CHECKOUT: "Use a two-letter state code for US addresses",
  ZIP_REQUIRED_ERROR_EXPRESS_CHECKOUT: "ZIP is required for US addresses",
};

export const ERROR_SELECTORS = {
  CARD_EXPIRED_ICON: `[aria-label$="${ERROR_MESSAGES.CARD_EXPIRED}"]`,
  INVALID_MONTH_ICON: `[aria-label$="${ERROR_MESSAGES.INVALID_MONTH}"]`,
  ERROR_ICON_GENERIC: '[data-testid="InfoOutlinedIcon"]',
  FIRST_NAME_REQUIRED_ICON: '[aria-label$="First Name is required"]',
  LAST_NAME_REQUIRED_ICON: '[aria-label$="Last Name is required"]',
  FIRST_NAME_REQUIRED_ICON_ALT: '[aria-label="First Name is required"]',
  LAST_NAME_REQUIRED_ICON_ALT: '[aria-label="Last Name is required"]',
  INVALID_CARD_NUMBER_ICON: `[aria-label$="${ERROR_MESSAGES.INVALID_CARD_NUMBER}"]`,
  CARD_NUMBER_LENGTH_ICON: `[aria-label$="${ERROR_MESSAGES.CARD_NUMBER_LENGTH}"]`,
  INVALID_CVV_ICON: `[aria-label$="${ERROR_MESSAGES.INVALID_CVV}"]`,
  AMEX_INVALID_CVV_ICON: `[aria-label$="${ERROR_MESSAGES.AMEX_INVALID_CVV}"]`,
  HOSTED_FIELD_ZIP_ERROR_HOSTED_FIELDS: 'hosted-field-zip-error',
  HOSTED_FIELD_STATE_ERROR_HOSTED_FIELDS: 'hosted-field-state-error',
};

export const CSS_PROPERTIES = {
  RED_BORDER: "rgb(255, 0, 0)",
  GREEN_TEXT: "rgb(0, 128, 0)",
  PLACEHOLDER_TEXT_COLOR_BEFORE: "rgb(156, 163, 175)",
  PLACEHOLDER_TEXT_COLOR_AFTER: "rgb(255, 0, 0)",
  ACH_PLACEHOLDER_COLOR_DEFAULT: "rgb(163, 163, 163)",
  ACH_PLACEHOLDER_COLOR_CUSTOM: "rgb(29, 78, 216)",
};

export const CSS_CLASSES = {
  AUTH_TITLE: "auth-title",
};

// Helper Functions
export const getCurrentYear = (): number => {
  return new Date().getFullYear();
};

/**
 * Returns a valid year for testing (current year + 1)
 * Example usage: await expiryYearField.fill(getValidYearString());
 */
export const getValidYear = (): number => {
  return getCurrentYear() + 1;
};

export const getValidYearString = (): string => {
  return getValidYear().toString();
};

export const getValidTwoDigitExpiryString = (): string => {
  const year = getValidYear().toString().slice(-2);
  return `12/${year}`;
};

export const getExpiredTwoDigitExpiryString = (): string => {
  const year = getExpiredYear().toString().slice(-2);
  return `12/${year}`;
};

/**
 * Returns a valid two-digit year for testing (current year + 1)
 * Example usage: await mmyyField.fill(`12/${getValidTwoDigitYear()}`);
 */
export const getValidTwoDigitYear = (): string => {
  return getValidYear().toString().slice(-2);
};

/**
 * Returns an expired year for testing (current year - 1)
 * Example usage: await expiryYearField.fill(getExpiredYearString());
 * Use this to test expired date validation scenarios
 */
export const getExpiredYear = (): number => {
  return getCurrentYear() - 1;
};

export const getExpiredYearString = (): string => {
  return getExpiredYear().toString();
};

// Legacy functions (keeping for backward compatibility)
export const getNextYear = (): number => {
  return getValidYear();
};

export const getNextYearString = (): string => {
  return getValidYearString();
};

export const getInvalidYear =():number => {
  return getCurrentYear() + 21;
}

export const getInvalidYearString =():string => {
  return getInvalidYear().toString();
}

// Common test patterns
export const COMMON_PATTERNS = {
  CARD_NUMBER_REGEX: /4111/,
};

export const getMaskedCardNumber =(cardNumber:string):RegExp=>{
  return new RegExp(`•••• •••• •••• ${cardNumber.slice(-4)}`);
}

// Common test utilities
export const waitForAuthParams = async (page: any, maxRetries: number = 3, retryDelay: number = 2000) => {
  let lastError: Error | null = null;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`Attempt ${attempt}/${maxRetries}: Waiting for auth params...`);
      
      await page.waitForResponse(
        (response: any) =>
          response.url().includes(API_ENDPOINTS.AUTH_PARAMS) &&
          response.status() === 200,
        { timeout: 10000 } 
  
      );
      
      console.log(`Auth params received successfully on attempt ${attempt}`);
      return; 
      
    } catch (error) {
      lastError = error as Error;
      console.log(`Attempt ${attempt} failed: ${lastError.message}`);
      
      if (attempt < maxRetries) {
        console.log(`Retrying in ${retryDelay}ms...`);
        console.log(`Refreshing page for attempt ${attempt + 1}...`);
        await page.reload();
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(retryDelay);
      }
    }
  }
  throw new Error(`Failed to get auth params after ${maxRetries} attempts. Last error: ${lastError?.message}`);
};


