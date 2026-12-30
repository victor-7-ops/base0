'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { formatPeso } from '@/lib/money';
import { type CartItem, readCart, cartTotalCents, clearCart, getIdempotencyKey } from '@/lib/cart';

type Slot = { slot: string; capacity: number; booked: number };

export default function CheckoutPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [locationId, setLocationId] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsLoaded, setSlotsLoaded] = useState(false);
  const [slotStart, setSlotStart] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setItems(readCart());
    (async () => {
      const { data: location } = await supabase
        .from('locations')
        .select('id')
        .eq('kind', 'shop')
        .eq('active', true)
        .limit(1)
        .single();
      if (!location) return;
      setLocationId(location.id);
      const { data } = await supabase.rpc('public_available_slots', { p_location_id: location.id });
      setSlots(data ?? []);
      setSlotsLoaded(true);
    })();
  }, [supabase]);

  const total = cartTotalCents(items);

  async function placeOrder() {
    if (!locationId || !slotStart) return;
    setPlacing(true);
    setError(null);
    const { data, error: rpcErr } = await supabase.rpc('public_place_order', {
      p_location_id: locationId,
      p_customer_name: name,
      p_customer_mobile: mobile,
      p_pickup_slot: slotStart,
      p_items: items.map((i) => ({
        product_id: i.productId,
        quantity: i.quantity,
        addon_ids: i.addonIds,
      })),
      p_idempotency_key: getIdempotencyKey(),
    });
    setPlacing(false);
    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }
    const row = data?.[0];
    if (row) {
      clearCart();
      // Fire-and-forget — a Telegram hiccup should never block the customer
      // from seeing their order confirmed.
      fetch('/api/telegram/notify-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: row.order_id, notifyToken: row.notify_token }),
      }).catch(() => {});
      router.push(`/order/${row.order_id}`);
    }
  }

  if (items.length === 0) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-shop-page px-5 text-center text-shop-ink">
        <p className="font-display text-2xl font-semibold text-[#F4EDE1]">Nothing here yet</p>
        <p className="text-sm text-shop-muted">
          Your order is empty. Have a look at what we&rsquo;re pouring today.
        </p>
        <Link
          href="/menu"
          className="mt-2 flex h-[50px] w-full max-w-xs cursor-pointer items-center justify-center rounded-lg bg-gold text-sm font-semibold text-gold-on focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          Browse the menu
        </Link>
      </main>
    );
  }

  if (slotsLoaded && slots.length === 0) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-shop-page px-9 text-center text-shop-ink">
        <p className="font-display text-[28px] font-semibold leading-tight text-[#F4EDE1]">
          We&rsquo;re closed
          <br />
          right now
        </p>
        <p className="text-sm leading-relaxed text-shop-muted">
          Online orders aren&rsquo;t open today. Set hours in admin settings once you&rsquo;re ready
          to take them.
        </p>
        <div className="rounded-lg border border-shop-line bg-shop-card p-3.5">
          <p className="text-xs leading-relaxed text-shop-muted">
            You can still browse the menu — you just can&rsquo;t order until we open.
          </p>
        </div>
        <Link
          href="/menu"
          className="mt-2 flex h-[50px] w-full max-w-xs cursor-pointer items-center justify-center rounded-lg border-[1.5px] border-gold text-sm font-semibold text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          View the menu
        </Link>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col gap-4 bg-shop-page px-5 py-5 text-shop-ink">
      <Link href="/cart" className="text-sm font-semibold text-[#F4EDE1]">
        ← Cart
      </Link>
      <h1 className="font-display text-2xl font-semibold text-[#F4EDE1]">Checkout</h1>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="name" className="text-xs font-semibold text-shop-muted">
          Name *
        </label>
        <input
          id="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          className="h-11 rounded-lg border border-shop-line bg-shop-card px-3 text-sm text-[#F4EDE1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="mobile" className="text-xs font-semibold text-shop-muted">
          Mobile number — optional, for loyalty stamps
        </label>
        <input
          id="mobile"
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
          className="h-11 rounded-lg border border-shop-line bg-shop-card px-3 text-sm text-[#F4EDE1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        />
        <Link href="/privacy" className="text-xs font-semibold text-gold underline">
          How we use your info
        </Link>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-shop-muted">Collection time</span>
        {slots.length === 0 && (
          <p className="text-xs text-shop-danger">Online ordering is closed today.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {slots.map((s) => {
            const full = s.booked >= s.capacity;
            const isActive = slotStart === s.slot;
            const label = new Date(s.slot).toLocaleTimeString('en-PH', {
              hour: 'numeric',
              minute: '2-digit',
              timeZone: 'Asia/Manila',
            });
            return (
              <button
                key={s.slot}
                type="button"
                disabled={full}
                onClick={() => setSlotStart(s.slot)}
                className={`h-10 cursor-pointer rounded-full px-3.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-not-allowed disabled:line-through disabled:opacity-40 ${
                  isActive ? 'bg-gold font-semibold text-gold-on' : 'border border-shop-line bg-shop-card text-[#F4EDE1]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-auto flex flex-col gap-2 border-t border-shop-line pt-4">
        {error && (
          <div role="alert" className="text-xs font-semibold text-shop-danger">
            {error}
          </div>
        )}
        <button
          type="button"
          disabled={placing || !name.trim() || !slotStart}
          onClick={placeOrder}
          className="flex h-12 cursor-pointer items-center justify-between rounded-lg bg-gold px-4 text-sm font-semibold text-gold-on disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          <span>{placing ? 'Placing…' : 'Place order'}</span>
          <span className="tabular-nums">{formatPeso(total)}</span>
        </button>
      </div>
    </main>
  );
}
