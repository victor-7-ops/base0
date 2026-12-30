import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getQueueData } from '@/lib/queries/queue';
import { expireUnpaidOrders } from '@/lib/actions/orders';
import QueueBoard from './QueueBoard';

/**
 * Task 2 in BUILD-PHASE-1.md. Design board: AdminDesktop, QueueCash.
 *
 * The queue is the screen the shop actually runs on: orders grouped by stage,
 * realtime, large tap targets, used one-handed mid-rush.
 *
 * Payment (QueueCash's cash/GCash buttons) is task 4 — not built here.
 *
 * Doesn't use lib/queries/auth's requireStaff(): a signed-in account with no
 * staff row gets a message here, not a redirect loop back to login.
 */
export default async function AdminPage() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const { data: staff } = await supabase
    .from('staff')
    .select('id, display_name, role')
    .eq('auth_user_id', user.id)
    .single();

  if (!staff) {
    return (
      <main className="p-8">
        <p className="text-staff-danger">
          Signed in, but no staff row links to this account. Ask an owner to add one.
        </p>
      </main>
    );
  }

  // No deploy yet, so no real cron (ponytail: this is the lazy stand-in —
  // swap for a scheduled Supabase Edge Function / Vercel Cron once hosted).
  // Opportunistic: runs whenever a barista opens the queue, which in
  // practice is constantly during a shift.
  await expireUnpaidOrders(supabase);

  const { orders, pendingReceipts, settings } = await getQueueData(supabase);

  return (
    <main className="p-6">
      <div className="mb-5">
        <h1 className="font-display text-2xl text-staff-ink">Order queue</h1>
        <p className="text-sm text-staff-muted">
          Signed in as {staff.display_name} · {staff.role}
        </p>
      </div>
      <QueueBoard
        initialOrders={orders}
        initialReceipts={pendingReceipts}
        gcashAccountName={settings?.gcash_account_name ?? null}
        gcashAccountNumber={settings?.gcash_account_number ?? null}
        gcashQrUrl={settings?.gcash_qr_url ?? null}
      />
    </main>
  );
}
