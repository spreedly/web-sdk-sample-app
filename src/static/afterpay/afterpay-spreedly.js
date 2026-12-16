/**
 * Afterpay - Spreedly Web SDK Demo
 * Uses SpreedlyAfterpay to show the Afterpay button and Afterpay's On-Site Messaging.
 */
(function () {
  const BUTTON_CONTAINER_ID = 'spreedly-afterpay-button';
  const MESSAGING_CONTAINER_ID = 'spreedly-afterpay-messaging';
  const MESSAGING_PAGE_TYPE = 'cart';
  const CURRENCY = 'USD';
  const EXPECTED_GATEWAY_TYPE = 'afterpay';

  let afterpay = null;
  let mounting = false;

  const el = id => document.getElementById(id);

  function status(message, type = 'info') {
    SpreedlyUtils.showStatus('spreedly-afterpay-status', message, type);
  }

  function clearStatus() {
    SpreedlyUtils.hideStatus('spreedly-afterpay-status');
  }

  function formatUsd(amount) {
    const value = Number(amount);
    return Number.isFinite(value)
      ? value.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
      : String(amount);
  }

  function customerError(code) {
    switch (code) {
      case 'CUSTOMER_INVALID':
        return 'Enter your name and email to pay with Afterpay.';
      case 'CONFIG_INVALID':
      case 'SCRIPT_LOAD_FAILED':
      case 'MOUNT_FAILED':
        return "Afterpay couldn't be loaded. Please refresh the page.";
      default:
        return "We couldn't start your Afterpay checkout. Please try again.";
    }
  }

  function showMessagingNote(message) {
    const note = el('spreedly-afterpay-messaging-source');
    if (document.querySelector(`#${MESSAGING_CONTAINER_ID} square-placement`)) {
      note.textContent = '';
    } else if (message.defaultMessage) {
      note.textContent =
        "Your Afterpay settings aren't available, so a standard installment message is shown.";
      console.info(
        'Afterpay: GET /api/v1/afterpay/merchant-config failed. Set AFTERPAY_MERCHANT_ID and ' +
          'AFTERPAY_SECRET_KEY on the server to load real On-Site Messaging.'
      );
    } else {
      note.textContent = message.unavailable
        ? 'Afterpay messaging is not available for this order.'
        : "Afterpay messaging couldn't be shown.";
    }
  }

  function isHttpsUrl(value) {
    try {
      return new URL(value).protocol === 'https:';
    } catch (e) {
      return false;
    }
  }

  // Each set of auth details can be used only once, so fetch new ones every time.
  async function getAuthDetails() {
    const params = await SpreedlyUtils.fetchAuthParams();
    return {
      environment_key: params.environmentKey,
      certificate_token: params.certificateToken,
      nonce: params.nonce,
      timestamp: String(params.timestamp),
      signature: params.signature,
    };
  }

  function getCustomer() {
    return {
      fullName: el('full-name-input').value.trim(),
      email: el('email-input').value.trim(),
      country: el('country-input').value.trim(),
    };
  }

  async function createCheckout(token) {
    const amount = Math.round(parseFloat(el('amount-input').value) * 100);
    const baseUrl = getRedirectOrigin();
    const redirectUrl = baseUrl ? `${baseUrl}/offsite-payments/handle_redirect.html` : undefined;

    const response = await axios.post('/api/v1/create-purchase', {
      gateway: 'afterpay',
      transaction: {
        payment_method_token: token,
        amount,
        currency_code: CURRENCY,
        redirect_url: redirectUrl,
      },
    });
    const transaction = response.data?.transaction;
    // Only redirect when the purchase ran on the Afterpay gateway.
    if (transaction && transaction.gateway_type !== EXPECTED_GATEWAY_TYPE) {
      throw new Error('Purchase was not handled by the Afterpay gateway.');
    }
    return transaction?.checkout_url;
  }

  async function fetchGatewayToken() {
    const response = await axios.get('/api/v1/afterpay/gateway');
    return response.data.gatewayToken;
  }

  function setPickersEnabled(enabled) {
    el('spreedly-afterpay-button-type').disabled = !enabled;
    el('spreedly-afterpay-button-color').disabled = !enabled;
  }

  function redraw() {
    if (mounting) return;
    if (afterpay) {
      afterpay.destroy();
      afterpay = null;
    }
    handleMount();
  }

  async function handleMount() {
    if (afterpay || mounting) return;
    mounting = true;
    setPickersEnabled(false);
    clearStatus();

    let instance;
    try {
      const authParams = await SpreedlyUtils.fetchAuthParams();
      el('debug-env-key').textContent = `${String(authParams.environmentKey).substring(0, 10)}...`;
      instance = new window.SpreedlyAfterpay({
        environmentKey: authParams.environmentKey,
        gatewayToken: await fetchGatewayToken(),
        getAuthDetails,
        getAfterpayConfig: () =>
          axios.get('/api/v1/afterpay/merchant-config').then(response => response.data),
        amount: el('amount-input').value,
      });
    } catch (error) {
      mounting = false;
      setPickersEnabled(true);
      console.error('Afterpay setup failed:', error.response?.data?.error || error.message);
      status("Afterpay couldn't be loaded. Please refresh the page.", 'error');
      return;
    }

    instance.on('afterpayError', ({ code, message }) => {
      console.error(`afterpayError ${code}: ${message}`);
      status(`${customerError(code)} (${code})`, 'error');
    });
    instance.on('afterpayUnavailable', ({ reason, min, max }) => {
      console.info('afterpayUnavailable', reason, { min, max });
      if (reason === 'AMOUNT_OUT_OF_RANGE' && min && max) {
        status(
          `Afterpay isn't available for this amount. It's available for orders from ${formatUsd(min)} ` +
            `to ${formatUsd(max)}.`,
          'info'
        );
      } else {
        status("Afterpay isn't available for this order.", 'info');
      }
    });
    instance.on('afterpayReady', clearStatus);
    instance.on('afterpayButtonClicked', () => status('Taking you to Afterpay…', 'info'));
    instance.on('afterpayTokenGenerated', ({ token }) => console.info('afterpayTokenGenerated', token));
    instance.on('afterpayMessagingReady', () => console.info('afterpayMessagingReady'));

    afterpay = instance;
    const message = await instance.mountMessaging(MESSAGING_CONTAINER_ID, {
      pageType: MESSAGING_PAGE_TYPE,
    });
    const buttonResult = await instance.mountButton(BUTTON_CONTAINER_ID, {
      getCustomer,
      createCheckout,
      buttonType: el('spreedly-afterpay-button-type').value,
      buttonColor: el('spreedly-afterpay-button-color').value,
    });
    mounting = false;
    setPickersEnabled(true);
    showMessagingNote(message);

    if (buttonResult.error) console.error('Afterpay button not drawn:', buttonResult.error);
  }

  function handleAmountChange() {
    if (!afterpay) return;
    try {
      afterpay.setAmount(el('amount-input').value);
    } catch (error) {
      status(error.message, 'error');
    }
  }

  function debugStatus(text) {
    el('debug-status').textContent = text;
  }

  const SDK_LOAD_TIMEOUT_MS = 20000;

  function loadSDK() {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("The Spreedly SDK didn't load in time. Please refresh the page.")),
        SDK_LOAD_TIMEOUT_MS
      );
      SpreedlyUtils.loadSDKScript(error => {
        clearTimeout(timer);
        if (error) reject(error);
        else resolve();
      });
    });
  }

  function showPageError(message) {
    el('loading-state').classList.add('hidden');
    el('payment-section').classList.add('hidden');
    el('error-message').textContent = message || 'Failed to load the page. Please refresh.';
    el('error-state').classList.remove('hidden');
    debugStatus('Not ready');
  }

  async function init() {
    try {
      el('amount-input').addEventListener('input', handleAmountChange);
      el('spreedly-afterpay-button-type').addEventListener('change', redraw);
      el('spreedly-afterpay-button-color').addEventListener('change', redraw);

      debugStatus('Loading SDK...');
      await loadSDK();
      if (typeof window.SpreedlyAfterpay !== 'function') {
        throw new Error("This version of the Spreedly SDK doesn't include Afterpay (SpreedlyAfterpay).");
      }
    } catch (error) {
      console.error('Afterpay page failed to start:', error);
      showPageError(error && error.message);
      return;
    }
    el('loading-state').classList.add('hidden');
    el('payment-section').classList.remove('hidden');
    debugStatus('Ready');
    handleMount();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
