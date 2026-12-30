import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import DayClosePanel from './DayClosePanel';

/**
 * Task 7 in BUILD-PHASE-1.md. Board: AdminOps (day-close section; manual
 * order entry and loyalty on that board are other tasks).
 */
export default async function DayClosePage() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const { data: staff } = await supabase
    .from('staff')
    .select('id')
    .eq('auth_user_id', user.id)
    .single();
  if (!staff) redirect('/admin/login');

  // AUDIT-6 finding 1: must be the shop, not whichever location Postgres
  // hands back first — a pop-up (/admin/locations) is a second row now.
  const { data: location } = await supabase
    .from('locations')
    .select('id')
    .eq('kind', 'shop')
    .limit(1)
    .single();

  // Matches generate_short_code()'s own computation: (now() at time zone
  // 'Asia/Manila')::date — no RPC for this exists, so it's done the same way.
  const businessDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });

  const { data: existingClose } = await supabase
    .from('day_closes')
    .select('id')
    .eq('location_id', location?.id)
    .eq('business_date', businessDate)
    .maybeSingle();

  const { data: orders } = await supabase
    .from('orders')
    .select('id, source, status, total_cents, is_loyalty_free')
    .eq('business_date', businessDate);

  const { data: payments } = await supabase
    .from('payments')
    .select('method, state, amount_cents')
    .eq('business_date', businessDate);

  const cashRecorded = sumWhere(payments, (p) => p.method === 'cash' && p.state === 'approved');
  const gcashRecorded = sumWhere(
    payments,
    (p) => p.method === 'gcash_receipt' && p.state === 'approved',
  );
  const voidedCents = -sumWhere(payments, (p) => p.state === 'voided');
  const voidedCount = (orders ?? []).filter((o) => o.status === 'voided').length;
  const loyaltyFree = (orders ?? []).filter((o) => o.is_loyalty_free);

  const summary = {
    cashRecorded,
    gcashRecorded,
    ordersTotal: (orders ?? []).length,
    ordersWeb: (orders ?? []).filter((o) => o.source === 'web').length,
    ordersKiosk: (orders ?? []).filter((o) => o.source === 'kiosk').length,
    ordersStaffEntered: (orders ?? []).filter((o) => o.source === 'staff').length,
    voidedCount,
    voidedCents,
    loyaltyFreeCount: loyaltyFree.length,
    loyaltyFreeCents: sumWhere(loyaltyFree, () => true, 'total_cents'),
    dayTotalCents: cashRecorded + gcashRecorded - voidedCents,
  };

  return (
    <DayClosePanel
      locationId={location?.id ?? ''}
      businessDate={businessDate}
      alreadyClosed={!!existingClose}
      summary={summary}
    />
  );
}

function sumWhere<T extends Record<string, unknown>>(
  rows: T[] | null | undefined,
  predicate: (row: T) => boolean,
  field: string = 'amount_cents',
): number {
  return (rows ?? []).filter(predicate).reduce((acc, r) => acc + (Number(r[field]) || 0), 0);
}
