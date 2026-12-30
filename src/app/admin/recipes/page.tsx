import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import RecipeEditor, { type Product, type StockItemOption } from './RecipeEditor';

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

  return <RecipeEditor products={flat} stockItems={(stockItems ?? []) as StockItemOption[]} />;
}
