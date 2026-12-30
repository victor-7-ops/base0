import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { formatPeso } from '@/lib/money';

/**
 * Read-only. No order detail, no customer data, no admin actions.
 * Figures come only from stakeholder_sales_summary() / stakeholder_day_closes(),
 * which run server-side as the authenticated user and return nothing if the
 * caller isn't staff -- so this page shows nothing even if the gate below
 * were ever wrong.
 */
export default async function StakeholderPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const { data: staff } = await supabase
    .from('staff')
    .select('role')
    .eq('auth_user_id', user.id)
    .maybeSingle();
  if (!staff || staff.role !== 'stakeholder') redirect('/admin');

  const [{ data: summary }, { data: closes }] = await Promise.all([
    supabase.rpc('stakeholder_sales_summary').single<{
      today_orders: number;
      today_revenue_cents: number;
      week_orders: number;
      week_revenue_cents: number;
      month_orders: number;
      month_revenue_cents: number;
    }>(),
    supabase.rpc('stakeholder_day_closes'),
  ]);

  return (
    <main className="min-h-screen bg-staff-page px-6 py-10">
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-3xl text-staff-ink">Base 0 — sales overview</h1>
        <p className="mt-1 text-sm text-staff-muted">
          Read-only. No orders, no customer details, nothing to break.
        </p>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Tile label="Today" orders={summary?.today_orders ?? 0} cents={summary?.today_revenue_cents ?? 0} />
          <Tile label="Last 7 days" orders={summary?.week_orders ?? 0} cents={summary?.week_revenue_cents ?? 0} />
          <Tile label="Last 30 days" orders={summary?.month_orders ?? 0} cents={summary?.month_revenue_cents ?? 0} />
        </div>

        <h2 className="mt-10 font-display text-xl text-staff-ink">Day close history</h2>
        <div className="mt-3 overflow-hidden rounded-xl bg-staff-card shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-staff-line text-left text-staff-muted">
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Orders</th>
                <th className="px-4 py-3 font-medium">Voided</th>
                <th className="px-4 py-3 font-medium">Cash var.</th>
                <th className="px-4 py-3 font-medium">GCash var.</th>
                <th className="px-4 py-3 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {(closes ?? []).length === 0 && (
                <tr><td colSpan={6} className="px-4 py-6 text-center text-staff-muted">No closed days yet.</td></tr>
              )}
              {(closes ?? []).map((row: {
                business_date: string;
                orders_total: number;
                voided_count: number;
                cash_variance_cents: number;
                gcash_variance_cents: number;
                day_total_cents: number;
              }) => (
                <tr key={row.business_date} className="border-b border-staff-line last:border-0">
                  <td className="px-4 py-3 text-staff-ink">{row.business_date}</td>
                  <td className="px-4 py-3 text-staff-ink">{row.orders_total}</td>
                  <td className="px-4 py-3 text-staff-ink">{row.voided_count}</td>
                  <td className="px-4 py-3 text-staff-ink">{formatPeso(row.cash_variance_cents)}</td>
                  <td className="px-4 py-3 text-staff-ink">{formatPeso(row.gcash_variance_cents)}</td>
                  <td className="px-4 py-3 text-right font-semibold text-staff-ink">{formatPeso(row.day_total_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}

function Tile({ label, orders, cents }: { label: string; orders: number; cents: number }) {
  return (
    <div className="rounded-xl bg-staff-card p-5 shadow-sm">
      <p className="text-sm text-staff-muted">{label}</p>
      <p className="mt-1 font-display text-2xl text-staff-ink">{formatPeso(cents)}</p>
      <p className="text-sm text-staff-muted">{orders} order{orders === 1 ? '' : 's'}</p>
    </div>
  );
}
