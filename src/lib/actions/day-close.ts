import type { SupabaseClient } from '@supabase/supabase-js';

export async function closeDay(
  supabase: SupabaseClient,
  args: { locationId: string; cashCountedCents: number; gcashReceivedCents: number; note: string | null },
): Promise<{ error: string | null; alreadyClosed: boolean }> {
  const { error } = await supabase.rpc('staff_close_day', {
    p_location_id: args.locationId,
    p_cash_counted_cents: args.cashCountedCents,
    p_gcash_received_cents: args.gcashReceivedCents,
    p_note: args.note,
  });
  if (!error) return { error: null, alreadyClosed: false };
  if (error.code === '23505') return { error: 'Today is already closed.', alreadyClosed: true };
  return { error: error.message ?? 'Could not close the day.', alreadyClosed: false };
}
