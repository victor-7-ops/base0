import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import InventoryTable, { type StockItem } from './InventoryTable';

/** Phase 4 Task 2. Board: AdminInventory. */
export default async function InventoryPage() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const { data: staff } = await supabase
    .from('staff')
    .select('id, display_name, role')
    .eq('auth_user_id', user.id)
    .single();
  if (!staff) redirect('/admin/login');

  const { data: items } = await supabase
    .from('stock_items')
    .select('id, name, unit, tracking, category, on_hand, par_level, cost_cents_per_unit, last_counted_at')
    .eq('archived', false)
    .order('category')
    .order('name');

  const stockItems: StockItem[] = (items ?? []).map((i) => ({
    ...i,
    on_hand: Number(i.on_hand),
    par_level: i.par_level === null ? null : Number(i.par_level),
  }));

  return (
    <InventoryTable
      items={stockItems}
      isManager={staff.role === 'manager' || staff.role === 'owner'}
    />
  );
}
