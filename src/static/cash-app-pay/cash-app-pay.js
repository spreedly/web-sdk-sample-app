/**
 * Cash App Pay Demo (checkout page)
 * Opened from the product page (index.html) with ?cart=; the total is priced from products.js and
 * fixed for the whole checkout, because Pay Kit rejects an amount change once the shopper has
 * started (UPDATE_REJECTED).
 *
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
const EC_CONTAINER_ID = 'cap-express-checkout-container';
const EC_DIALOG_ID = 'cap-ec-dialog';
const EC_DIALOG_CONTAINER_ID = 'cap-ec-dialog-container';

// Pay Kit clientId and payment scope, from GET /api/v1/cash-app-pay/config (set in the server's
// CASH_APP_CLIENT_ID_NEW / CASH_APP_MERCHANT_ID_NEW). The scope must contain the Cash App merchant
// that the Afterpay gateway's account maps to, or the purchase fails with
// PAYMENT_INVALID_SCOPE_MISMATCH.
let cashAppClientId = null;
let cashAppMerchantId = null;

let cashAppInstance = null;
let checkout = null;
let latestMountId = 0;
let lastApproval = null;
let lastToken = null;
let lastGrantId = null;
// Code of the last cashAppError; auth details are refreshed only after TOKENIZATION_FAILED.
let lastErrorCode = null;
// Fixed by the cart from the product page. Pay Kit rejects an amount change once the shopper has
// started (UPDATE_REJECTED), so this page never updates a request in place.
let cart = {};
let orderTotalCents = null;

const elements = {};

/** Initializes DOM element references */
function initElements() {
  elements.loadingState = document.getElementById('loading-state');
  elements.workspace = document.getElementById('cap-workspace');
  elements.errorState = document.getElementById('error-state');
  elements.errorMessage = document.getElementById('error-message');
  elements.emptyCart = document.getElementById('empty-cart-state');
  elements.amount = document.getElementById('cap-amount');
  elements.orderItems = document.getElementById('cap-order-items');
  elements.reference = document.getElementById('cap-reference');
  elements.paymentMethodFields = document.getElementById('cap-payment-method-fields');
  elements.metadataRows = document.getElementById('cap-metadata-rows');
  elements.addMetadataBtn = document.getElementById('cap-add-metadata-btn');
  elements.paymentMethodPreview = document.getElementById('cap-payment-method-preview');
  elements.btnLabel = document.getElementById('cap-btn-label');
  elements.btnTheme = document.getElementById('cap-btn-theme');
  elements.btnShape = document.getElementById('cap-btn-shape');
  elements.btnSize = document.getElementById('cap-btn-size');
  elements.btnWidth = document.getElementById('cap-btn-width');
  elements.container = document.getElementById(CONTAINER_ID);
  elements.ecContainer = document.getElementById(EC_CONTAINER_ID);
  elements.ecOpenBtn = document.getElementById('cap-ec-open-btn');
  elements.ecDialog = document.getElementById(EC_DIALOG_ID);
  elements.ecDisplayRow = document.getElementById('cap-ec-display-row');
  elements.placementSection = document.getElementById('cap-placement-section');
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
  elements.restartBtn = document.getElementById('cap-restart-btn');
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

/** Order total in cents, fixed by the cart, or null when there is no cart */
function getAmountCents() {
  return orderTotalCents;
}

/** The ?sdk= query that carries the chosen SDK bundle back to the product page */
function sdkQuery() {
  return new URLSearchParams({ sdk: SpreedlyUtils.getSDKType() }).toString();
}

/**
 * Reads the cart from the product page (?cart=). It is priced from products.js, never from an
 * amount in the URL. Returns false when there is no valid cart.
 */
function applyCartFromProductPage() {
  const { fromParam, findProduct, totalCents } = window.CashAppPayDemoProducts;
  cart = fromParam(new URLSearchParams(window.location.search).get('cart'));
  const entries = Object.entries(cart);
  if (!entries.length) {
    orderTotalCents = null;
    return false;
  }
  orderTotalCents = totalCents(cart);
  elements.orderItems.replaceChildren(
    ...entries.map(([id, qty]) => {
      const product = findProduct(id);
      const row = document.createElement('div');
      row.className = 'order-item';
      row.innerHTML =
        '<div class="order-item-name"><span></span><span></span><span class="order-item-qty"></span></div><span></span>';
      const [emoji, name, qtyLabel] = row.querySelectorAll('.order-item-name span');
      emoji.textContent = product.emoji;
      name.textContent = product.name;
      qtyLabel.textContent = `× ${qty}`;
      row.lastElementChild.textContent = SpreedlyUtils.formatCurrency(
        (Math.round(product.price * 100) * qty) / 100
      );
      return row;
    })
  );
  elements.amount.textContent = SpreedlyUtils.formatCurrency(orderTotalCents / 100);
  return true;
}

/** Points the page's links back at the product page, keeping the chosen SDK bundle */
function wireProductLinks() {
  const productsUrl = `./index.html?${sdkQuery()}`;
  ['back-link', 'cap-change-products', 'cap-products-link', 'empty-cart-link'].forEach(id => {
    const link = document.getElementById(id);
    if (link) link.href = productsUrl;
  });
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
  const options = {
    shape: elements.btnShape.value,
    size: elements.btnSize.value,
    theme: elements.btnTheme.value,
    width: elements.btnWidth.value,
  };
  // The default label is left out, so the page still renders on an SDK build that predates `label`.
  if (elements.btnLabel.value !== 'cashAppPay') {
    options.label = elements.btnLabel.value;
  }
  return options;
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
    if (approved?.referenceId) {
      logEvent(
        `Merchant got the referenceId back on approve: "${approved.referenceId}" (from Pay Kit's approval payload, approved.referenceId)`,
        'success'
      );
    } else {
      logEvent(
        'No referenceId on approve: the approval payload had none (approved.referenceId is undefined)',
        'info'
      );
    }
    elements.resultCard.classList.remove('hidden', 'error');
    elements.resultTitle.textContent = 'Approved — press Tokenize to create the payment method';
    elements.resultCashtag.textContent = cashtag || '—';
    elements.resultExpires.textContent = formatExpiry(grant?.expiresAt);
    // The grant ID stays out of the DOM; the page only shows that one was issued.
    elements.resultGrant.textContent = grant?.grantId ? 'Generated' : '—';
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
    elements.resultGrant.textContent = grantId ? 'Generated' : '—';
    elements.tokenizeBtn.disabled = true;
    elements.purchaseBtn.disabled = false;
    SpreedlyUtils.showStatus('status-message', 'Tokenized. Complete the purchase below.', 'success');
  });

  instance.on('cashAppDeclined', () => {
    logEvent('cashAppDeclined', 'error');
    SpreedlyUtils.showStatus(
      'status-message',
      'Declined in Cash App. Press Restart Cash App Pay to try again.',
      'error'
    );
  });

  instance.on('cashAppDismissed', () => {
    logEvent('cashAppDismissed', 'info');
    SpreedlyUtils.showStatus('status-message', 'Cash App Pay was closed.', 'info');
  });

  instance.on('cashAppError', ({ code, message, details }) => {
    lastErrorCode = code;
    const reason = details?.errors?.[0]?.message;
    const text = reason ? `${code}: ${message} (${reason})` : `${code}: ${message}`;
    logEvent(`cashAppError ${text}`, 'error');
    SpreedlyUtils.showStatus('status-message', text, 'error');
  });
}

function placement() {
  return document.querySelector('input[name="cap-placement"]:checked')?.value || 'standalone';
}

function ecDisplay() {
  return document.querySelector('input[name="cap-ec-display"]:checked')?.value || 'embedded';
}

function payButtonText() {
  return `Pay $${(getAmountCents() / 100).toFixed(2)}`;
}

function showPlacement() {
  const inForm = placement() === 'express-checkout';
  const embedded = ecDisplay() === 'embedded';
  elements.container.classList.toggle('hidden', inForm);
  elements.ecContainer.classList.toggle('hidden', !inForm || !embedded);
  elements.ecOpenBtn.classList.toggle('hidden', !inForm || embedded);
  elements.ecDisplayRow.classList.toggle('hidden', !inForm);
  if (!inForm || embedded) elements.ecDialog.classList.add('hidden');
}

/** Inside the Express Checkout form by default on that bundle; ?placement=standalone opts out. */
function initPlacement() {
  const available = typeof window.SpreedlyExpressCheckout === 'function';
  const requested = new URLSearchParams(window.location.search).get('placement');
  const initial = available && requested !== 'standalone' ? 'express-checkout' : 'standalone';
  document.querySelectorAll('input[name="cap-placement"]').forEach(radio => {
    radio.checked = radio.value === initial;
  });
  elements.placementSection.classList.toggle('hidden', !available);
  showPlacement();
}

function expressCheckoutOptions() {
  const scopeId =
    new URLSearchParams(window.location.search).get('cashAppScope') || cashAppMerchantId;
  return {
    parentContainerId: ecDisplay() === 'dialog' ? EC_DIALOG_CONTAINER_ID : EC_CONTAINER_ID,
    uiConfig: { textConfig: { title: 'Payment details', submitBtnText: payButtonText() } },
    cashApp: {
      amount: getAmountCents(),
      button: getButtonOptions(),
      clientId: cashAppClientId,
      currency: 'USD',
      environment: 'sandbox',
      scopeId,
      redirectURL: getRedirectURL(),
      referenceId: getReferenceId(),
    },
  };
}

/**
 * The reference ID is part of the Cash App request, which Pay Kit won't update once the shopper
 * has started. So changing it rebuilds the checkout with a fresh request instead.
 */
function onReferenceChange() {
  logEvent('Reference ID changed — rebuilding', 'info');
  mountCheckout();
}

async function mountCheckout() {
  showPlacement();
  if (placement() === 'express-checkout') {
    await mountExpressCheckout();
    return;
  }
  if (checkout) {
    checkout.close(true);
    checkout = null;
  }
  await mountCashAppPay();
}

async function mountExpressCheckout() {
  const mountId = ++latestMountId;
  if (cashAppInstance) {
    cashAppInstance.destroy();
    cashAppInstance = null;
  }
  if (checkout) {
    checkout.close(true);
    checkout = null;
  }
  elements.container.innerHTML = '';
  elements.ecContainer.innerHTML = '';
  document.getElementById(EC_DIALOG_CONTAINER_ID).innerHTML = '';
  elements.ecDialog.classList.add('hidden');
  resetResult();
  SpreedlyUtils.hideStatus('status-message');
  showPlacement();

  let authDetails;
  try {
    authDetails = await fetchAuthDetails();
  } catch (error) {
    if (mountId !== latestMountId) return;
    logEvent(`Auth params failed: ${error.message}`, 'error');
    SpreedlyUtils.showStatus('status-message', 'Could not fetch auth params.', 'error');
    return;
  }
  if (mountId !== latestMountId) return;

  checkout = new window.SpreedlyExpressCheckout(authDetails);
  if (typeof checkout.tokenizeCashApp !== 'function') {
    checkout.close(true);
    checkout = null;
    SpreedlyUtils.showStatus(
      'status-message',
      'This Express Checkout build has no cashApp option yet. Run checkout-web-sdk locally.',
      'error'
    );
    return;
  }

  registerEvents(checkout);
  checkout.on('ready', () => logEvent('Express Checkout form ready'));
  checkout.on('tokenGenerated', response => {
    const token = response?.tokenResponse?.payment_method?.token;
    logEvent(token ? `tokenGenerated — card ${token}` : 'tokenGenerated', 'info');
  });
  checkout.on('error', error => {
    logEvent(`Express Checkout error: ${JSON.stringify(error)}`, 'error');
  });

  if (ecDisplay() === 'embedded') {
    openExpressCheckout();
  } else {
    logEvent('Press Open payment form to show the merchant dialog', 'info');
  }
}

function openExpressCheckout() {
  if (!checkout) return;
  if (ecDisplay() === 'dialog') {
    elements.ecDialog.classList.remove('hidden');
    logEvent('Merchant dialog opened');
  }
  checkout.expressCheckout(expressCheckoutOptions());
}

function closeDialog() {
  if (!elements.ecDialog || elements.ecDialog.classList.contains('hidden')) return;
  checkout?.close();
  elements.ecDialog.classList.add('hidden');
  logEvent('Merchant dialog closed');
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
    new URLSearchParams(window.location.search).get('cashAppScope') || cashAppMerchantId;

  let instance;
  try {
    instance = await window.SpreedlyCashAppPay.load({
      authDetails,
      scopeId,
      button: getButtonOptions(),
      clientId: cashAppClientId,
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
  registerEvents(instance);

  const { error: setupError } = await instance.setup();
  if (setupError || instance !== cashAppInstance) {
    return;
  }
  logEvent('setup() resolved', 'info');
  if (lastApproval) {
    // redirectURL page: already approved, so no beginCheckout().
    logEvent('Approval reported on return — no beginCheckout(); press Tokenize', 'info');
    return;
  }
  await beginCheckout();
}

/** Starts a new Cash App request for the same cart, e.g. after a decline. */
async function restartCashAppPay() {
  resetResult();
  SpreedlyUtils.hideStatus('status-message');
  if (placement() === 'express-checkout') {
    if (!checkout) return;
    checkout.restartCashApp();
    logEvent('restartCashApp()', 'info');
    return;
  }
  if (!cashAppInstance) return;
  cashAppInstance.restart();
  logEvent('restart()', 'info');
  await beginCheckout();
}

/** Starts the Cash App request once, with the cart's total. It is never updated in place. */
async function beginCheckout() {
  const amount = getAmountCents();
  if (amount === null) {
    SpreedlyUtils.showStatus('status-message', 'Your cart is empty.', 'error');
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
  const inForm = placement() === 'express-checkout';
  const target = inForm ? checkout : cashAppInstance;
  if (!target || !lastApproval) return;

  const paymentMethod = getPaymentMethodFields();
  lastErrorCode = null;
  SpreedlyUtils.setButtonLoading('cap-tokenize-btn', true, 'Tokenizing...');
  logEvent(`tokenize() with ${Object.keys(paymentMethod).join(', ') || 'no fields'}`, 'info');
  const { error } = inForm
    ? await target.tokenizeCashApp(lastApproval, paymentMethod)
    : await target.tokenize(lastApproval, paymentMethod);
  const stillCurrent = inForm ? target === checkout : target === cashAppInstance;
  if (error && stillCurrent && lastErrorCode === 'TOKENIZATION_FAILED') {
    elements.resultCard.classList.add('error');
    // Before re-enabling the button, so a retry never reuses the spent nonce.
    try {
      target.updateAuthDetails(await fetchAuthDetails());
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
  elements.reference.addEventListener('change', onReferenceChange);
  document.querySelectorAll('.cap-remount').forEach(control => {
    control.addEventListener('change', () => {
      logEvent('Button option changed — rebuilding', 'info');
      mountCheckout();
    });
  });
  document
    .querySelectorAll('input[name="cap-placement"], input[name="cap-ec-display"]')
    .forEach(radio => radio.addEventListener('change', () => mountCheckout()));
  elements.ecOpenBtn.addEventListener('click', openExpressCheckout);
  document.getElementById('cap-ec-dialog-close').addEventListener('click', closeDialog);
  elements.ecDialog.addEventListener('click', event => {
    if (event.target === elements.ecDialog) closeDialog();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeDialog();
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
  elements.restartBtn.addEventListener('click', restartCashAppPay);
  elements.newCheckoutBtn.addEventListener('click', () => {
    // Same cart, without Cash App's cash_request_id, so a fresh request starts.
    const params = new URLSearchParams({
      sdk: SpreedlyUtils.getSDKType(),
      cart: window.CashAppPayDemoProducts.toParam(cart),
    });
    window.location.href = `${window.location.origin}/cash-app-pay/checkout.html?${params}`;
  });
  window.addEventListener('beforeunload', () => {
    cashAppInstance?.destroy();
    checkout?.close(true);
  });
}

/** Pay Kit's clientId and the default payment scope, from the server */
async function loadCashAppConfig() {
  const { data } = await axios.get(`${SpreedlyUtils.API_BASE_URL}/cash-app-pay/config`);
  cashAppClientId = data.clientId;
  cashAppMerchantId = data.merchantId;
  return data.configured;
}

async function init() {
  initElements();
  wireProductLinks();

  // No cart, no checkout: Pay Kit is never started.
  if (!applyCartFromProductPage()) {
    elements.loadingState.classList.add('hidden');
    elements.emptyCart.classList.remove('hidden');
    return;
  }

  let configured;
  try {
    configured = await loadCashAppConfig();
  } catch (error) {
    showFatalError('Could not load the Cash App Pay settings from the server.');
    return;
  }
  if (!configured) {
    showFatalError(
      'This server has no Cash App Pay settings. Set CASH_APP_CLIENT_ID_NEW and CASH_APP_MERCHANT_ID_NEW.'
    );
    return;
  }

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
    initPlacement();
    wireControls();
    await mountCheckout();
  });
}

document.addEventListener('DOMContentLoaded', init);
