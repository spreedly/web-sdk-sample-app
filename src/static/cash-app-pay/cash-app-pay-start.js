/**
 * Cash App Pay product page: pick some products, then Proceed opens checkout.html with the cart.
 * The checkout page prices the cart itself from products.js, and its total stays fixed because
 * Pay Kit rejects an amount change once the shopper has started.
 *
 * The ?sdk= bundle chosen on the landing page is passed on unchanged.
 */

const { PRODUCTS, MAX_QUANTITY, findProduct, totalCents, toParam } = window.CashAppPayDemoProducts;

const CHECKOUT_PAGE = './checkout.html';

const sdkType = SpreedlyUtils.getSDKType();
const cart = {}; // { productId: quantity }

const $ = id => document.getElementById(id);

const cartTotalCents = () => totalCents(cart);

function renderProducts() {
  const grid = $('products-grid');
  grid.replaceChildren(
    ...PRODUCTS.map(product => {
      const qty = cart[product.id] || 0;
      const card = document.createElement('div');
      card.className = `product-card${qty ? ' selected' : ''}`;
      card.innerHTML = `
        <div class="product-image"></div>
        <div class="product-name"></div>
        <div class="product-description"></div>
        <div class="product-price"></div>
        <div class="product-quantity">
          <button type="button" class="quantity-btn" data-delta="-1" aria-label="Remove one">−</button>
          <span class="quantity-value"></span>
          <button type="button" class="quantity-btn" data-delta="1" aria-label="Add one">+</button>
        </div>`;
      card.querySelector('.product-image').textContent = product.emoji;
      card.querySelector('.product-name').textContent = product.name;
      card.querySelector('.product-description').textContent = product.description;
      card.querySelector('.product-price').textContent = SpreedlyUtils.formatCurrency(product.price);
      card.querySelector('.quantity-value').textContent = String(qty);
      card.querySelector('[data-delta="-1"]').disabled = qty === 0;
      card.querySelector('[data-delta="1"]').disabled = qty >= MAX_QUANTITY;
      card.querySelectorAll('.quantity-btn').forEach(button =>
        button.addEventListener('click', () => updateQuantity(product.id, Number(button.dataset.delta)))
      );
      return card;
    })
  );
}

function updateQuantity(productId, delta) {
  const qty = Math.min(MAX_QUANTITY, Math.max(0, (cart[productId] || 0) + delta));
  if (qty === 0) {
    delete cart[productId];
  } else {
    cart[productId] = qty;
  }
  renderProducts();
  updateSummary();
}

function updateSummary() {
  const hasItems = Object.keys(cart).length > 0;
  $('cart-summary').classList.toggle('hidden', !hasItems);
  if (hasItems) {
    $('cart-items').replaceChildren(
      ...Object.entries(cart).map(([id, qty]) => {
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
    $('cart-total').textContent = SpreedlyUtils.formatCurrency(cartTotalCents() / 100);
  }
  updateProceed();
}

function updateProceed() {
  const hasItems = Object.keys(cart).length > 0;
  $('proceed').disabled = !hasItems;
  $('proceed-hint').textContent = hasItems
    ? `Total ${SpreedlyUtils.formatCurrency(cartTotalCents() / 100)}.`
    : 'Add at least one product.';
}

function proceed() {
  if (!Object.keys(cart).length) {
    return;
  }
  const params = new URLSearchParams({ sdk: sdkType, cart: toParam(cart) });
  window.location.href = `${CHECKOUT_PAGE}?${params}`;
}

document.addEventListener('DOMContentLoaded', () => {
  $('sdk-badge').textContent = `Cash App Pay · ${sdkType === 'express-checkout' ? 'Express Checkout' : 'Hosted Fields'}`;
  $('proceed').addEventListener('click', proceed);
  renderProducts();
  updateSummary();
});
