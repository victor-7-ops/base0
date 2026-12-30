import { requireStaff } from '@/lib/queries/auth';
import { getInventory } from '@/lib/queries/inventory';
import InventoryTable from './InventoryTable';

/** Phase 4 Task 2. Board: AdminInventory. */
export default async function InventoryPage() {
  const { supabase, staff } = await requireStaff();
  const items = await getInventory(supabase);

  return (
    <InventoryTable
      items={items}
      isManager={staff.role === 'manager' || staff.role === 'owner'}
    />
  );
}
