import { formatPeso } from '@/lib/money';
import { requireStaff } from '@/lib/queries/auth';
import { getStuckOrders } from '@/lib/queries/stuck-orders';

export default async function StuckOrdersPage() {
  const { supabase } = await requireStaff();
  const stuck = await getStuckOrders(supabase);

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
