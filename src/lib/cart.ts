'use client';

export type CartItem = {
  key: string;
  productId: string;
  name: string;
  priceCents: number;
  sizeLabel: string;
  quantity: number;
  addonIds: string[];
  addonNames: string[];
  addonCents: number;
};

const KEY = 'base0_cart';
const IDEMPOTENCY_KEY = 'base0_checkout_key';

/**
 * Phase 5 Task 3a: one token per checkout attempt, not per cart. Minted on
 * first read, reused across retries (a dropped response, a page reload), and
 * cleared only once an order actually lands -- a genuinely new order after
 * that gets a fresh key.
 */
export function getIdempotencyKey(): string {
  if (typeof window === 'undefined') return crypto.randomUUID();
  let key = localStorage.getItem(IDEMPOTENCY_KEY);
  if (!key) {
    key = crypto.randomUUID();
    localStorage.setItem(IDEMPOTENCY_KEY, key);
  }
  return key;
}

export function clearIdempotencyKey() {
  localStorage.removeItem(IDEMPOTENCY_KEY);
}

export function readCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch (err) {
    console.warn('base0: corrupted cart in localStorage, resetting', err);
    return [];
  }
}

export function writeCart(items: CartItem[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new Event('base0-cart-changed'));
}

export function addToCart(item: Omit<CartItem, 'key'>) {
  const items = readCart();
  const key = `${item.productId}:${item.addonIds.slice().sort().join(',')}`;
  const existing = items.find((i) => i.key === key);
  if (existing) {
    existing.quantity += item.quantity;
  } else {
    items.push({ ...item, key });
  }
  writeCart(items);
}

export function removeFromCart(key: string) {
  writeCart(readCart().filter((i) => i.key !== key));
}

export function setQuantity(key: string, quantity: number) {
  if (quantity <= 0) return removeFromCart(key);
  writeCart(readCart().map((i) => (i.key === key ? { ...i, quantity } : i)));
}

export function clearCart() {
  writeCart([]);
  clearIdempotencyKey();
}

export function cartTotalCents(items: CartItem[]) {
  return items.reduce((sum, i) => sum + (i.priceCents + i.addonCents) * i.quantity, 0);
}
