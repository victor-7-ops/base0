'use client';

import { useMemo, useState } from 'react';
import { formatPeso, sum } from '@/lib/money';
import { Button, Input } from '@/components/staff/ui';

export type LedgerRow = {
  id: string;
  createdAt: string;
  orderCode: string;
  source: 'web' | 'kiosk' | 'staff';
  mobile: string | null;
  isLoyaltyFree: boolean;
  method: 'cash' | 'gcash_receipt' | 'online';
  state: 'pending' | 'approved' | 'rejected' | 'voided';
  amountCents: number;
  reference: string | null;
  rejectedReason: string | null;
  takenBy: string;
};

type Outcome = 'cash' | 'gcash' | 'rejected' | 'void' | 'free' | 'pending';

/**
 * A payment row's outcome for display and for the footer groups — not the
 * same as its `method` column: a void is a new row with a negative amount,
 * same method as the original, but it must show and total separately or a
 * void would silently cancel out in the Cash/GCash group instead of standing
 * out as a void. See CLAUDE.md rule 6 and the schema comment above `payments`.
 */
function outcomeOf(row: LedgerRow): Outcome {
  if (row.state === 'voided') return 'void';
  if (row.state === 'rejected') return 'rejected';
  if (row.state === 'pending') return 'pending';
  if (row.isLoyaltyFree) return 'free';
  return row.method === 'gcash_receipt' ? 'gcash' : 'cash';
}

const OUTCOME_LABEL: Record<Outcome, string> = {
  cash: 'Cash',
  gcash: 'GCash',
  rejected: 'Rejected',
  void: 'Void',
  free: 'Free',
  pending: 'Pending',
};

const OUTCOME_BADGE: Record<Outcome, string> = {
  cash: 'bg-[#E9F4ED] text-staff-good',
  gcash: 'bg-[#E7F0F7] text-staff-gcash',
  rejected: 'bg-[#F7DDD6] text-[#8A2E22]',
  void: 'bg-[#F2F1EC] text-staff-muted',
  free: 'bg-[#FBF2DE] text-[#8A6A2E]',
  pending: 'bg-[#F2F1EC] text-staff-muted',
};

// Groups that make up the reconciled total. Rejected and pending rows show
// in the table (nothing is ever deleted/hidden) but never counted as money —
// a rejected GCash attempt was never received, and a pending one isn't
// decided yet.
const FOOTER_GROUPS: Outcome[] = ['cash', 'gcash', 'void', 'free'];

export default function PaymentsLedger({ rows }: { rows: LedgerRow[] }) {
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState<'all' | 'cash' | 'gcash_receipt'>('all');
  const [source, setSource] = useState<'all' | 'web' | 'kiosk' | 'staff'>('all');
  const [staffFilter, setStaffFilter] = useState('all');

  const staffNames = useMemo(
    () => [...new Set(rows.map((r) => r.takenBy))].sort(),
    [rows],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (method !== 'all' && r.method !== method) return false;
      if (source !== 'all' && r.source !== source) return false;
      if (staffFilter !== 'all' && r.takenBy !== staffFilter) return false;
      if (q.length === 0) return true;
      return (
        r.orderCode.toLowerCase().includes(q) ||
        (r.reference ?? '').toLowerCase().includes(q) ||
        (r.mobile ?? '').includes(q) ||
        formatPeso(r.amountCents).toLowerCase().includes(q) ||
        String(Math.abs(r.amountCents) / 100).includes(q)
      );
    });
  }, [rows, search, method, source, staffFilter]);

  const groupTotals = useMemo(() => {
    const totals: Record<Outcome, number> = {
      cash: 0,
      gcash: 0,
      rejected: 0,
      void: 0,
      free: 0,
      pending: 0,
    };
    for (const r of visible) totals[outcomeOf(r)] += r.amountCents;
    return totals;
  }, [visible]);

  const grandTotal = sum(FOOTER_GROUPS.map((g) => groupTotals[g]));

  function exportCsv() {
    const header = ['time', 'order', 'outcome', 'method', 'reference', 'taken_by', 'amount_cents'];
    const lines = visible.map((r) =>
      [
        r.createdAt,
        r.orderCode,
        OUTCOME_LABEL[outcomeOf(r)],
        r.method,
        r.reference ?? '',
        r.takenBy,
        r.amountCents,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = [header.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="p-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-grow">
          <h1 className="font-display text-2xl text-staff-ink">Payments</h1>
          <p className="text-sm text-staff-muted">Every order has one, whatever the source</p>
        </div>
        <label htmlFor="payments-search" className="sr-only">
          Search payments
        </label>
        <Input
          id="payments-search"
          type="search"
          placeholder="Order code, reference, mobile or amount"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="min-w-[260px]"
        />
        <Button variant="navOutline" onClick={exportCsv}>
          Export CSV
        </Button>
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        <label htmlFor="payments-method" className="sr-only">
          Filter by method
        </label>
        <select
          id="payments-method"
          value={method}
          onChange={(e) => setMethod(e.target.value as typeof method)}
          className="h-11 cursor-pointer rounded-full border border-staff-line bg-white px-3 text-xs text-staff-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
        >
          <option value="all">All methods</option>
          <option value="cash">Cash</option>
          <option value="gcash_receipt">GCash</option>
        </select>
        <label htmlFor="payments-source" className="sr-only">
          Filter by source
        </label>
        <select
          id="payments-source"
          value={source}
          onChange={(e) => setSource(e.target.value as typeof source)}
          className="h-11 cursor-pointer rounded-full border border-staff-line bg-white px-3 text-xs text-staff-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
        >
          <option value="all">All sources</option>
          <option value="web">Web</option>
          <option value="kiosk">Kiosk</option>
          <option value="staff">Staff-entered</option>
        </select>
        <label htmlFor="payments-staff" className="sr-only">
          Filter by staff
        </label>
        <select
          id="payments-staff"
          value={staffFilter}
          onChange={(e) => setStaffFilter(e.target.value)}
          className="h-11 cursor-pointer rounded-full border border-staff-line bg-white px-3 text-xs text-staff-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
        >
          <option value="all">Any staff</option>
          {staffNames.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl bg-staff-card">
        <div className="flex items-center gap-3 bg-[#F7F6F2] px-4 py-2.5 text-[11px] font-semibold text-staff-muted">
          <span className="w-24">TIME</span>
          <span className="w-28">ORDER</span>
          <span className="w-20">OUTCOME</span>
          <span className="flex-grow">REFERENCE</span>
          <span className="w-24">TAKEN BY</span>
          <span className="w-20 text-right">AMOUNT</span>
        </div>
        {visible.map((r) => {
          const outcome = outcomeOf(r);
          const flagged = outcome === 'rejected' || outcome === 'void';
          return (
            <div
              key={r.id}
              className={`flex items-center gap-3 px-4 py-2.5 text-sm ${
                flagged ? 'bg-[#FBEEEA]' : ''
              } border-t border-staff-line/60 first:border-t-0`}
            >
              <span className="w-24 text-xs text-staff-muted">
                {new Date(r.createdAt).toLocaleTimeString('en-PH', {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </span>
              <span className="w-28 font-semibold">{r.orderCode}</span>
              <span className="w-20">
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${OUTCOME_BADGE[outcome]}`}
                >
                  {OUTCOME_LABEL[outcome]}
                </span>
              </span>
              <span className="min-w-0 flex-grow truncate text-xs text-staff-muted">
                {r.reference ?? (r.isLoyaltyFree ? `loyalty · ${r.mobile ?? ''}` : r.source)}
                {outcome === 'rejected' && r.rejectedReason ? ` · ${r.rejectedReason}` : ''}
              </span>
              <span className="w-24 text-xs">{r.takenBy}</span>
              <span className="w-20 text-right text-sm font-semibold tabular-nums">
                {formatPeso(r.amountCents)}
              </span>
            </div>
          );
        })}
        {visible.length === 0 && (
          <div className="px-4 py-6 text-center text-sm text-staff-muted">No payments match.</div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-6 rounded-xl bg-staff-card px-4 py-3.5">
        <span className="text-xs text-staff-muted">
          Showing {visible.length} of {rows.length}
        </span>
        {FOOTER_GROUPS.map((g) => (
          <span key={g} className="text-sm">
            <span className="text-staff-muted">{OUTCOME_LABEL[g]}</span>{' '}
            <strong className="font-semibold tabular-nums">{formatPeso(groupTotals[g])}</strong>
          </span>
        ))}
        <span className="flex-grow" />
        <span className="text-[15px] font-semibold tabular-nums text-staff-nav">
          {formatPeso(grandTotal)}
        </span>
      </div>
    </main>
  );
}
