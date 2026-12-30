import type { SupabaseClient } from '@supabase/supabase-js';

export async function receiveStock(
  supabase: SupabaseClient,
  args: { stockItemId: string; quantity: number; totalPaidCents: number; supplier: string; reference: string },
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('staff_receive_stock', {
    p_stock_item_id: args.stockItemId,
    p_quantity: args.quantity,
    p_total_paid_cents: args.totalPaidCents,
    p_supplier: args.supplier,
    p_reference: args.reference,
  });
  return { error: error?.message ?? null };
}

export async function countStock(
  supabase: SupabaseClient,
  args: { stockItemId: string; countedQty: number },
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('staff_count_stock', {
    p_stock_item_id: args.stockItemId,
    p_counted_qty: args.countedQty,
  });
  return { error: error?.message ?? null };
}

export async function logWaste(
  supabase: SupabaseClient,
  args: { stockItemId: string; quantity: number; reason: string },
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('staff_log_waste', {
    p_stock_item_id: args.stockItemId,
    p_quantity: args.quantity,
    p_reason: args.reason,
  });
  return { error: error?.message ?? null };
}

export async function saveStockCostAndPar(
  supabase: SupabaseClient,
  stockItemId: string,
  patch: { cost_cents_per_unit?: number; par_level?: number },
): Promise<{ error: string | null }> {
  const { error } = await supabase.from('stock_items').update(patch).eq('id', stockItemId);
  return { error: error?.message ?? null };
}
