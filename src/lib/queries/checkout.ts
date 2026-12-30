import type { SupabaseClient } from '@supabase/supabase-js';

export type CheckoutSlot = { slot: string; capacity: number; booked: number };

export async function getCheckoutLocationAndSlots(
  supabase: SupabaseClient,
): Promise<{ locationId: string | null; slots: CheckoutSlot[] }> {
  const { data: location } = await supabase
    .from('locations')
    .select('id')
    .eq('kind', 'shop')
    .eq('active', true)
    .limit(1)
    .single();
  if (!location) return { locationId: null, slots: [] };

  const { data } = await supabase.rpc('public_available_slots', { p_location_id: location.id });
  return { locationId: location.id, slots: data ?? [] };
}
