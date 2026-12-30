import type { SupabaseClient } from '@supabase/supabase-js';
import type { LedgerRow } from '@/app/admin/payments/PaymentsLedger';

export async function getPaymentsLedger(supabase: SupabaseClient): Promise<LedgerRow[]> {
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

  return (payments ?? []).map((p) => {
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
}
