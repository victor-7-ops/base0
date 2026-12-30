import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import LocationsPanel from './LocationsPanel';

/** Board: AdminLocations (popup on/off only — Task 9, BUILD-PHASE-2.md). */
export default async function LocationsPage() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const { data: staff } = await supabase
    .from('staff')
    .select('role')
    .eq('auth_user_id', user.id)
    .single();
  if (!staff || staff.role === 'barista') redirect('/admin');

  const { data: locations } = await supabase
    .from('locations')
    .select('id, name, kind, active, live_until')
    .order('kind');

  return <LocationsPanel locations={locations ?? []} />;
}
