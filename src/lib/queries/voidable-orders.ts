import type { SupabaseClient } from '@supabase/supabase-js';
import type { VoidableOrder } from '@/app/admin/void/VoidPanel';

export async function getVoidableOrders(supabase: SupabaseClient): Promise<VoidableOrder[]> {
  const { data: orders } = await supabase
    .from('orders')
    .select('id, short_code, source, total_cents, paid_at, status')
    .in('status', ['placed', 'accepted', 'paid', 'preparing', 'ready'])
    .order('placed_at', { ascending: false });

  return (orders ?? []).map((o) => ({
    id: o.id,
    shortCode: o.short_code,
    source: o.source,
    totalCents: o.total_cents,
    isPaid: o.paid_at !== null,
  }));
}
