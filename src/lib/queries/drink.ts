import type { SupabaseClient } from '@supabase/supabase-js';

export type DrinkMetaProduct = { name: string; description: string | null; price_cents: number };

export async function getDrinkMeta(
  supabase: SupabaseClient,
  productId: string,
): Promise<DrinkMetaProduct | null> {
  const { data: product } = await supabase
    .from('products')
    .select('name, description, price_cents')
    .eq('id', productId)
    .single();
  return product;
}

export type DrinkDetail = {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  category_id: string;
  sizeLabel: string;
  available: boolean;
  addons: { id: string; name: string; price_cents: number }[];
};

export async function getDrinkDetail(
  supabase: SupabaseClient,
  productId: string,
): Promise<DrinkDetail | null> {
  const { data: product } = await supabase
    .from('products')
    .select('id, name, description, price_cents, category_id, categories(size_label)')
    .eq('id', productId)
    .eq('archived', false)
    .single();

  if (!product) return null;

  const { data: productAddons } = await supabase
    .from('product_addons')
    .select('addons(id, name, price_cents)')
    .eq('product_id', product.id);

  // AUDIT-8 finding 3: /menu greys out a sold-out item and removes its link,
  // but this page is reachable directly (bookmark, shared link, back button)
  // with no awareness of location_products at all. Same default as /menu:
  // no row for this location means available.
  const { data: location } = await supabase
    .from('locations')
    .select('id')
    .eq('kind', 'shop')
    .eq('active', true)
    .limit(1)
    .single();
  const { data: availabilityRow } = location
    ? await supabase
        .from('location_products')
        .select('available')
        .eq('location_id', location.id)
        .eq('product_id', product.id)
        .maybeSingle()
    : { data: null };

  return {
    id: product.id,
    name: product.name,
    description: product.description,
    price_cents: product.price_cents,
    category_id: product.category_id,
    sizeLabel: (product.categories as unknown as { size_label: string } | null)?.size_label ?? '',
    available: availabilityRow?.available ?? true,
    addons: (productAddons ?? []).map(
      (pa) => pa.addons as unknown as { id: string; name: string; price_cents: number },
    ),
  };
}
