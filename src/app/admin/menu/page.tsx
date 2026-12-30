import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import MenuTable, { type MenuProduct } from './MenuTable';

/**
 * Task 9 in BUILD-PHASE-1.md. Board: MenuAdmin (price + availability only —
 * Add drink, Export as IG card, drag-to-reorder and Archived aren't in this
 * task's done-when, left out rather than built unasked).
 */
export default async function MenuPage() {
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

  return (
    <MenuTable
      staffId={staff.id}
      locationId={location?.id ?? ''}
      canEditPrice={staff.role === 'manager' || staff.role === 'owner'}
      categories={categories ?? []}
      products={flatProducts}
    />
  );
}
