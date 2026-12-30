'use client';

import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { redeemLoyalty } from '@/lib/actions/loyalty';
import { Button, Spinner } from '@/components/staff/ui';

export type LoyaltyOrder = {
  id: string;
  shortCode: string;
  mobile: string;
  fulfilment: 'pickup' | 'delivery' | 'counter';
  stamps: number;
  needed: number;
  freeDue: boolean;
};

export default function LoyaltyPanel({
  orders: initialOrders,
}: {
  orders: LoyaltyOrder[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [orders, setOrders] = useState(initialOrders);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function gaveItFree(o: LoyaltyOrder) {
    if (busyId) return;
    setBusyId(o.id);
    setError(null);

    // AUDIT-12: redemption, the zero payment row, the is_loyalty_free flag
    // and the status advance all used to be separate client calls with a
    // client-supplied staffId. `staff_redeem_loyalty` does all four
    // atomically, deriving the staff id from auth.uid() and re-checking
    // the free-due standing itself rather than trusting o.needed.
    const { error } = await redeemLoyalty(supabase, { orderId: o.id, mobile: o.mobile });
    if (error) {
      setBusyId(null);
      setError(error);
      return;
    }

    setBusyId(null);
    setOrders((prev) => prev.filter((x) => x.id !== o.id));
  }

  function notToday(o: LoyaltyOrder) {
    // Stamp carries over, no error — just stop showing this order.
    setOrders((prev) => prev.filter((x) => x.id !== o.id));
  }

  return (
    <main className="max-w-md p-6">
      <h1 className="font-display text-2xl text-staff-ink">Loyalty, as staff see it</h1>
      <p className="mb-4 text-sm text-staff-muted">
        No discount is applied automatically. The system counts and tells you; you hand it over
        and tap.
      </p>

      {orders.length === 0 && (
        <div className="rounded-lg bg-staff-card p-4 text-center text-sm text-staff-muted">
          No recent orders with a mobile number.
        </div>
      )}

      {orders.map((o) => (
        <div
          key={o.id}
          className={`mb-2.5 rounded-lg border p-3.5 ${
            o.freeDue
              ? 'border-[1.5px] border-gold bg-[#FBF2DE]'
              : 'border-staff-line bg-white'
          }`}
        >
          <div className="flex items-center justify-between gap-2.5">
            <span className="text-base font-semibold text-staff-ink">
              {o.shortCode} · {o.fulfilment}
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                o.freeDue ? 'bg-gold text-staff-ink' : 'bg-[#F2F1EC] text-[#4A4A45]'
              }`}
            >
              {o.freeDue
                ? `${o.stamps}th order · FREE DUE`
                : `${ordinal(o.stamps)} order`}
            </span>
          </div>
          <div className="mt-1 text-xs text-staff-muted">{o.mobile}</div>

          {o.freeDue && (
            <div className="mt-3 flex gap-1.5">
              <Button disabled={busyId === o.id} onClick={() => gaveItFree(o)} className="flex-1">
                {busyId === o.id ? <Spinner /> : 'Gave it free'}
              </Button>
              <Button
                variant="outline"
                disabled={busyId === o.id}
                onClick={() => notToday(o)}
                className="flex-1"
              >
                Not today
              </Button>
            </div>
          )}
        </div>
      ))}

      {error && (
        <div role="alert" className="mt-2 text-xs font-semibold text-staff-danger">
          {error}
        </div>
      )}
    </main>
  );
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
