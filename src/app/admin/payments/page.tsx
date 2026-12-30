import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import PaymentsLedger, { type LedgerRow } from './PaymentsLedger';

/**
 * Task 5 in BUILD-PHASE-1.md. Board: AdminPayments.
 *
 * "Worth a look" and the per-order audit-trail panel on the board are not
 * part of this task's done-when (search/filter/export/footer totals) — left
 * out rather than built unasked.
 */
export default async function PaymentsPage() {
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

  const { data: payments } = await supabase
    .from('payments')
    .select(
      'id, order_id, method, state, amount_cents, reference, rejected_reason, taken_by, created_at',
    )
    .order('created_at', { ascending: false });

  const orderIds = [...new Set((payments ?? []).map((p) => p.order_id))];
  const { data: orders } = orderIds.length
    ? await supabase
        .from('orders')
        .select('id, short_code, source, customer_mobile, is_loyalty_free')
        .in('id', orderIds)
    : { data: [] };

  const staffIds = [...new Set((payments ?? []).map((p) => p.taken_by).filter(Boolean))];
  const { data: staffRows } = staffIds.length
    ? await supabase.from('staff').select('id, display_name').in('id', staffIds as string[])
    : { data: [] };

  const orderById = new Map((orders ?? []).map((o) => [o.id, o]));
  const staffById = new Map((staffRows ?? []).map((s) => [s.id, s.display_name]));

  const rows: LedgerRow[] = (payments ?? []).map((p) => {
    const order = orderById.get(p.order_id);
    return {
      id: p.id,
      createdAt: p.created_at,
      orderCode: order?.short_code ?? '—',
      source: order?.source ?? 'web',
      mobile: order?.customer_mobile ?? null,
      isLoyaltyFree: order?.is_loyalty_free ?? false,
      method: p.method,
      state: p.state,
      amountCents: p.amount_cents,
      reference: p.reference,
      rejectedReason: p.rejected_reason,
      takenBy: p.taken_by ? (staffById.get(p.taken_by) ?? '—') : '—',
    };
  });

  return <PaymentsLedger rows={rows} />;
}
