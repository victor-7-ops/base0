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

export async function createStaffOrder(
  supabase: SupabaseClient,
  args: {
    locationId: string;
    customerMobile: string | null;
    items: { product_id: string; quantity: number; addons: unknown[] }[];
    idempotencyKey: string;
  },
): Promise<{ order: { order_id: string; short_code: string } | null; error: string | null }> {
  const { data, error } = await supabase.rpc('staff_create_order', {
    p_location_id: args.locationId,
    p_source: 'staff',
    p_customer_mobile: args.customerMobile,
    p_items: args.items,
    p_idempotency_key: args.idempotencyKey,
  });
  if (error || !data?.[0]) return { order: null, error: error?.message ?? 'Could not create the order.' };
  return { order: data[0], error: null };
}
