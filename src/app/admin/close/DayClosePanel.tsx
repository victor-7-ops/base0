'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { formatPeso, parsePeso } from '@/lib/money';
import { Button, Spinner } from '@/components/staff/ui';

type Summary = {
  cashRecorded: number;
  gcashRecorded: number;
  ordersTotal: number;
  ordersWeb: number;
  ordersKiosk: number;
  ordersStaffEntered: number;
  voidedCount: number;
  voidedCents: number;
  loyaltyFreeCount: number;
  loyaltyFreeCents: number;
  dayTotalCents: number;
};

export default function DayClosePanel({
  locationId,
  businessDate,
  alreadyClosed,
  summary,
}: {
  locationId: string;
  businessDate: string;
  alreadyClosed: boolean;
  summary: Summary;
}) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [cashCounted, setCashCounted] = useState(formatPeso(summary.cashRecorded).slice(1));
  const [gcashReceived, setGcashReceived] = useState(formatPeso(summary.gcashRecorded).slice(1));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState(alreadyClosed);

  const cashCountedCents = parsePeso(cashCounted) ?? 0;
  const gcashReceivedCents = parsePeso(gcashReceived) ?? 0;
  const cashVariance = cashCountedCents - summary.cashRecorded;
  const gcashVariance = gcashReceivedCents - summary.gcashRecorded;
  const short = cashVariance < 0 || gcashVariance < 0;

  async function closeDay() {
    if (busy || closed) return;
    setBusy(true);
    setError(null);

    // AUDIT-12: this used to insert every summary figure straight from the
    // client (tamperable in devtools, including closed_by) -- staff_close_day
    // recomputes every recorded total from orders/payments itself and derives
    // the business date and staff id server-side. Only the physically-counted
    // drawer amounts and the note are genuinely client input.
    const { error: closeErr } = await supabase.rpc('staff_close_day', {
      p_location_id: locationId,
      p_cash_counted_cents: cashCountedCents,
      p_gcash_received_cents: gcashReceivedCents,
      p_note: note.trim() || null,
    });

    if (closeErr) {
      setBusy(false);
      setError(
        closeErr.code === '23505'
          ? 'Today is already closed.'
          : (closeErr.message ?? 'Could not close the day.'),
      );
      return;
    }

    // Availability reset is no longer called from here — 0010_lock_rpc_surface.sql
    // revoked RPC access and moved it to a trigger (day_closes_reset_availability)
    // that fires on the day_closes insert above.
    setBusy(false);
    setClosed(true);
    router.refresh();
  }

  return (
    <main className="max-w-md p-6">
      <h1 className="font-display text-2xl text-staff-ink">End of day · {businessDate}</h1>

      {closed ? (
        <div className="mt-4 rounded-lg bg-staff-card p-4 text-sm text-staff-good">
          Today is closed. Order numbers restart at 001 tomorrow.
        </div>
      ) : (
        <>
          <div className="mt-4 rounded-lg bg-staff-card p-4">
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-staff-muted">
              Cash
            </div>
            <Row label="Recorded" value={formatPeso(summary.cashRecorded)} />
            <div className="flex items-center justify-between border-b border-staff-line py-2">
              <label htmlFor="cash-counted" className="text-sm text-staff-muted">
                Counted in the drawer
              </label>
              <input
                id="cash-counted"
                inputMode="decimal"
                value={cashCounted}
                onChange={(e) => setCashCounted(e.target.value)}
                className="h-11 w-28 rounded-md border-[1.5px] border-staff-nav px-2.5 text-right text-sm font-semibold tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
              />
            </div>
            <Row
              label="Difference"
              value={formatPeso(cashVariance)}
              emphasize
              danger={cashVariance < 0}
            />
          </div>

          <div className="mt-3 rounded-lg bg-staff-card p-4">
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-staff-muted">
              GCash
            </div>
            <Row label="Recorded" value={formatPeso(summary.gcashRecorded)} />
            <div className="flex items-center justify-between border-b border-staff-line py-2">
              <label htmlFor="gcash-received" className="text-sm text-staff-muted">
                Received in the GCash app
              </label>
              <input
                id="gcash-received"
                inputMode="decimal"
                value={gcashReceived}
                onChange={(e) => setGcashReceived(e.target.value)}
                className="h-11 w-28 rounded-md border-[1.5px] border-staff-nav px-2.5 text-right text-sm font-semibold tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
              />
            </div>
            <Row
              label="Difference"
              value={formatPeso(gcashVariance)}
              emphasize
              danger={gcashVariance < 0}
            />
          </div>

          {short && (
            <div role="alert" className="mt-3 rounded-lg bg-[#FBEEEA] p-3">
              <label htmlFor="short-note" className="text-xs text-staff-danger">
                A drawer is short. Add a note — it&apos;s kept with the day, so nobody has to remember
                tomorrow.
              </label>
              <input
                id="short-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Note, optional"
                className="mt-2 h-11 w-full rounded-md border border-[#E2C3BD] px-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
              />
            </div>
          )}

          <div className="mt-3 rounded-lg bg-staff-card p-4">
            <Row label="Orders" value={String(summary.ordersTotal)} />
            <Row label="Entered by staff" value={String(summary.ordersStaffEntered)} />
            <Row
              label="Voided"
              value={`${summary.voidedCount} · ${formatPeso(summary.voidedCents)}`}
            />
            <Row
              label="Free on loyalty"
              value={`${summary.loyaltyFreeCount} · ${formatPeso(summary.loyaltyFreeCents)}`}
            />
            <div className="mt-1.5 flex items-baseline justify-between border-t border-staff-line pt-2.5">
              <span className="text-sm font-semibold">Day total</span>
              <span className="font-display text-2xl font-semibold text-staff-nav">
                {formatPeso(summary.dayTotalCents)}
              </span>
            </div>
          </div>

          {error && (
            <div role="alert" className="mt-3 text-xs font-semibold text-staff-danger">
              {error}
            </div>
          )}

          <Button disabled={busy} onClick={closeDay} className="mt-4 h-[54px] w-full text-[15px]">
            {busy ? <Spinner /> : 'Close the day'}
          </Button>
          <div className="mt-2 text-center text-xs text-staff-muted">
            Totals lock, sold-out flags clear, order numbers restart at 001.
          </div>
        </>
      )}
    </main>
  );
}

function Row({
  label,
  value,
  emphasize,
  danger,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
  danger?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className={`text-sm ${emphasize ? 'font-semibold' : 'text-staff-muted'}`}>
        {label}
      </span>
      <span
        className={`text-sm font-semibold tabular-nums ${danger ? 'text-staff-danger' : ''}`}
      >
        {value}
      </span>
    </div>
  );
}
