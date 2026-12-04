/**
 * The Cash App Pay demo's products, shared by the product page and the checkout page. The checkout
 * page works out the total from this list, never from an amount in the URL: Pay Kit locks the
 * request amount once the shopper starts, so the total is fixed before checkout opens.
 */
(function () {
  const PRODUCTS = [
    { id: 'prod_1', name: 'Jacket', description: 'Lightweight zip hoodie', price: 24.0, emoji: '🧥' },
    { id: 'prod_2', name: 'Coffee Cup', description: 'Ceramic mug, 12oz', price: 12.5, emoji: '☕' },
    { id: 'prod_3', name: 'Sticker Pack', description: 'Vinyl, set of 5', price: 4.5, emoji: '✨' },
  ];
  const MAX_QUANTITY = 5; // per product

  const findProduct = id => PRODUCTS.find(p => p.id === id);

  /** Total in cents, so adding prices can't drift. */
  const totalCents = cart =>
    Object.entries(cart).reduce(
      (sum, [id, qty]) => sum + Math.round(findProduct(id).price * 100) * qty,
      0
    );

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

  window.CashAppPayDemoProducts = {
    PRODUCTS,
    MAX_QUANTITY,
    findProduct,
    totalCents,
    toParam,
    fromParam,
  };
})();
