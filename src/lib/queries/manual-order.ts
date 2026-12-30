import type { SupabaseClient } from '@supabase/supabase-js';
import type { ManualProduct } from '@/app/admin/manual/ManualOrderForm';

export async function getManualOrderData(supabase: SupabaseClient): Promise<{
  locationId: string;
  products: ManualProduct[];
}> {
  // AUDIT-6 finding 1: must be the shop, not whichever location Postgres
  // hands back first — a pop-up (/admin/locations) is a second row now.
  const { data: location } = await supabase
    .from('locations')
    .select('id')
    .eq('kind', 'shop')
    .limit(1)
    .single();

  const { data: products } = await supabase
    .from('products')
    .select('id, name, price_cents, categories(size_label)')
    .eq('archived', false)
    .order('sort_order');

  const flatProducts: ManualProduct[] = (products ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    price_cents: p.price_cents,
    size_label: Array.isArray(p.categories)
      ? (p.categories[0]?.size_label ?? '')
      : ((p.categories as { size_label: string } | null)?.size_label ?? ''),
  }));

  return { locationId: location?.id ?? '', products: flatProducts };
}
