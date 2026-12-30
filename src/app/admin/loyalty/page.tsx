import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import LoyaltyPanel, { type LoyaltyOrder } from './LoyaltyPanel';

/**
 * Task 11 in BUILD-PHASE-1.md. Board: AdminOps ("Loyalty, as staff see it").
 * Surfaced during the task 10 dry run: loyalty_standing() already counted
 * correctly, but nothing showed a barista when a mobile hit 10, and (fixed
 * alongside this) the kiosk never wrote to loyalty_stamps in the first
 * place.
 */
export default async function LoyaltyPage() {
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

  return <LoyaltyPanel orders={loyaltyOrders} />;
}
