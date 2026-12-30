'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatPeso } from '@/lib/money';
import { addToCart } from '@/lib/cart';

type Addon = { id: string; name: string; price_cents: number };

export default function DrinkAddForm({
  productId,
  name,
  sizeLabel,
  priceCents,
  available,
  addons,
}: {
  productId: string;
  name: string;
  sizeLabel: string;
  priceCents: number;
  available: boolean;
  addons: Addon[];
}) {
  const router = useRouter();
  const [qty, setQty] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [added, setAdded] = useState(false);

  const addonCents = addons.filter((a) => selected.includes(a.id)).reduce((s, a) => s + a.price_cents, 0);
  const total = (priceCents + addonCents) * qty;

  function toggle(id: string) {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  function add() {
    addToCart({
      productId,
      name,
      priceCents,
      sizeLabel,
      quantity: qty,
      addonIds: selected,
      addonNames: addons.filter((a) => selected.includes(a.id)).map((a) => a.name),
      addonCents,
    });
    setAdded(true);
    setTimeout(() => router.push('/cart'), 400);
  }

  return (
    <>
      {addons.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="text-[13px] font-semibold text-[#F4EDE1]">Add-ons</div>
          {addons.map((a) => (
            <label
              key={a.id}
              className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg bg-shop-card px-3.5 py-3"
            >
              <input
                type="checkbox"
                checked={selected.includes(a.id)}
                onChange={() => toggle(a.id)}
                className="h-5 w-5 cursor-pointer accent-gold"
              />
              <span className="flex-grow text-sm text-[#F4EDE1]">{a.name}</span>
              <span className="text-[13px] font-semibold text-gold tabular-nums">
                +{formatPeso(a.price_cents)}
              </span>
            </label>
          ))}
        </div>
      )}

      <div className="sticky bottom-0 mt-auto flex items-center gap-3 border-t border-shop-line bg-shop-page py-3.5">
        <div className="flex shrink-0 items-center overflow-hidden rounded-lg border border-gold">
          <button
            type="button"
            aria-label="Decrease quantity"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            className="h-11 w-11 cursor-pointer border-none bg-shop-page text-lg text-gold focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold"
          >
            −
          </button>
          <span className="w-8 text-center text-[15px] font-semibold tabular-nums text-[#F4EDE1]">{qty}</span>
          <button
            type="button"
            aria-label="Increase quantity"
            onClick={() => setQty((q) => q + 1)}
            className="h-11 w-11 cursor-pointer border-none bg-shop-page text-lg text-gold focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold"
          >
            +
          </button>
        </div>
        <button
          type="button"
          onClick={add}
          disabled={!available}
          className="h-11 flex-grow cursor-pointer rounded-lg bg-gold text-sm font-semibold text-gold-on tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-not-allowed disabled:opacity-50"
        >
          {!available ? 'Sold out today' : added ? 'Added' : `Add · ${formatPeso(total)}`}
        </button>
      </div>
    </>
  );
}
