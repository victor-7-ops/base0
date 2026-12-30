import type { SupabaseClient } from '@supabase/supabase-js';

export async function updateProductPrice(
  supabase: SupabaseClient,
  args: { productId: string; productName: string; fromCents: number; toCents: number; staffId: string },
): Promise<{ error: string | null }> {
  const { data: updated, error: updateErr } = await supabase
    .from('products')
    .update({ price_cents: args.toCents })
    .eq('id', args.productId)
    .select('id');
  if (updateErr) return { error: updateErr.message };
  if (!updated || updated.length === 0) {
    // RLS silently excludes the row from a zero-match update instead of
    // erroring -- treat "nothing updated" as the failure it is.
    return { error: "Price wasn't saved -- you may not have permission." };
  }

  // Price changes are logged against the person who made them (rule: done
  // when the change is in audit_log with a name against it).
  const { error: auditErr } = await supabase.from('audit_log').insert({
    staff_id: args.staffId,
    action: 'price_change',
    entity: 'product',
    entity_id: args.productId,
    detail: { product_name: args.productName, from_cents: args.fromCents, to_cents: args.toCents },
  });
  if (auditErr) return { error: `Price saved, but audit log failed: ${auditErr.message}` };
  return { error: null };
}

export async function toggleProductAvailable(
  supabase: SupabaseClient,
  args: { locationId: string; productId: string; nextAvailable: boolean; staffId: string },
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('location_products')
    .update({
      available: args.nextAvailable,
      sold_out_at: args.nextAvailable ? null : new Date().toISOString(),
      sold_out_by: args.nextAvailable ? null : args.staffId,
    })
    .eq('location_id', args.locationId)
    .eq('product_id', args.productId);
  return { error: error?.message ?? null };
}
