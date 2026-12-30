'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { createStaffOrder } from '@/lib/actions/orders';
import { formatPeso } from '@/lib/money';

export type KioskCategory = { id: string; name: string; size_label: string; sort_order: number };
export type KioskProduct = {
  id: string;
  category_id: string;
  name: string;
  price_cents: number;
  image_url: string | null;
  available: boolean;
};

export type KioskAddon = {
  id: string;
  name: string;
  price_cents: number;
  has_options: boolean;
  addon_options: { id: string; name: string; sort_order: number }[];
};

// One drink's add-on picks: either toggled on (no options) or a chosen
// option id (has_options, e.g. which flavor pump).
type LineAddon = { addonId: string; optionId: string | null };
type Line = { product: KioskProduct; quantity: number; addons: LineAddon[] };

const MOBILE_RE = /^(09|\+639)[0-9]{9}$/;
const EXIT_HOLD_MS = 1500;

export default function KioskApp({
  staffId,
  locationId,
  categories,
  products,
  addons,
  gcashAccountName,
  gcashAccountNumber,
  gcashQrUrl,
}: {
  staffId: string;
  locationId: string;
  categories: KioskCategory[];
  products: KioskProduct[];
  addons: KioskAddon[];
  gcashAccountName: string | null;
  gcashAccountNumber: string | null;
  gcashQrUrl: string | null;
}) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [activeCategory, setActiveCategory] = useState(categories[0]?.id ?? '');
  const [lines, setLines] = useState<Record<string, { quantity: number; addons: LineAddon[] }>>(
    {},
  );
  const [openAddonsFor, setOpenAddonsFor] = useState<string | null>(null);
  const [mobile, setMobile] = useState('');
  const [showMobilePrompt, setShowMobilePrompt] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentCode, setSentCode] = useState<string | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Phase 5 Task 3a: one token per order attempt. Reused across a failed
  // send retry (same lines still on screen); reset once the lines are
  // cleared, so the next real order gets a fresh one.
  const idempotencyKey = useRef<string | null>(null);

  const category = categories.find((c) => c.id === activeCategory);
  const categoryProducts = products
    .filter((p) => p.category_id === activeCategory)
    .sort((a, b) => a.name.localeCompare(b.name));

  function lineAddonCents(line: { addons: LineAddon[] }) {
    return line.addons.reduce((sum, a) => sum + (addons.find((x) => x.id === a.addonId)?.price_cents ?? 0), 0);
  }

  const orderLines: Line[] = Object.entries(lines)
    .filter(([, l]) => l.quantity > 0)
    .map(([productId, l]) => ({
      product: products.find((p) => p.id === productId)!,
      quantity: l.quantity,
      addons: l.addons,
    }));
  const totalCents = orderLines.reduce(
    (sum, l) => sum + (l.product.price_cents + lineAddonCents(l)) * l.quantity,
    0,
  );

  function addOne(product: KioskProduct) {
    if (!product.available) return;
    setLines((cur) => ({
      ...cur,
      [product.id]: {
        quantity: (cur[product.id]?.quantity ?? 0) + 1,
        addons: cur[product.id]?.addons ?? [],
      },
    }));
  }
  function setQty(productId: string, quantity: number) {
    setLines((cur) => ({
      ...cur,
      [productId]: { quantity: Math.max(0, quantity), addons: cur[productId]?.addons ?? [] },
    }));
  }
  function toggleAddon(productId: string, addonId: string, optionId: string | null = null) {
    setLines((cur) => {
      const line = cur[productId];
      if (!line) return cur;
      const exists = line.addons.find((a) => a.addonId === addonId);
      const addons = exists
        ? line.addons.filter((a) => a.addonId !== addonId)
        : [...line.addons, { addonId, optionId }];
      return { ...cur, [productId]: { ...line, addons } };
    });
  }

  function startExitHold() {
    holdTimer.current = setTimeout(() => router.push('/admin'), EXIT_HOLD_MS);
  }
  function cancelExitHold() {
    if (holdTimer.current) clearTimeout(holdTimer.current);
  }

  async function sendOrder() {
    if (orderLines.length === 0 || sending) return;
    setSending(true);
    try {
      const mobileValid = MOBILE_RE.test(mobile);
      if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();

      // AUDIT-11 finding 3: prices now come from the server's own read of
      // `products`/`addons` at insert time (staff_create_order), not from
      // whatever this screen happened to have in memory — a stale or
      // fabricated client price can no longer reach the order.
      const { order, error } = await createStaffOrder(supabase, {
        locationId,
        source: 'kiosk',
        customerMobile: mobileValid ? mobile : null,
        items: orderLines.map((l) => ({
          product_id: l.product.id,
          quantity: l.quantity,
          addons: l.addons.map((a) => ({ addon_id: a.addonId, option_id: a.optionId })),
        })),
        idempotencyKey: idempotencyKey.current,
      });
      if (error || !order) throw new Error(error ?? 'Could not create the order.');

      // One stamp per order, counted against the mobile number (HANDOFF.md).
      // AUDIT-4 H-4: used to insert here, before payment — voided/declined/
      // expired orders kept their stamp. The `orders_loyalty_stamp_on_paid`
      // trigger now does this on the → paid transition, for both this path
      // and web orders (H-3), and removes it again if a paid order is voided.

      setSentCode(order.short_code);
    } finally {
      setSending(false);
    }
  }

  function startNewOrder() {
    setLines({});
    setMobile('');
    setShowMobilePrompt(false);
    setSentCode(null);
    idempotencyKey.current = null;
  }

  if (sentCode) {
    return (
      <KioskDone
        code={sentCode}
        onDone={startNewOrder}
        gcashAccountName={gcashAccountName}
        gcashAccountNumber={gcashAccountNumber}
        gcashQrUrl={gcashQrUrl}
      />
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-shop-page font-sans text-shop-ink">
      {/* Category rail */}
      <nav className="flex w-48 shrink-0 flex-col border-r border-shop-line bg-shop-card">
        <div
          className="flex select-none justify-center border-b border-shop-line py-5"
          onPointerDown={startExitHold}
          onPointerUp={cancelExitHold}
          onPointerLeave={cancelExitHold}
        >
          <span className="font-display text-xl font-semibold text-shop-ink">Base 0</span>
        </div>
        <div className="flex flex-col gap-1.5 p-3">
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c.id === activeCategory}
              onClick={() => setActiveCategory(c.id)}
              className={`min-h-[52px] cursor-pointer rounded-lg px-3.5 py-4 text-left text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold ${
                c.id === activeCategory
                  ? 'bg-shop-green text-shop-ink'
                  : 'bg-shop-card text-shop-muted'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </nav>

      {/* Grid */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-baseline justify-between gap-4 px-6 pb-3.5 pt-5">
          <h1 className="font-display text-3xl font-semibold text-shop-ink">{category?.name}</h1>
          <span className="text-sm text-shop-muted">
            All {category?.size_label} · tap to add
          </span>
        </div>
        <div className="grid flex-1 grid-cols-3 content-start gap-4 overflow-y-auto px-6">
          {categoryProducts.map((p) => {
            const qty = lines[p.id]?.quantity ?? 0;
            return (
              <button
                key={p.id}
                type="button"
                disabled={!p.available}
                onClick={() => addOne(p)}
                aria-label={`${p.name}, ${formatPeso(p.price_cents)}${p.available ? '' : ', sold out'}${qty > 0 ? `, ${qty} added` : ''}`}
                className={`cursor-pointer rounded-xl border text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-not-allowed ${
                  qty > 0 ? 'border-2 border-gold' : 'border-shop-line'
                } bg-shop-card ${!p.available ? 'opacity-40' : ''}`}
              >
                <div
                  className={`h-[124px] w-full rounded-t-xl bg-shop-line ${
                    !p.available ? 'grayscale' : ''
                  }`}
                  style={
                    p.image_url
                      ? { backgroundImage: `url(${p.image_url})`, backgroundSize: 'cover' }
                      : undefined
                  }
                />
                <div className="p-3.5 pb-4">
                  <div className="text-[17px] font-semibold text-shop-ink">{p.name}</div>
                  {p.available ? (
                    <div className="mt-1.5 flex items-baseline justify-between">
                      <span className="text-[19px] font-semibold text-gold">
                        {formatPeso(p.price_cents)}
                      </span>
                      {qty > 0 && (
                        <span className="rounded-full bg-gold px-2.5 py-0.5 text-sm font-semibold text-gold-on">
                          {qty} added
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="mt-1.5 text-[15px] font-semibold text-shop-danger">
                      Sold out
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="px-6 py-4">
          <div className="flex items-center gap-4 rounded-xl border border-shop-line bg-shop-card p-3.5">
            <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-gold-deep font-display text-[17px] font-semibold text-gold">
              B0
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold text-shop-ink">
                Collecting stamps? Every 10th order earns a free drink.
              </div>
              <div className="mt-0.5 text-[13px] text-shop-muted">
                Add your number — or skip, it&rsquo;s up to you.
              </div>
              {showMobilePrompt && (
                <>
                  <label htmlFor="kiosk-mobile" className="sr-only">
                    Mobile number, for loyalty stamps
                  </label>
                  <input
                    id="kiosk-mobile"
                    type="tel"
                    inputMode="numeric"
                    placeholder="09XXXXXXXXX"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    className="mt-2 h-11 w-48 rounded-md border border-shop-line bg-shop-page px-2.5 text-sm text-shop-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                  />
                </>
              )}
            </div>
            {!showMobilePrompt && (
              <button
                type="button"
                onClick={() => setShowMobilePrompt(true)}
                className="h-11 cursor-pointer whitespace-nowrap rounded-md border-[1.5px] border-[#4A4138] px-5 text-sm font-semibold text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
              >
                Add number
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Running order */}
      <aside className="flex w-[296px] shrink-0 flex-col border-l border-shop-line bg-shop-card">
        <div className="border-b border-shop-line px-5 pb-3.5 pt-5">
          <div className="font-display text-2xl font-semibold text-shop-ink">Your order</div>
        </div>
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 pt-4">
          {orderLines.length === 0 && (
            <p className="text-sm text-shop-muted">Tap a drink to add it.</p>
          )}
          {orderLines.map((l) => (
            <div key={l.product.id} className="rounded-lg bg-shop-page p-3.5">
              <div className="flex justify-between gap-2.5">
                <span className="text-sm font-semibold text-shop-ink">{l.product.name}</span>
                <span className="text-sm font-semibold tabular-nums text-gold">
                  {formatPeso(l.product.price_cents * l.quantity)}
                </span>
              </div>
              <div className="mt-0.5 text-xs text-shop-muted">
                {categories.find((c) => c.id === l.product.category_id)?.size_label}
                {l.addons.length > 0 && ` · ${l.addons.length} add-on${l.addons.length > 1 ? 's' : ''}`}
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <div className="flex w-fit items-center overflow-hidden rounded-lg border border-[#3A332B]">
                  <button
                    type="button"
                    onClick={() => setQty(l.product.id, l.quantity - 1)}
                    aria-label={`Remove one ${l.product.name}`}
                    className="flex h-11 w-11 cursor-pointer items-center justify-center text-lg text-[#CFC5B6] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold"
                  >
                    −
                  </button>
                  <span className="w-8 text-center text-[15px] font-semibold tabular-nums text-shop-ink">
                    {l.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQty(l.product.id, l.quantity + 1)}
                    aria-label={`Add one more ${l.product.name}`}
                    className="flex h-11 w-11 cursor-pointer items-center justify-center text-lg text-[#CFC5B6] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold"
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  aria-expanded={openAddonsFor === l.product.id}
                  onClick={() => setOpenAddonsFor(openAddonsFor === l.product.id ? null : l.product.id)}
                  className="flex h-11 min-w-[44px] cursor-pointer items-center justify-center px-1 text-xs font-semibold text-gold underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                >
                  Add-ons
                </button>
              </div>
              {openAddonsFor === l.product.id && (
                <div className="mt-2.5 flex flex-col gap-2 rounded-md border border-shop-line p-2.5">
                  {addons.map((addon) => {
                    const picked = l.addons.find((a) => a.addonId === addon.id);
                    return (
                      <div key={addon.id}>
                        <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-xs text-shop-ink">
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={!!picked}
                              onChange={() => toggleAddon(l.product.id, addon.id)}
                              className="h-5 w-5 cursor-pointer accent-gold"
                            />
                            {addon.name}
                          </span>
                          <span className="text-shop-muted">+{formatPeso(addon.price_cents)}</span>
                        </label>
                        {addon.has_options && picked && (
                          <>
                            <label htmlFor={`addon-opt-${l.product.id}-${addon.id}`} className="sr-only">
                              Flavor for {addon.name}
                            </label>
                            <select
                              id={`addon-opt-${l.product.id}-${addon.id}`}
                              value={picked.optionId ?? ''}
                              onChange={(e) =>
                                setLines((cur) => ({
                                  ...cur,
                                  [l.product.id]: {
                                    ...cur[l.product.id],
                                    addons: cur[l.product.id].addons.map((a) =>
                                      a.addonId === addon.id ? { ...a, optionId: e.target.value } : a,
                                    ),
                                  },
                                }))
                              }
                              className="mt-1 h-11 w-full cursor-pointer rounded border border-shop-line bg-shop-page px-2 text-xs text-shop-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                            >
                              <option value="">Pick a flavor</option>
                              {addon.addon_options.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.name}
                                </option>
                              ))}
                            </select>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3 border-t border-shop-line px-5 pb-5 pt-4">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-shop-muted">Total</span>
            <span className="font-display text-3xl font-semibold tabular-nums text-shop-ink">
              {formatPeso(totalCents)}
            </span>
          </div>
          <button
            type="button"
            disabled={orderLines.length === 0 || sending}
            onClick={sendOrder}
            className="flex h-[62px] cursor-pointer items-center justify-center rounded-lg bg-gold text-[17px] font-semibold text-gold-on focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-shop-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sending ? 'Sending…' : 'Send to the barista'}
          </button>
          <div className="text-center text-xs text-shop-muted">
            Pay at the counter — cash or GCash
          </div>
        </div>
      </aside>
    </div>
  );
}

function KioskDone({
  code,
  onDone,
  gcashAccountName,
  gcashAccountNumber,
  gcashQrUrl,
}: {
  code: string;
  onDone: () => void;
  gcashAccountName: string | null;
  gcashAccountNumber: string | null;
  gcashQrUrl: string | null;
}) {
  // Clears itself after a while; staff can also tap through sooner.
  useMemo(() => {
    const t = setTimeout(onDone, 12000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-shop-page text-center text-shop-ink">
      <div className="flex max-w-md flex-col items-center gap-5 px-10 py-10">
        <div>
          <div className="text-xs font-semibold tracking-[0.22em] text-gold">YOUR NUMBER</div>
          <div className="font-display text-[80px] font-semibold leading-none tabular-nums text-shop-ink">
            {code.slice(-3)}
          </div>
        </div>
        <h1 className="font-display text-3xl font-semibold leading-tight text-shop-ink">
          Pay at the counter
        </h1>
        <p className="text-base leading-relaxed text-shop-muted">
          Cash or GCash — whichever suits. We&rsquo;ll start making it once you&rsquo;ve paid,
          and call your number when it&rsquo;s ready.
        </p>
        {gcashQrUrl && (
          <div className="flex flex-col items-center gap-1.5 rounded-lg border border-shop-line bg-shop-card p-4">
            <img
              src={gcashQrUrl}
              alt="GCash payment QR code"
              className="h-36 w-36 rounded-md bg-white object-contain p-1"
            />
            {gcashAccountName && (
              <div className="text-sm font-semibold text-shop-ink">{gcashAccountName}</div>
            )}
            {gcashAccountNumber && (
              <div className="text-xs text-shop-muted">{gcashAccountNumber}</div>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={onDone}
          className="mt-2 h-11 cursor-pointer rounded-full border-[1.5px] border-[#4A4138] px-8 text-sm font-semibold text-shop-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          Start a new order
        </button>
      </div>
    </div>
  );
}
