import type { SupabaseClient } from '@supabase/supabase-js';

export async function redeemLoyalty(
  supabase: SupabaseClient,
  args: { orderId: string; mobile: string },
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('staff_redeem_loyalty', {
    p_order_id: args.orderId,
    p_mobile: args.mobile,
  });
  return { error: error?.message ?? null };
}
