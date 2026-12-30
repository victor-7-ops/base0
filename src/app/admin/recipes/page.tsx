import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import RecipeEditor, { type AddonTarget, type Product, type StockItemOption } from './RecipeEditor';

/** Phase 4 Task 2. Board: AdminRecipes. */
export default async function RecipesPage() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const { data: staff } = await supabase
    .from('staff')
    .select('id, role')
    .eq('auth_user_id', user.id)
    .single();
  if (!staff || staff.role === 'barista') redirect('/admin');

  const { data: products } = await supabase
    .from('products')
    .select('id, name, price_cents, recipe_lines(id, stock_item_id, quantity, stock_items(name, unit))')
    .eq('archived', false)
    .order('name');

  const { data: stockItems } = await supabase
    .from('stock_items')
    .select('id, name, unit')
    .eq('archived', false)
    .order('name');

  const { data: addons } = await supabase
    .from('addons')
    .select('id, name, archived, addon_options(id, name), recipe_lines(id, addon_option_id, stock_item_id, quantity, stock_items(name, unit))')
    .eq('archived', false)
    .order('name');

  const addonTargets: AddonTarget[] = (addons ?? []).flatMap((a) => {
    const linesFor = (optionId: string | null) =>
      (a.recipe_lines ?? [])
        .filter((l: any) => (l.addon_option_id ?? null) === optionId)
        .map((l: any) => ({
          id: l.id,
          stock_item_id: l.stock_item_id,
          quantity: Number(l.quantity),
          stock_item_name: l.stock_items?.name ?? '',
          unit: l.stock_items?.unit ?? '',
        }));
    if (a.addon_options.length === 0) {
      return [{ key: a.id, label: a.name, addon_id: a.id, option_id: null, lines: linesFor(null) }];
    }
    return a.addon_options.map((o: any) => ({
      key: `${a.id}:${o.id}`,
      label: `${a.name} — ${o.name}`,
      addon_id: a.id,
      option_id: o.id,
      lines: linesFor(o.id),
    }));
  });

  const flat: Product[] = (products ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    price_cents: p.price_cents,
    lines: (p.recipe_lines ?? []).map((l: any) => ({
      id: l.id,
      stock_item_id: l.stock_item_id,
      quantity: Number(l.quantity),
      stock_item_name: l.stock_items?.name ?? '',
      unit: l.stock_items?.unit ?? '',
    })),
  }));

  return <RecipeEditor products={flat} addonTargets={addonTargets} stockItems={(stockItems ?? []) as StockItemOption[]} />;
}
