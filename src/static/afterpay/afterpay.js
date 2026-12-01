/**
 * Afterpay Flow - Spreedly Web SDK Demo
 *
 * Afterpay is an offsite payment method. It uses the SDK's general offsite
 * methods (setupOffsitePayment / submitOffsitePayment), then the backend
 * creates the purchase on Spreedly's Afterpay gateway and the customer is
 * redirected to Afterpay's hosted checkout.
 *
 * Flow:
 * 1. Load SDK and fetch auth params
 * 2. Initialize SDK with auth params
 * 3. Call setupOffsitePayment with paymentMethodType 'afterpay'
 * 4. Call submitOffsitePayment - SDK makes the API call
 * 5. Listen for offsiteTokenGenerated to get the payment method token
 * 6. Create the purchase through the backend (gateway: 'afterpay')
 * 7. Redirect to the checkout_url Spreedly returns
 * 8. Afterpay returns the customer to handle_redirect.html
 */

// State
let sdk = null;

// This demo is US / USD only (the only configuration exercised in Spreedly's
// Afterpay sandbox examples).
const PAYMENT_METHOD_TYPE = 'afterpay';
const CURRENCY = 'USD';
const EXPECTED_GATEWAY_TYPE = 'afterpay';

// DOM Elements
const elements = {
  loadingState: () => document.getElementById('loading-state'),
  paymentSection: () => document.getElementById('payment-section'),
  errorState: () => document.getElementById('error-state'),
  errorMessage: () => document.getElementById('error-message'),
  fullNameInput: () => document.getElementById('full-name-input'),
  emailInput: () => document.getElementById('email-input'),
  countryInput: () => document.getElementById('country-input'),
  amountInput: () => document.getElementById('amount-input'),
  jsonPreviewContent: () => document.getElementById('json-preview-content'),
  submitBtn: () => document.getElementById('submit-btn'),
  debugEnvKey: () => document.getElementById('debug-env-key'),
  debugStatus: () => document.getElementById('debug-status'),
};

// Initialization
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

async function init() {
  updateDebugStatus('Loading SDK...');

  try {
    await loadSDKAsync();

    updateDebugStatus('Fetching auth params...');
    await fetchAuthParamsAndInitSDK();

    setupEventListeners();
    updateJsonPreview();

    hideLoading();
    elements.paymentSection().classList.remove('hidden');
    elements.submitBtn().disabled = false;

    updateDebugStatus('Ready');
  } catch (error) {
    console.error('Failed to initialize:', error);
    showError(error.message || 'Failed to initialize. Please refresh the page.');
  }
}

// Load SDK script as a promise
function loadSDKAsync() {
  return new Promise((resolve, reject) => {
    SpreedlyUtils.loadSDKScript((error) => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });
  });
}

async function fetchAuthParamsAndInitSDK() {
  const authParams = await SpreedlyUtils.fetchAuthParams();

  const sdkType = SpreedlyUtils.getSDKType();

  const authConfig = {
    environment_key: authParams.environmentKey,
    nonce: authParams.nonce,
    timestamp: authParams.timestamp,
    certificate_token: authParams.certificateToken,
    signature: authParams.signature,
  };

  elements.debugEnvKey().textContent = authParams.environmentKey?.substring(0, 10) + '...';

  updateDebugStatus('Initializing SDK...');

  if (sdkType === 'express-checkout' && typeof SpreedlyExpressCheckout !== 'undefined') {
    sdk = new SpreedlyExpressCheckout(authConfig);
  } else if (typeof SpreedlyHostedFields !== 'undefined') {
    sdk = new SpreedlyHostedFields(authConfig);
  } else {
    throw new Error('SDK not loaded properly');
  }

  sdk.on('error', (error) => {
    console.error('SDK error:', error);
    showStatusMessage('SDK error: ' + (error.message || error), 'error');
  });

  // Offsite payment events
  sdk.on('offsiteTokenGenerated', handleOffsiteTokenGenerated);
  sdk.on('offsitePaymentError', handleOffsitePaymentError);
}

function setupEventListeners() {
  elements.fullNameInput().addEventListener('input', updateJsonPreview);
  elements.emailInput().addEventListener('input', updateJsonPreview);
  elements.submitBtn().addEventListener('click', handleSubmit);
}

// The config handed to setupOffsitePayment, shown as JSON. textContent is used
// so what the user types is never parsed as HTML.
function getOffsiteConfig() {
  return {
    paymentMethodType: PAYMENT_METHOD_TYPE,
    fullName: elements.fullNameInput().value.trim(),
    email: elements.emailInput().value.trim(),
    country: elements.countryInput().value.trim(),
  };
}

function updateJsonPreview() {
  elements.jsonPreviewContent().textContent = JSON.stringify(getOffsiteConfig(), null, 2);
}

function handleSubmit() {
  if (!sdk) {
    showStatusMessage('SDK not initialized', 'error');
    return;
  }

  const config = getOffsiteConfig();
  const amount = Math.round(parseFloat(elements.amountInput().value) * 100);

  if (!config.fullName || !config.email) {
    showStatusMessage('Enter a name and an email.', 'error');
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    showStatusMessage('Enter an amount greater than zero.', 'error');
    return;
  }

  const submitBtn = elements.submitBtn();
  submitBtn.disabled = true;
  submitBtn.textContent = 'Processing...';
  updateDebugStatus('Creating payment method...');

  try {
    // No redirectUrl: the SDK uses the API flow and emits offsiteTokenGenerated.
    sdk.setupOffsitePayment(config);
    sdk.submitOffsitePayment();
  } catch (error) {
    console.error('Error setting up payment:', error);
    showStatusMessage(error.message || 'Failed to set up payment', 'error');
    resetSubmitButton();
    updateDebugStatus('Error');
  }
}

async function handleOffsiteTokenGenerated(data) {
  updateDebugStatus('Payment method created, creating purchase...');

  const paymentMethodToken = data.token;

  if (!paymentMethodToken) {
    showStatusMessage('No payment method token received', 'error');
    resetSubmitButton();
    return;
  }

  try {
    const amount = Math.round(parseFloat(elements.amountInput().value) * 100);

    // The server sets callback_url, and uses its own return page when redirect_url is absent
    // (a localhost page sends none, because Spreedly rejects http://localhost).
    const baseUrl = getRedirectOrigin();
    const redirectUrl = baseUrl ? `${baseUrl}/offsite-payments/handle_redirect.html` : undefined;

    const purchaseResponse = await axios.post('/api/v1/create-purchase', {
      gateway: 'afterpay',
      transaction: {
        payment_method_token: paymentMethodToken,
        amount: amount,
        currency_code: CURRENCY,
        redirect_url: redirectUrl,
      },
    });

    const transaction = purchaseResponse.data?.transaction;

    // The backend maps `gateway: 'afterpay'` to a token server-side; an unknown or misconfigured
    // identifier can land on another gateway (e.g. the Spreedly test gateway). Core always returns
    // gateway_type, so a missing one is rejected too (same rule as the Android SDK sample).
    if (transaction && transaction.gateway_type !== EXPECTED_GATEWAY_TYPE) {
      throw new Error(
        `Purchase was handled by "${transaction.gateway_type || 'an unknown gateway'}", not Afterpay. ` +
          'Check AFTERPAY_GATEWAY_TOKEN_NEW on the server.' +
          (transaction.token ? ` (transaction ${transaction.token})` : '')
      );
    }

    if (transaction?.checkout_url) {
      // Only follow an https URL, so a malformed value can never run script.
      if (!isHttpsUrl(transaction.checkout_url)) {
        throw new Error('The checkout URL is not a valid https URL.');
      }
      updateDebugStatus('Redirecting to Afterpay...');
      window.location.href = transaction.checkout_url;
    } else if (transaction?.state === 'succeeded') {
      showStatusMessage('Payment completed successfully!', 'success');
      updateDebugStatus('Completed');
    } else {
      throw new Error(
        'No checkout URL in response. Transaction state: ' + (transaction?.state || 'unknown')
      );
    }
  } catch (error) {
    console.error('Error creating purchase:', error);
    const errorMessage =
      error.response?.data?.errors?.[0]?.message ||
      error.response?.data?.error ||
      error.message ||
      'Failed to create purchase';
    showStatusMessage(errorMessage, 'error');
    resetSubmitButton();
    updateDebugStatus('Error');
  }
}

function handleOffsitePaymentError(error) {
  console.error('Offsite payment error:', error);
  showStatusMessage(error.message || 'Payment method creation failed', 'error');
  resetSubmitButton();
  updateDebugStatus('Error');
}

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === 'https:';
  } catch (e) {
    return false;
  }
}

function resetSubmitButton() {
  const submitBtn = elements.submitBtn();
  submitBtn.disabled = false;
  submitBtn.textContent = 'Pay with Afterpay';
}

// UI Helpers
function hideLoading() {
  elements.loadingState().classList.add('hidden');
}

function showError(message) {
  hideLoading();
  elements.paymentSection().classList.add('hidden');
  elements.errorState().classList.remove('hidden');
  elements.errorMessage().textContent = message;
  updateDebugStatus('Error');
}

function showStatusMessage(message, type = 'info') {
  SpreedlyUtils.showStatus('status-message', message, type);
}

function updateDebugStatus(status) {
  elements.debugStatus().textContent = status;
}
