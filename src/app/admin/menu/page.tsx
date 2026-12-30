import { requireStaff } from '@/lib/queries/auth';
import { getMenuData } from '@/lib/queries/menu';
import MenuTable from './MenuTable';

/**
 * Task 9 in BUILD-PHASE-1.md. Board: MenuAdmin (price + availability only —
 * Add drink, Export as IG card, drag-to-reorder and Archived aren't in this
 * task's done-when, left out rather than built unasked).
 */
export default async function MenuPage() {
  const { supabase, staff } = await requireStaff();
  const { locationId, categories, products } = await getMenuData(supabase);

  return (
    <MenuTable
      staffId={staff.id}
      locationId={locationId}
      canEditPrice={staff.role === 'manager' || staff.role === 'owner'}
      categories={categories}
      products={products}
    />
  );
}
