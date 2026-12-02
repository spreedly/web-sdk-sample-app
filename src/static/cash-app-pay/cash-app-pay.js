/**
 * Cash App Pay Demo
 * Uses `await SpreedlyCashAppPay.load(config)` with the merchant-loaded Pay Kit script. On the
 * Hosted Fields bundle, load() downloads the SDK's cashAppPay.js chunk on first use.
 *
 * The page loads Pay Kit and supplies an empty #cash-app-pay-container; the SDK initializes Pay
 * Kit, renders the button and emits cashAppApproved with Pay Kit's approval. The Tokenize button
 * calls tokenize(approval, fields) with the shopper fields on the page, and the SDK creates a
 * Spreedly payment method. The page sends the token and the Cash App grant ID to this app's
 * server, which purchases on its Afterpay gateway.
 */

const CONTAINER_ID = 'cash-app-pay-container';

// Sandbox Cash App Pay identifiers. The payment scope must contain the Cash App merchant that the
// Afterpay gateway's account maps to, or the purchase fails with PAYMENT_INVALID_SCOPE_MISMATCH.
// This is the merchant Afterpay's own Cash App request uses for AFTERPAY_GATEWAY_TOKEN_NEW's account.
const CASH_APP_CLIENT_ID = 'CAS-CI_AFTERPAY';
const CASH_APP_MERCHANT_ID = 'MMI_9n4inqf7blklgqhktm6oqvuw8';

let cashAppInstance = null;
let latestMountId = 0;
let lastApproval = null;
let lastToken = null;
let lastGrantId = null;

const elements = {};

/** Initializes DOM element references */
function initElements() {
  elements.loadingState = document.getElementById('loading-state');
  elements.workspace = document.getElementById('cap-workspace');
  elements.errorState = document.getElementById('error-state');
  elements.errorMessage = document.getElementById('error-message');
  elements.amount = document.getElementById('cap-amount');
  elements.reference = document.getElementById('cap-reference');
  elements.paymentMethodFields = document.getElementById('cap-payment-method-fields');
  elements.metadataRows = document.getElementById('cap-metadata-rows');
  elements.addMetadataBtn = document.getElementById('cap-add-metadata-btn');
  elements.paymentMethodPreview = document.getElementById('cap-payment-method-preview');
  elements.btnTheme = document.getElementById('cap-btn-theme');
  elements.btnShape = document.getElementById('cap-btn-shape');
  elements.btnSize = document.getElementById('cap-btn-size');
  elements.btnWidth = document.getElementById('cap-btn-width');
  elements.container = document.getElementById(CONTAINER_ID);
  elements.resultCard = document.getElementById('result-card');
  elements.resultTitle = document.getElementById('result-title');
  elements.resultCashtag = document.getElementById('result-cashtag');
  elements.resultExpires = document.getElementById('result-expires');
  elements.resultToken = document.getElementById('result-token');
  elements.resultGrant = document.getElementById('result-grant');
  elements.resultTransaction = document.getElementById('result-transaction');
  elements.tokenizeBtn = document.getElementById('cap-tokenize-btn');
  elements.purchaseBtn = document.getElementById('cap-purchase-btn');
  elements.newCheckoutBtn = document.getElementById('cap-new-checkout-btn');
  elements.eventLog = document.getElementById('event-log');
}

/** Appends a timestamped, escaped row to the event log */
function logEvent(message, type = '') {
  const entry = document.createElement('div');
  entry.className = `event-log-entry ${type}`.trim();
  const time = new Date().toLocaleTimeString();
  entry.innerHTML = `<span class="time">${time}</span> ${SpreedlyUtils.escapeHtml(message)}`;
  elements.eventLog.appendChild(entry);
  elements.eventLog.scrollTop = elements.eventLog.scrollHeight;
}

function showFatalError(message) {
  elements.loadingState.classList.add('hidden');
  elements.workspace.classList.add('hidden');
  elements.errorState.classList.remove('hidden');
  elements.errorMessage.textContent = message;
}

/** Order total in cents, or null when the field isn't a positive dollar amount */
function getAmountCents() {
  const value = Number.parseFloat(elements.amount.value);
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }
  return Math.round(value * 100);
}

function getReferenceId() {
  const value = elements.reference.value.trim();
  return value || undefined;
}

/**
 * The Spreedly payment_method fields for tokenize(), built from the inputs: each non-empty
 * [data-pm-field] input under its field name, and the metadata rows with a key as `metadata`.
 */
function getPaymentMethodFields() {
  const fields = {};
  elements.paymentMethodFields.querySelectorAll('[data-pm-field]').forEach(input => {
    const value = input.value.trim();
    if (value) fields[input.dataset.pmField] = value;
  });

  const metadata = {};
  elements.metadataRows.querySelectorAll('.cap-metadata-row').forEach(row => {
    const key = row.querySelector('.cap-metadata-key').value.trim();
    if (key) metadata[key] = row.querySelector('.cap-metadata-value').value.trim();
  });
  if (Object.keys(metadata).length) fields.metadata = metadata;
  return fields;
}

function renderPaymentMethodPreview() {
  elements.paymentMethodPreview.textContent = JSON.stringify(getPaymentMethodFields(), null, 2);
}

function addMetadataRow() {
  const row = document.createElement('div');
  row.className = 'cap-metadata-row';

  const key = document.createElement('input');
  key.type = 'text';
  key.className = 'form-input cap-metadata-key';
  key.placeholder = 'key';
  key.setAttribute('aria-label', 'metadata key');

  const value = document.createElement('input');
  value.type = 'text';
  value.className = 'form-input cap-metadata-value';
  value.placeholder = 'value';
  value.setAttribute('aria-label', 'metadata value');

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'cap-link-btn';
  remove.textContent = 'Remove';
  remove.setAttribute('aria-label', 'Remove metadata key');
  remove.addEventListener('click', () => {
    row.remove();
    renderPaymentMethodPreview();
  });

  row.append(key, value, remove);
  elements.metadataRows.appendChild(row);
  return row;
}

function formatExpiry(expiresAt) {
  if (!expiresAt) return '—';
  return expiresAt instanceof Date ? expiresAt.toISOString() : String(expiresAt);
}

function getButtonOptions() {
  return {
    shape: elements.btnShape.value,
    size: elements.btnSize.value,
    theme: elements.btnTheme.value,
    width: elements.btnWidth.value,
  };
}

/** This page, so a mobile shopper comes back here and the approval is picked up after setup() */
function getRedirectURL() {
  return `${window.location.origin}${window.location.pathname}${window.location.search}`;
}

/** Signed auth details are single-use per checkout, so every new instance fetches fresh ones */
async function fetchAuthDetails() {
  const params = await SpreedlyUtils.fetchAuthParams();
  return {
    certificate_token: params.certificateToken,
    environment_key: params.environmentKey,
    nonce: params.nonce,
    signature: params.signature,
    timestamp: String(params.timestamp),
  };
}

function resetResult() {
  lastApproval = null;
  lastToken = null;
  lastGrantId = null;
  elements.resultCard.classList.add('hidden');
  elements.resultCard.classList.remove('success', 'error');
  elements.resultTitle.textContent = 'Payment method created';
  elements.resultCashtag.textContent = '—';
  elements.resultExpires.textContent = '—';
  elements.resultToken.textContent = '—';
  elements.resultGrant.textContent = '—';
  elements.resultTransaction.textContent = '—';
  elements.tokenizeBtn.disabled = true;
  elements.purchaseBtn.disabled = true;
}

function registerEvents(instance) {
  instance.on('cashAppReady', () => logEvent('cashAppReady', 'success'));

  // Pay Kit's approval, unmodified: the grant is at grants.payment.grantId.
  instance.on('cashAppApproved', approved => {
    lastApproval = approved;
    const cashtag = approved?.customerProfile?.cashtag;
    const grant = approved?.grants?.payment;
    logEvent(`cashAppApproved: ${cashtag || 'no cashtag'}`, 'success');
    elements.resultCard.classList.remove('hidden', 'error');
    elements.resultTitle.textContent = 'Approved — press Tokenize to create the payment method';
    elements.resultCashtag.textContent = cashtag || '—';
    elements.resultExpires.textContent = formatExpiry(grant?.expiresAt);
    elements.resultGrant.textContent = grant?.grantId || '—';
    elements.tokenizeBtn.disabled = false;
    SpreedlyUtils.showStatus('status-message', 'Approved in Cash App. Press Tokenize.', 'success');
  });

  instance.on('cashAppTokenGenerated', ({ token, grantId }) => {
    lastToken = token;
    lastGrantId = grantId;
    logEvent(`cashAppTokenGenerated: ${token}`, 'success');
    elements.resultCard.classList.remove('error');
    elements.resultCard.classList.add('success');
    elements.resultTitle.textContent = 'Payment method created';
    elements.resultToken.textContent = token;
    elements.resultGrant.textContent = grantId;
    elements.tokenizeBtn.disabled = true;
    elements.purchaseBtn.disabled = false;
    SpreedlyUtils.showStatus('status-message', 'Tokenized. Complete the purchase below.', 'success');
  });

  instance.on('cashAppDeclined', () => {
    logEvent('cashAppDeclined', 'error');
    SpreedlyUtils.showStatus('status-message', 'Declined in Cash App. Start a new checkout to try again.', 'error');
  });

  instance.on('cashAppDismissed', () => {
    logEvent('cashAppDismissed', 'info');
    SpreedlyUtils.showStatus('status-message', 'Cash App Pay was closed.', 'info');
  });

  instance.on('cashAppError', ({ code, message, details }) => {
    const reason = details?.errors?.[0]?.message;
    const text = reason ? `${code}: ${message} (${reason})` : `${code}: ${message}`;
    logEvent(`cashAppError ${text}`, 'error');
    SpreedlyUtils.showStatus('status-message', text, 'error');
  });
}

/** Destroys any current instance and starts a fresh checkout with the current controls */
async function mountCashAppPay() {
  // load() is async: a remount started meanwhile makes this one stale.
  const mountId = ++latestMountId;
  if (cashAppInstance) {
    cashAppInstance.destroy();
    cashAppInstance = null;
  }
  elements.container.innerHTML = '';
  resetResult();
  SpreedlyUtils.hideStatus('status-message');

  let authDetails;
  try {
    authDetails = await fetchAuthDetails();
  } catch (error) {
    if (mountId !== latestMountId) return;
    logEvent(`Auth params failed: ${error.message}`, 'error');
    SpreedlyUtils.showStatus('status-message', 'Could not fetch auth params.', 'error');
    return;
  }

  // ?cashAppScope=MMI_…|BRAND_… replaces the scope, for a gateway on another Afterpay account.
  const scopeId =
    new URLSearchParams(window.location.search).get('cashAppScope') || CASH_APP_MERCHANT_ID;

  let instance;
  try {
    instance = await window.SpreedlyCashAppPay.load({
      authDetails,
      merchantId: scopeId,
      button: getButtonOptions(),
      clientId: CASH_APP_CLIENT_ID,
      environment: 'sandbox',
      redirectURL: getRedirectURL(),
      referenceId: getReferenceId(),
      renderTarget: `#${CONTAINER_ID}`,
    });
  } catch (error) {
    if (mountId !== latestMountId) return;
    logEvent(`load() rejected: ${error.message}`, 'error');
    SpreedlyUtils.showStatus('status-message', error.message, 'error');
    return;
  }
  if (mountId !== latestMountId) {
    instance.destroy();
    return;
  }
  cashAppInstance = instance;
  // Before setup(): on a mobile redirect return the approval arrives right after it.
  registerEvents(instance);

  const { error: setupError } = await instance.setup();
  if (setupError || instance !== cashAppInstance) {
    return;
  }
  logEvent('setup() resolved', 'info');
  await beginCheckout();
}

async function beginCheckout() {
  const amount = getAmountCents();
  if (amount === null) {
    SpreedlyUtils.showStatus('status-message', 'Enter an order total greater than 0.', 'error');
    return;
  }
  const { error } = await cashAppInstance.beginCheckout({
    amount,
    currency: 'USD',
    referenceId: getReferenceId(),
  });
  if (!error) {
    logEvent(`beginCheckout({ amount: ${amount} })`, 'info');
  }
}

/**
 * Creates the Spreedly payment method for the last approval with the fields on the page. On
 * failure the approval stays usable: the page swaps in fresh auth details (each set works for one
 * request) so pressing Tokenize again retries without a new approval.
 */
async function tokenize() {
  if (!cashAppInstance || !lastApproval) return;

  const paymentMethod = getPaymentMethodFields();
  const instance = cashAppInstance;
  SpreedlyUtils.setButtonLoading('cap-tokenize-btn', true, 'Tokenizing...');
  logEvent(`tokenize() with ${Object.keys(paymentMethod).join(', ') || 'no fields'}`, 'info');
  const { error } = await instance.tokenize(lastApproval, paymentMethod);
  if (error && instance === cashAppInstance) {
    elements.resultCard.classList.add('error');
    // Before re-enabling the button, so a retry never reuses the spent nonce.
    try {
      instance.updateAuthDetails(await fetchAuthDetails());
      logEvent('updateAuthDetails() — press Tokenize to retry', 'info');
    } catch (authError) {
      logEvent(`Could not refresh auth details: ${authError.message}`, 'error');
    }
  }
  SpreedlyUtils.setButtonLoading('cap-tokenize-btn', false);
  elements.tokenizeBtn.disabled = !lastApproval || Boolean(lastToken);
}

function purchaseErrorMessage(error) {
  return (
    error?.error ||
    error?.transaction?.message ||
    error?.errors?.[0]?.message ||
    error?.message ||
    'Purchase failed'
  );
}

async function purchase() {
  if (!lastToken || !lastGrantId) return;
  const amount = getAmountCents();
  SpreedlyUtils.setButtonLoading('cap-purchase-btn', true);
  try {
    const { success, transaction } = await SpreedlyUtils.createCashAppPayPurchase({
      amount,
      grantId: lastGrantId,
      orderId: getReferenceId(),
      paymentMethodToken: lastToken,
    });
    if (!success) {
      throw { error: transaction?.message || `Purchase ${transaction?.state || 'failed'}` };
    }
    logEvent(`Purchase ${transaction.state}: ${transaction.token}`, 'success');
    elements.resultTransaction.textContent = `${transaction.token} · ${transaction.state}`;
    elements.resultTitle.textContent = `Paid ${SpreedlyUtils.formatCurrency(transaction.amount / 100)}`;
    SpreedlyUtils.showStatus('status-message', 'Purchase succeeded.', 'success');
  } catch (error) {
    const message = purchaseErrorMessage(error);
    logEvent(`Purchase failed: ${message}`, 'error');
    elements.resultCard.classList.add('error');
    SpreedlyUtils.showStatus('status-message', message, 'error');
    SpreedlyUtils.setButtonLoading('cap-purchase-btn', false);
    return;
  }
  SpreedlyUtils.setButtonLoading('cap-purchase-btn', false);
  elements.purchaseBtn.disabled = true;
}

function wireControls() {
  elements.amount.addEventListener('change', () => {
    if (cashAppInstance?.isInitialized()) beginCheckout();
  });
  elements.reference.addEventListener('change', () => {
    if (cashAppInstance?.isInitialized()) beginCheckout();
  });
  document.querySelectorAll('.cap-remount').forEach(control => {
    control.addEventListener('change', () => {
      logEvent('Button option changed — rebuilding', 'info');
      mountCashAppPay();
    });
  });
  // Metadata rows are added later, so listen on the container rather than on each input.
  elements.paymentMethodFields.addEventListener('input', renderPaymentMethodPreview);
  elements.addMetadataBtn.addEventListener('click', () => {
    addMetadataRow().querySelector('.cap-metadata-key').focus();
  });
  addMetadataRow();
  renderPaymentMethodPreview();
  elements.tokenizeBtn.addEventListener('click', tokenize);
  elements.purchaseBtn.addEventListener('click', purchase);
  elements.newCheckoutBtn.addEventListener('click', () => {
    const sdkType = encodeURIComponent(SpreedlyUtils.getSDKType());
    window.location.href = `${window.location.origin}/cash-app-pay/index.html?sdk=${sdkType}`;
  });
  window.addEventListener('beforeunload', () => cashAppInstance?.destroy());
}

function init() {
  initElements();

  SpreedlyUtils.loadSDKScript(async loadError => {
    if (loadError) {
      showFatalError('Failed to load the Spreedly SDK.');
      return;
    }
    if (typeof window.SpreedlyCashAppPay?.load !== 'function') {
      showFatalError(
        'This SDK build has no SpreedlyCashAppPay. Run the SDK locally (see the local-SDK toggle in shared/utils.js).'
      );
      return;
    }

    elements.loadingState.classList.add('hidden');
    elements.workspace.classList.remove('hidden');
    wireControls();
    await mountCashAppPay();
  });
}

document.addEventListener('DOMContentLoaded', init);
