import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { formatPeso } from '@/lib/money';

/**
 * Task 9 (Phase 4). Thresholds from BUILD-PHASE-4.md: accepted-unpaid > 20
 * min, paid-not-preparing > 5 min, preparing > 30 min. `paid_at` stands in
 * for "entered preparing" -- every payment path advances paid -> preparing
 * in the same call, so an order sitting at `paid` instead of `preparing`
 * means that second step itself failed or the UI never reflected it.
 */
const THRESHOLDS = {
  accepted: 20,
  paid: 5,
  preparing: 30,
} as const;

type StuckOrder = {
  id: string;
  short_code: string;
  status: 'accepted' | 'paid' | 'preparing';
  source: string;
  total_cents: number;
  since: string;
  minutes: number;
};

export default async function StuckOrdersPage() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const { data: staff } = await supabase.from('staff').select('id').eq('auth_user_id', user.id).single();
  if (!staff) redirect('/admin/login');

  const { data: rows } = await supabase
    .from('orders')
    .select('id, short_code, status, source, total_cents, accepted_at, paid_at')
    .in('status', ['accepted', 'paid', 'preparing']);

  const now = Date.now();
  const stuck: StuckOrder[] = [];
  for (const o of rows ?? []) {
    const since = o.status === 'accepted' ? o.accepted_at : o.paid_at;
    if (!since) continue;
    const minutes = Math.floor((now - new Date(since).getTime()) / 60000);
    if (minutes >= THRESHOLDS[o.status as keyof typeof THRESHOLDS]) {
      stuck.push({
        id: o.id,
        short_code: o.short_code,
        status: o.status as StuckOrder['status'],
        source: o.source,
        total_cents: o.total_cents,
        since,
        minutes,
      });
    }
  }
  stuck.sort((a, b) => b.minutes - a.minutes);

  return (
    <main className="p-6">
      <h1 className="font-display text-2xl font-semibold text-staff-ink">Stuck orders</h1>
      <p className="mt-1 text-sm text-staff-muted">
        Accepted and unpaid past 20 min, paid but not preparing past 5 min, preparing past 30 min.
      </p>

      {stuck.length === 0 ? (
        <div className="mt-6 rounded-lg bg-white p-6 text-sm text-staff-muted">Nothing stuck right now.</div>
      ) : (
        <div className="mt-6 overflow-hidden rounded-lg bg-white">
          <div className="flex items-center gap-3.5 bg-[#F7F6F2] px-4.5 py-3 text-xs font-semibold text-staff-muted">
            <span className="w-28">ORDER</span>
            <span className="w-24">STATUS</span>
            <span className="w-20">SOURCE</span>
            <span className="w-20 text-right">AMOUNT</span>
            <span className="flex-grow text-right">STUCK FOR</span>
          </div>
          {stuck.map((o) => (
            <div key={o.id} className="flex items-center gap-3.5 border-t border-staff-line px-4.5 py-3 text-sm">
              <span className="w-28 font-semibold">{o.short_code}</span>
              <span className="w-24 capitalize">{o.status}</span>
              <span className="w-20 uppercase text-staff-muted">{o.source}</span>
              <span className="w-20 text-right tabular-nums">{formatPeso(o.total_cents)}</span>
              <span className="flex-grow text-right font-semibold text-staff-danger">{o.minutes} min</span>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
