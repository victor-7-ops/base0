import type { SupabaseClient } from '@supabase/supabase-js';

export async function uploadGcashQr(
  supabase: SupabaseClient,
  file: File,
): Promise<{ url: string | null; error: string | null }> {
  const path = `qr-${Date.now()}.${file.name.split('.').pop()}`;
  const { error: uploadErr } = await supabase.storage.from('gcash-qr').upload(path, file, {
    upsert: true,
  });
  if (uploadErr) return { url: null, error: uploadErr.message };

  const { data } = supabase.storage.from('gcash-qr').getPublicUrl(path);
  const { error: settingsErr } = await supabase
    .from('store_settings')
    .update({ gcash_qr_url: data.publicUrl })
    .eq('id', true);
  if (settingsErr) return { url: null, error: settingsErr.message };

  return { url: data.publicUrl, error: null };
}

export type SaveSettingsArgs = {
  gcashAccountName: string;
  gcashAccountNumber: string;
  locationId: string | null;
  prepMinutes: number;
  slotMinutes: number;
  dayHours: { online_open: string; online_close: string }[];
  capacityBandId: string | null;
  drinksPerSlot: number;
  isOwner: boolean;
  staffRenames: { id: string; currentName: string; newName: string }[];
};

export async function saveSettings(
  supabase: SupabaseClient,
  args: SaveSettingsArgs,
): Promise<{ error: string | null }> {
  const { error: settingsErr } = await supabase
    .from('store_settings')
    .update({
      gcash_account_name: args.gcashAccountName.trim() || null,
      gcash_account_number: args.gcashAccountNumber.trim() || null,
    })
    .eq('id', true);
  if (settingsErr) return { error: settingsErr.message };

  if (args.locationId) {
    const { error: locErr } = await supabase
      .from('locations')
      .update({ prep_minutes: args.prepMinutes, slot_minutes: args.slotMinutes })
      .eq('id', args.locationId);
    if (locErr) return { error: locErr.message };

    const { error: hoursErr } = await supabase.from('opening_hours').upsert(
      args.dayHours.map((h, i) => ({
        location_id: args.locationId,
        day_of_week: i,
        online_open: h.online_open || null,
        online_close: h.online_close || null,
      })),
    );
    if (hoursErr) return { error: hoursErr.message };

    const { error: capErr } = await supabase.from('capacity_bands').upsert({
      id: args.capacityBandId ?? undefined,
      location_id: args.locationId,
      from_time: '00:00',
      to_time: '23:59',
      drinks_per_slot: args.drinksPerSlot,
    });
    if (capErr) return { error: capErr.message };
  }

  if (!args.isOwner) return { error: null };

  for (const s of args.staffRenames) {
    const newName = s.newName.trim();
    if (newName && newName !== s.currentName) {
      const { error: staffErr } = await supabase
        .from('staff')
        .update({ display_name: newName })
        .eq('id', s.id);
      if (staffErr) return { error: staffErr.message };
    }
  }

  return { error: null };
}
