import type { SupabaseClient } from '@supabase/supabase-js';
import type { MenuProduct } from '@/app/admin/menu/MenuTable';

export type MenuCategory = { id: string; name: string; sort_order: number };

export async function getMenuData(supabase: SupabaseClient): Promise<{
  locationId: string;
  categories: MenuCategory[];
  products: MenuProduct[];
}> {
  // AUDIT-6 finding 1: must be the shop, not whichever location Postgres
  // hands back first — a pop-up (/admin/locations) is a second row now.
  const { data: location } = await supabase
    .from('locations')
    .select('id')
    .eq('kind', 'shop')
    .limit(1)
    .single();

  const { data: categories } = await supabase
    .from('categories')
    .select('id, name, sort_order')
    .eq('archived', false)
    .order('sort_order');

  const { data: products } = await supabase
    .from('products')
    .select(
      'id, category_id, name, price_cents, image_url, sort_order, location_products!inner(available)',
    )
    .eq('archived', false)
    .eq('location_products.location_id', location?.id ?? '')
    .order('sort_order');

  const flatProducts: MenuProduct[] = (products ?? []).map((p) => ({
    id: p.id,
    category_id: p.category_id,
    name: p.name,
    price_cents: p.price_cents,
    image_url: p.image_url,
    available: Array.isArray(p.location_products)
      ? (p.location_products[0]?.available ?? true)
      : true,
  }));

  return { locationId: location?.id ?? '', categories: categories ?? [], products: flatProducts };
}
