import type { SupabaseClient } from '@supabase/supabase-js';

export type OrderStatusRow = {
  short_code: string;
  status: string;
  customer_name: string;
  total_cents: number;
  pickup_slot_start: string | null;
  declined_reason: string | null;
  gcash_account_name: string | null;
  gcash_account_number: string | null;
  gcash_qr_url: string | null;
  payment_state: string | null;
  payment_rejected_reason: string | null;
  payment_rejected_note: string | null;
  pay_window_minutes: number;
};

export async function getOrderStatus(
  supabase: SupabaseClient,
  orderId: string,
): Promise<OrderStatusRow | null> {
  const { data } = await supabase.rpc('public_get_order', { p_order_id: orderId });
  return data?.[0] ?? null;
}
