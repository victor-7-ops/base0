import type { SupabaseClient } from '@supabase/supabase-js';
import type { StockItem } from '@/app/admin/inventory/InventoryTable';

export async function getInventory(supabase: SupabaseClient): Promise<StockItem[]> {
  const { data: items } = await supabase
    .from('stock_items')
    .select('id, name, unit, tracking, category, on_hand, par_level, cost_cents_per_unit, last_counted_at')
    .eq('archived', false)
    .order('category')
    .order('name');

  return (items ?? []).map((i) => ({
    ...i,
    on_hand: Number(i.on_hand),
    par_level: i.par_level === null ? null : Number(i.par_level),
  }));
}
