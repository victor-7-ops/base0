import { redirect } from 'next/navigation';
import { requireStaff } from '@/lib/queries/auth';
import { getLocations } from '@/lib/queries/locations';
import LocationsPanel from './LocationsPanel';

/** Board: AdminLocations (popup on/off only — Task 9, BUILD-PHASE-2.md). */
export default async function LocationsPage() {
  const { supabase, staff } = await requireStaff();
  if (staff.role === 'barista') redirect('/admin');

  const locations = await getLocations(supabase);

  return <LocationsPanel locations={locations} />;
}
