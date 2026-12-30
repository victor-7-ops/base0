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

export async function placePublicOrder(
  supabase: SupabaseClient,
  args: {
    locationId: string;
    customerName: string;
    customerMobile: string;
    pickupSlot: string;
    items: { product_id: string; quantity: number; addon_ids: string[] }[];
    idempotencyKey: string;
  },
): Promise<{ order: { order_id: string; notify_token: string } | null; error: string | null }> {
  const { data, error } = await supabase.rpc('public_place_order', {
    p_location_id: args.locationId,
    p_customer_name: args.customerName,
    p_customer_mobile: args.customerMobile,
    p_pickup_slot: args.pickupSlot,
    p_items: args.items,
    p_idempotency_key: args.idempotencyKey,
  });
  if (error) return { order: null, error: error.message };
  return { order: data?.[0] ?? null, error: null };
}

export async function createStaffOrder(
  supabase: SupabaseClient,
  args: {
    locationId: string;
    source?: 'staff' | 'kiosk';
    customerMobile: string | null;
    items: { product_id: string; quantity: number; addons: { addon_id: string; option_id: string | null }[] }[];
    idempotencyKey: string;
  },
): Promise<{ order: { order_id: string; short_code: string } | null; error: string | null }> {
  const { data, error } = await supabase.rpc('staff_create_order', {
    p_location_id: args.locationId,
    p_source: args.source ?? 'staff',
    p_customer_mobile: args.customerMobile,
    p_items: args.items,
    p_idempotency_key: args.idempotencyKey,
  });
  if (error || !data?.[0]) return { order: null, error: error?.message ?? 'Could not create the order.' };
  return { order: data[0], error: null };
}
