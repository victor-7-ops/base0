import type { SupabaseClient } from '@supabase/supabase-js';

export type OrderStatus =
  | 'placed' | 'accepted' | 'paid' | 'preparing'
  | 'ready' | 'collected' | 'declined' | 'expired' | 'voided';

/**
 * Move an order along.
 *
 * Telegram and the dashboard are two ways into the same order, so this is
 * guarded on the CURRENT status in the database. A stale tap updates zero
 * rows and is a silent no-op.
 *
 * `false` means someone else already moved it. That is a normal outcome —
 * do not retry, do not show an error. Refresh and move on.
 */
export async function advanceOrderStatus(
  supabase: SupabaseClient,
  args: { orderId: string; from: OrderStatus; to: OrderStatus },
): Promise<boolean> {
  const { data, error } = await supabase.rpc('advance_order_status', {
    p_order_id: args.orderId,
    p_from: args.from,
    p_to: args.to,
  });
  if (error) throw error;
  return (data as number) > 0;
}

/** Opportunistic expiry sweep, run whenever a barista opens the queue. */
export async function expireUnpaidOrders(supabase: SupabaseClient): Promise<void> {
  await supabase.rpc('expire_unpaid_orders');
}
