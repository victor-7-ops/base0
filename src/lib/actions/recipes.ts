import type { SupabaseClient } from '@supabase/supabase-js';

export async function saveRecipeLines(
  supabase: SupabaseClient,
  target:
    | { kind: 'product'; productId: string }
    | { kind: 'addon'; addonId: string; optionId: string | null },
  lines: { stock_item_id: string; quantity: string }[],
): Promise<{ error: string | null }> {
  const validLines = lines.filter((l) => l.quantity.trim() && Number(l.quantity) > 0);

  let delQuery = supabase.from('recipe_lines').delete();
  delQuery = target.kind === 'product'
    ? delQuery.eq('product_id', target.productId)
    : target.optionId
      ? delQuery.eq('addon_id', target.addonId).eq('addon_option_id', target.optionId)
      : delQuery.eq('addon_id', target.addonId).is('addon_option_id', null);
  const { error: delErr } = await delQuery;
  if (delErr) return { error: delErr.message };

  if (validLines.length > 0) {
    const { error: insErr } = await supabase.from('recipe_lines').insert(
      validLines.map((l) =>
        target.kind === 'product'
          ? { product_id: target.productId, stock_item_id: l.stock_item_id, quantity: Number(l.quantity) }
          : { addon_id: target.addonId, addon_option_id: target.optionId, stock_item_id: l.stock_item_id, quantity: Number(l.quantity) },
      ),
    );
    if (insErr) return { error: insErr.message };
  }

  return { error: null };
}
