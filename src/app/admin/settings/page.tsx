import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import SettingsForm from './SettingsForm';

export default async function SettingsPage() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const { data: staff } = await supabase
    .from('staff')
    .select('id, role')
    .eq('auth_user_id', user.id)
    .single();
  if (!staff || staff.role === 'barista') redirect('/admin');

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

  return (
    <SettingsForm
      gcashAccountName={settings?.gcash_account_name ?? ''}
      gcashAccountNumber={settings?.gcash_account_number ?? ''}
      gcashQrUrl={settings?.gcash_qr_url ?? ''}
      staff={owners ?? []}
      isOwner={staff.role === 'owner'}
      locationId={location?.id ?? null}
      prepMinutes={location?.prep_minutes ?? 5}
      slotMinutes={location?.slot_minutes ?? 15}
      hours={hours ?? []}
      capacityBandId={capacity?.id ?? null}
      drinksPerSlot={capacity?.drinks_per_slot ?? 8}
    />
  );
}
