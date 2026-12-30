'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatPeso } from '@/lib/money';
import { type CartItem, readCart, setQuantity, removeFromCart, cartTotalCents } from '@/lib/cart';

export default function CartPage() {
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    const load = () => setItems(readCart());
    load();
    window.addEventListener('base0-cart-changed', load);
    return () => window.removeEventListener('base0-cart-changed', load);
  }, []);

  const total = cartTotalCents(items);

  return (
    <main className="flex min-h-screen flex-col bg-shop-page text-shop-ink">
      <div className="flex items-center justify-between gap-3 border-b border-shop-line bg-shop-card px-5 py-4">
        <Link href="/menu" className="text-sm font-semibold text-[#F4EDE1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
          ← Menu
        </Link>
        <span className="text-sm font-semibold text-[#F4EDE1]">Your order</span>
      </div>

      <div className="flex flex-grow flex-col gap-2.5 px-5 py-4">
        {items.length === 0 && (
          <p className="text-sm text-shop-muted">Your cart is empty. Add a drink from the menu.</p>
        )}
        {items.map((i) => (
          <div key={i.key} className="flex items-center gap-3 rounded-lg bg-shop-card p-3">
            <div className="min-w-0 flex-grow">
              <div className="text-sm font-semibold text-[#F4EDE1]">{i.name}</div>
              {i.addonNames.length > 0 && (
                <div className="text-xs text-shop-muted">{i.addonNames.join(', ')}</div>
              )}
              <div className="mt-1 text-xs font-semibold text-gold tabular-nums">
                {formatPeso((i.priceCents + i.addonCents) * i.quantity)}
              </div>
            </div>
            <div className="flex shrink-0 items-center overflow-hidden rounded-lg border border-gold">
              <button
                type="button"
                aria-label={`Remove one ${i.name}`}
                onClick={() => setQuantity(i.key, i.quantity - 1)}
                className="h-11 w-11 cursor-pointer border-none bg-shop-page text-lg text-gold focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold"
              >
                −
              </button>
              <span className="w-8 text-center text-[15px] font-semibold tabular-nums text-[#F4EDE1]">
                {i.quantity}
              </span>
              <button
                type="button"
                aria-label={`Add one more ${i.name}`}
                onClick={() => setQuantity(i.key, i.quantity + 1)}
                className="h-11 w-11 cursor-pointer border-none bg-shop-page text-lg text-gold focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold"
              >
                +
              </button>
            </div>
            <button
              type="button"
              aria-label={`Remove ${i.name}`}
              onClick={() => removeFromCart(i.key)}
              className="shrink-0 cursor-pointer text-xs font-semibold text-shop-danger focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              Remove
            </button>
          </div>
        ))}
      </div>

      {items.length > 0 && (
        <div className="border-t border-shop-line bg-[#120F0C] px-5 py-4">
          <Link
            href="/checkout"
            className="flex h-12 cursor-pointer items-center justify-between rounded-lg bg-gold px-4 text-sm font-semibold text-gold-on focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          >
            <span>Checkout</span>
            <span className="tabular-nums">{formatPeso(total)}</span>
          </Link>
        </div>
      )}
    </main>
  );
}
