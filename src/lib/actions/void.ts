import type { SupabaseClient } from '@supabase/supabase-js';

export type VoidReason = 'customer_left' | 'tapped_by_mistake' | 'spilled_or_remade' | 'other';

/**
 * Task 6 in BUILD-PHASE-1.md. CLAUDE.md rule 7: voiding an unpaid order is a
 * barista action; voiding a paid one needs the owner.
 *
 * AUDIT-12: this used to do the update itself, taking staffId and an
 * isOwner flag straight from the client -- nothing stopped a tampered
 * client from naming a different staffId, forging another person's
 * approval on a paid void. `staff_void_order` derives both the staff id
 * and the owner check from auth.uid() itself, server-side.
 */
export async function voidOrder(
  supabase: SupabaseClient,
  args: { orderId: string; reason: VoidReason },
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabase.rpc('staff_void_order', {
    p_order_id: args.orderId,
    p_reason: args.reason,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
