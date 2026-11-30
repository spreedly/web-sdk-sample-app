/**
 * The Apple Pay demo's products, shared by the product page and the checkout page. Prices are small,
 * and the checkout page works out the total from this list, never from an amount in the URL.
 * The server's Apple Pay purchase route also refuses more than $15.00.
 */
(function () {
  const PRODUCTS = [
    { id: 'prod_1', name: 'Jacket', description: 'Lightweight zip hoodie', price: 1.0, emoji: '🧥' },
    { id: 'prod_2', name: 'Coffee Cup', description: 'Ceramic mug, 12oz', price: 1.5, emoji: '☕' },
    { id: 'prod_3', name: 'Sticker Pack', description: 'Vinyl, set of 5', price: 0.5, emoji: '✨' },
  ];
  const MAX_QUANTITY = 5; // per product, so a full cart is at most $15.00
  const MAX_TOTAL = 15; // the most the demo charges, in dollars

  const findProduct = id => PRODUCTS.find(p => p.id === id);

  /** Total in cents, so adding prices can't drift. */
  const totalCents = cart =>
    Object.entries(cart).reduce((sum, [id, qty]) => sum + Math.round(findProduct(id).price * 100) * qty, 0);

  /** The cart as a URL value, e.g. 'prod_1:2,prod_3:1'. */
  const toParam = cart =>
    Object.entries(cart)
      .map(([id, qty]) => `${id}:${qty}`)
      .join(',');

  /** Reads a cart URL value, keeping only known products and quantities from 1 to MAX_QUANTITY. */
  const fromParam = value => {
    const cart = {};
    String(value || '')
      .split(',')
      .forEach(item => {
        const [id, qtyText] = item.split(':');
        const qty = Number(qtyText);
        if (findProduct(id) && Number.isInteger(qty) && qty >= 1 && qty <= MAX_QUANTITY) {
          cart[id] = qty;
        }
      });
    return cart;
  };

  window.ApplePayDemoProducts = { PRODUCTS, MAX_QUANTITY, MAX_TOTAL, findProduct, totalCents, toParam, fromParam };
})();
