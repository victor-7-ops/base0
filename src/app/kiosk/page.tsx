import { requireStaff } from '@/lib/queries/auth';
import { getKioskData } from '@/lib/queries/kiosk';
import KioskApp from './KioskApp';

/**
 * Task 3 in BUILD-PHASE-1.md. Design boards: Kiosk, KioskDone.
 *
 * Counter/door tablet. Order is created with source='kiosk' straight into
 * 'accepted' (payment is asked for next, at the counter — that screen is
 * task 4/QueueCash, not built yet, so an order sent here is briefly
 * invisible on the task-2 queue until then. Expected, not a bug.)
 *
 * Add-ons: resolved — the real menu has one flat "Customizations & Add-ons"
 * box, no per-drink split, so all 4 apply to every product (0008 migration).
 */
export default async function KioskPage() {
  const { supabase, staff } = await requireStaff({ redirectTo: '/admin/login?next=/kiosk' });
  const data = await getKioskData(supabase);

  return (
    <KioskApp
      staffId={staff.id}
      locationId={data.locationId}
      categories={data.categories}
      products={data.products}
      addons={data.addons}
      gcashAccountName={data.gcashAccountName}
      gcashAccountNumber={data.gcashAccountNumber}
      gcashQrUrl={data.gcashQrUrl}
    />
  );
}
