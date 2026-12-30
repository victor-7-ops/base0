import { redirect } from 'next/navigation';
import { requireStaff } from '@/lib/queries/auth';
import { getSettingsData } from '@/lib/queries/settings';
import SettingsForm from './SettingsForm';

export default async function SettingsPage() {
  const { supabase, staff } = await requireStaff();
  if (staff.role === 'barista') redirect('/admin');

  const s = await getSettingsData(supabase);

  return (
    <SettingsForm
      gcashAccountName={s.gcashAccountName}
      gcashAccountNumber={s.gcashAccountNumber}
      gcashQrUrl={s.gcashQrUrl}
      staff={s.staff}
      isOwner={staff.role === 'owner'}
      locationId={s.locationId}
      prepMinutes={s.prepMinutes}
      slotMinutes={s.slotMinutes}
      hours={s.hours}
      capacityBandId={s.capacityBandId}
      drinksPerSlot={s.drinksPerSlot}
    />
  );
}
