import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import ManualOrderForm, { type ManualProduct } from './ManualOrderForm';

/**
 * Task 8 in BUILD-PHASE-1.md. Board: AdminOps (manual-entry section).
 *
 * A barista enters an order by hand when a tablet is down. source='staff',
 * entered_by set — same two places (ledger, day close) already show that
 * tag, built in sessions 6 and 8.
 */
export default async function ManualOrderPage() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const { data: staff } = await supabase
    .from('staff')
    .select('id')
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

  return (
    <ManualOrderForm locationId={location?.id ?? ''} products={flatProducts} />
  );
}
