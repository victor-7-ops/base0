import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import KioskApp, { type KioskCategory, type KioskProduct, type KioskAddon } from './KioskApp';

/**
 * Task 3 in BUILD-PHASE-1.md. Design boards: Kiosk, KioskDone.
 *
 * Counter/door tablet. Order is created with source='kiosk' straight into
 * 'accepted' (payment is asked for next, at the counter — that screen is
 * task 4/QueueCash, not built yet, so an order sent here is briefly
 * invisible on the task-2 queue until then. Expected, not a bug.)
 *
 * Add-ons: resolved — the real menu has one flat "Customizations & Add-ons"
 * box, no per-drink split, so all 4 apply to every product (0008 migration).
 */
export default async function KioskPage() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login?next=/kiosk');

  const { data: staff } = await supabase
    .from('staff')
    .select('id')
    .eq('auth_user_id', user.id)
    .single();
  if (!staff) redirect('/admin/login?next=/kiosk');

  // AUDIT-6 finding 1: must be the shop, not whichever location Postgres
  // hands back first — a pop-up (/admin/locations) is a second row now.
  const { data: location } = await supabase
    .from('locations')
    .select('id')
    .eq('kind', 'shop')
    .limit(1)
    .single();

  const { data: settings } = await supabase
    .from('store_settings')
    .select('gcash_account_name, gcash_account_number, gcash_qr_url')
    .single();

  const { data: categories } = await supabase
    .from('categories')
    .select('id, name, size_label, sort_order')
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

  // Universal (0008): every product has every addon, so one fetch covers all.
  const { data: addons } = await supabase
    .from('addons')
    .select('id, name, price_cents, has_options, addon_options(id, name, sort_order)')
    .eq('archived', false);

  const flatProducts: KioskProduct[] = (products ?? []).map((p) => ({
    id: p.id,
    category_id: p.category_id,
    name: p.name,
    price_cents: p.price_cents,
    image_url: p.image_url,
    // Supabase nests the joined row as an array even for a to-one join.
    available: Array.isArray(p.location_products)
      ? (p.location_products[0]?.available ?? true)
      : true,
  }));

  return (
    <KioskApp
      staffId={staff.id}
      locationId={location?.id ?? ''}
      categories={(categories ?? []) as KioskCategory[]}
      products={flatProducts}
      addons={(addons ?? []) as KioskAddon[]}
      gcashAccountName={settings?.gcash_account_name ?? null}
      gcashAccountNumber={settings?.gcash_account_number ?? null}
      gcashQrUrl={settings?.gcash_qr_url ?? null}
    />
  );
}
