'use client';

import { useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatPeso, sum } from '@/lib/money';
import { recordPayment } from '@/lib/actions/payments';
import { Button, Input, Spinner } from '@/components/staff/ui';

export type ManualProduct = {
  id: string;
  name: string;
  price_cents: number;
  size_label: string;
};

export default function ManualOrderForm({
  locationId,
  products,
}: {
  locationId: string;
  products: ManualProduct[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [lines, setLines] = useState<{ product: ManualProduct; qty: number }[]>([]);
  const [picker, setPicker] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // Phase 5 Task 3a: one token per order attempt, cleared once it lands.
  const idempotencyKey = useRef<string | null>(null);

  const total = sum(lines.map((l) => l.product.price_cents * l.qty));

  function addLine(productId: string) {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    setLines((prev) => {
      const existing = prev.find((l) => l.product.id === productId);
      if (existing) {
        return prev.map((l) => (l.product.id === productId ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...prev, { product, qty: 1 }];
    });
    setPicker('');
  }

  function removeLine(productId: string) {
    setLines((prev) => prev.filter((l) => l.product.id !== productId));
  }

  async function submit(method: 'cash' | 'gcash_receipt') {
    if (busy || lines.length === 0) return;
    if (method === 'gcash_receipt' && reference.trim().length === 0) {
      setError('GCash needs a reference.');
      return;
    }
    setBusy(true);
    setError(null);
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();

    // AUDIT-11 finding 3: prices now come from the server's own read of
    // `products` at insert time (staff_create_order), not from whatever
    // this screen happened to have in memory.
    const { data, error: orderErr } = await supabase.rpc('staff_create_order', {
      p_location_id: locationId,
      p_source: 'staff',
      p_customer_mobile: null,
      p_items: lines.map((l) => ({ product_id: l.product.id, quantity: l.qty, addons: [] })),
      p_idempotency_key: idempotencyKey.current,
    });
    if (orderErr || !data?.[0]) {
      setBusy(false);
      setError(orderErr?.message ?? 'Could not create the order.');
      return;
    }
    const order = data[0];

    const result = await recordPayment(supabase, {
      orderId: order.order_id,
      method,
      reference: method === 'gcash_receipt' ? reference.trim() : undefined,
    });
    setBusy(false);

    if (!result.approved) {
      setError('That GCash reference was already approved on another order.');
      return;
    }

    setDone(order.short_code);
    setLines([]);
    setReference('');
    idempotencyKey.current = null;
  }

  if (done) {
    return (
      <main className="max-w-md p-6">
        <div className="rounded-lg bg-staff-card p-5 text-center">
          <div className="text-sm text-staff-muted">Entered as</div>
          <div className="font-display text-3xl font-semibold text-staff-nav">{done}</div>
          <div className="mt-1 text-xs text-staff-muted">
            Marked entered by staff in the ledger and day close.
          </div>
          <Button variant="navOutline" onClick={() => setDone(null)} className="mt-4 w-full">
            Enter another
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-md p-6">
      <h1 className="font-display text-2xl text-staff-ink">Manual order</h1>
      <p className="mb-4 text-sm text-staff-muted">
        The fallback when a tablet is down, the wifi drops, or someone orders by message.
      </p>

      <label htmlFor="manual-add-drink" className="sr-only">
        Add a drink
      </label>
      <select
        id="manual-add-drink"
        value={picker}
        onChange={(e) => addLine(e.target.value)}
        className="mb-3 h-11 w-full cursor-pointer rounded-md border border-staff-line px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
      >
        <option value="">+ Add a drink</option>
        {products.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} · {formatPeso(p.price_cents)}
          </option>
        ))}
      </select>

      <div className="rounded-lg border border-staff-line">
        {lines.length === 0 && (
          <div className="p-4 text-center text-sm text-staff-muted">No drinks yet.</div>
        )}
        {lines.map((l) => (
          <div
            key={l.product.id}
            className="flex items-center justify-between border-b border-staff-line px-3 py-2 text-sm last:border-b-0"
          >
            <span>
              {l.qty} × {l.product.name}
            </span>
            <div className="flex items-center gap-2">
              <span className="font-semibold tabular-nums">
                {formatPeso(l.product.price_cents * l.qty)}
              </span>
              <button
                type="button"
                onClick={() => removeLine(l.product.id)}
                aria-label={`Remove ${l.product.name} from the order`}
                className="flex h-11 min-w-[44px] cursor-pointer items-center justify-center text-xs font-semibold text-staff-danger focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-danger"
              >
                remove
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <span className="text-sm font-semibold">Total</span>
        <span className="font-display text-xl font-semibold tabular-nums text-staff-nav">
          {formatPeso(total)}
        </span>
      </div>

      <label htmlFor="manual-gcash-ref" className="sr-only">
        GCash reference, only needed for GCash
      </label>
      <Input
        id="manual-gcash-ref"
        value={reference}
        onChange={(e) => setReference(e.target.value)}
        placeholder="GCash reference (only needed for GCash)"
        className="mt-3 w-full"
      />

      {error && (
        <div role="alert" className="mt-2 text-xs font-semibold text-staff-danger">
          {error}
        </div>
      )}

      <div className="mt-3 flex gap-2">
        <Button
          variant="good"
          disabled={busy || lines.length === 0}
          onClick={() => submit('cash')}
          className="h-12 flex-1"
        >
          {busy ? <Spinner /> : `Cash ${formatPeso(total)}`}
        </Button>
        <Button
          variant="gcash"
          disabled={busy || lines.length === 0}
          onClick={() => submit('gcash_receipt')}
          className="h-12 flex-1"
        >
          {busy ? <Spinner /> : `GCash ${formatPeso(total)}`}
        </Button>
      </div>

      <div className="mt-3 rounded-lg bg-staff-card p-3 text-xs text-staff-muted">
        Marked <strong className="text-staff-ink">entered by staff</strong> in history, so a day
        with a broken tablet still reconciles.
      </div>
    </main>
  );
}
