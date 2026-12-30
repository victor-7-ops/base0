import type { SupabaseClient } from '@supabase/supabase-js';

export type SettingsData = {
  gcashAccountName: string;
  gcashAccountNumber: string;
  gcashQrUrl: string;
  staff: { id: string; display_name: string; role: string }[];
  locationId: string | null;
  prepMinutes: number;
  slotMinutes: number;
  hours: { day_of_week: number; online_open: string | null; online_close: string | null }[];
  capacityBandId: string | null;
  drinksPerSlot: number;
};

export async function getSettingsData(supabase: SupabaseClient): Promise<SettingsData> {
  const { data: settings } = await supabase
    .from('store_settings')
    .select('gcash_account_name, gcash_account_number, gcash_qr_url')
    .single();

  const { data: owners } = await supabase
    .from('staff')
    .select('id, display_name, role')
    .in('role', ['owner', 'manager'])
    .order('role');

  const { data: location } = await supabase
    .from('locations')
    .select('id, prep_minutes, slot_minutes')
    .eq('kind', 'shop')
    .eq('active', true)
    .limit(1)
    .single();

  const { data: hours } = location
    ? await supabase
        .from('opening_hours')
        .select('day_of_week, online_open, online_close')
        .eq('location_id', location.id)
    : { data: [] };

  const { data: capacity } = location
    ? await supabase
        .from('capacity_bands')
        .select('id, drinks_per_slot')
        .eq('location_id', location.id)
        .limit(1)
        .maybeSingle()
    : { data: null };

  return {
    gcashAccountName: settings?.gcash_account_name ?? '',
    gcashAccountNumber: settings?.gcash_account_number ?? '',
    gcashQrUrl: settings?.gcash_qr_url ?? '',
    staff: owners ?? [],
    locationId: location?.id ?? null,
    prepMinutes: location?.prep_minutes ?? 5,
    slotMinutes: location?.slot_minutes ?? 15,
    hours: hours ?? [],
    capacityBandId: capacity?.id ?? null,
    drinksPerSlot: capacity?.drinks_per_slot ?? 8,
  };
}
