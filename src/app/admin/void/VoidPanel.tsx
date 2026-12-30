'use client';

import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatPeso } from '@/lib/money';
import { voidOrder, type VoidReason } from '@/lib/actions/void';
import { Button, Spinner } from '@/components/staff/ui';

export type VoidableOrder = {
  id: string;
  shortCode: string;
  source: 'web' | 'kiosk' | 'staff';
  totalCents: number;
  isPaid: boolean;
};

const REASONS: { value: VoidReason; label: string }[] = [
  { value: 'customer_left', label: 'Customer left' },
  { value: 'tapped_by_mistake', label: 'Tapped by mistake' },
  { value: 'spilled_or_remade', label: 'Spilled or remade' },
  { value: 'other', label: 'Other' },
];

export default function VoidPanel({
  orders: initialOrders,
  isOwner,
}: {
  orders: VoidableOrder[];
  isOwner: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [orders, setOrders] = useState(initialOrders);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reason, setReason] = useState<VoidReason>('customer_left');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = orders.find((o) => o.id === selectedId) ?? null;
  const blockedByApproval = selected?.isPaid === true && !isOwner;

  async function submit() {
    if (!selected || busy) return;
    setBusy(true);
    setError(null);
    const result = await voidOrder(supabase, {
      orderId: selected.id,
      reason,
    });
    setBusy(false);
    if (!result.ok) {
      setError(
        result.error?.includes('voiding a paid order')
          ? 'Voiding a paid order needs the owner.'
          : (result.error ?? 'Could not void that order.'),
      );
      return;
    }
    setOrders((prev) => prev.filter((o) => o.id !== selected.id));
    setSelectedId(null);
  }

  return (
    <main className="max-w-md p-6">
      <h1 className="font-display text-2xl text-staff-ink">Void an order</h1>
      <p className="mb-4 text-sm text-staff-muted">Wrong tap, customer left, drink spilled.</p>

      <label htmlFor="void-order-select" className="sr-only">
        Pick an order to void
      </label>
      <select
        id="void-order-select"
        value={selectedId ?? ''}
        onChange={(e) => {
          setSelectedId(e.target.value || null);
          setError(null);
        }}
        className="mb-3 h-11 w-full cursor-pointer rounded-md border border-staff-line px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
      >
        <option value="">Pick an order</option>
        {orders.map((o) => (
          <option key={o.id} value={o.id}>
            {o.shortCode} · {o.source} · {formatPeso(o.totalCents)}
            {o.isPaid ? ' · paid' : ' · unpaid'}
          </option>
        ))}
      </select>

      {selected && (
        <div className="rounded-lg border border-staff-line p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-base font-semibold text-staff-ink">{selected.shortCode}</span>
            <span className="text-base font-semibold text-staff-nav">
              {formatPeso(selected.totalCents)}
            </span>
          </div>
          <div className="mt-1 text-xs text-staff-muted">
            {selected.isPaid ? 'paid — voiding needs the owner' : 'unpaid'}
          </div>

          <fieldset className="mt-3">
            <legend className="mb-1.5 text-xs font-semibold text-staff-ink">Reason</legend>
            <div className="flex flex-wrap gap-1.5">
              {REASONS.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  aria-pressed={reason === r.value}
                  onClick={() => setReason(r.value)}
                  className={`min-h-[44px] cursor-pointer rounded-full px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav ${
                    reason === r.value
                      ? 'bg-staff-nav text-white'
                      : 'bg-[#F2F1EC] text-staff-ink'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </fieldset>

          {blockedByApproval && (
            <div role="alert" className="mt-3 text-xs font-semibold text-staff-danger">
              You&apos;re signed in as staff, not owner — this order is paid, so only the owner can
              void it.
            </div>
          )}
          {error && (
            <div role="alert" className="mt-3 text-xs font-semibold text-staff-danger">
              {error}
            </div>
          )}

          <Button
            variant="danger"
            disabled={busy || blockedByApproval}
            onClick={submit}
            className="mt-3.5 w-full"
          >
            {busy ? <Spinner /> : 'Void this order'}
          </Button>
        </div>
      )}
    </main>
  );
}
