import type { SupabaseClient } from '@supabase/supabase-js';

export type PublicCategory = { id: string; name: string; size_label: string; sort_order: number };
export type PublicProduct = {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  category_id: string;
};

export async function getPublicMenu(
  supabase: SupabaseClient,
  selectedCategoryId: string | undefined,
): Promise<{
  categories: PublicCategory[];
  active: PublicCategory | undefined;
  products: PublicProduct[];
  availableMap: Map<string, boolean>;
}> {
  const { data: location } = await supabase
    .from('locations')
    .select('id')
    .eq('kind', 'shop')
    .eq('active', true)
    .limit(1)
    .single();

  const { data: categories } = await supabase
    .from('categories')
    .select('id, name, size_label, sort_order')
    .eq('archived', false)
    .order('sort_order', { ascending: true });

  const active = categories?.find((c) => c.id === selectedCategoryId) ?? categories?.[0];

  const { data: products } = active
    ? await supabase
        .from('products')
        .select('id, name, description, price_cents, category_id')
        .eq('category_id', active.id)
        .eq('archived', false)
        .order('name', { ascending: true })
    : { data: [] };

  const { data: availability } = location
    ? await supabase
        .from('location_products')
        .select('product_id, available')
        .eq('location_id', location.id)
    : { data: [] };

  const availableMap = new Map((availability ?? []).map((a) => [a.product_id, a.available]));

  return { categories: categories ?? [], active, products: products ?? [], availableMap };
}
