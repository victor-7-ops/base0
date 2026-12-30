import type { SupabaseClient } from '@supabase/supabase-js';
import type { LoyaltyOrder } from '@/app/admin/loyalty/LoyaltyPanel';

export async function getLoyaltyCandidates(supabase: SupabaseClient): Promise<LoyaltyOrder[]> {
  const { data: orders } = await supabase
    .from('orders')
    .select('id, short_code, customer_mobile, placed_at, fulfilment')
    .not('customer_mobile', 'is', null)
    .order('placed_at', { ascending: false })
    .limit(20);

  const { data: redeemedRows } = await supabase
    .from('loyalty_redemptions')
    .select('order_id');
  const redeemedOrderIds = new Set((redeemedRows ?? []).map((r) => r.order_id));

  const candidates = (orders ?? []).filter((o) => !redeemedOrderIds.has(o.id));

  const loyaltyOrders: LoyaltyOrder[] = [];
  for (const o of candidates) {
    const { data: standing } = await supabase
      .rpc('loyalty_standing', { p_mobile: o.customer_mobile })
      .single<{ stamps: number; needed: number; free_due: boolean }>();
    loyaltyOrders.push({
      id: o.id,
      shortCode: o.short_code,
      mobile: o.customer_mobile!,
      fulfilment: o.fulfilment,
      stamps: standing?.stamps ?? 0,
      needed: standing?.needed ?? 10,
      freeDue: standing?.free_due ?? false,
    });
  }

  return loyaltyOrders;
}
