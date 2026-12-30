import { redirect } from 'next/navigation';
import { requireStaff } from '@/lib/queries/auth';
import { getRecipeData } from '@/lib/queries/recipes';
import RecipeEditor from './RecipeEditor';

/** Phase 4 Task 2. Board: AdminRecipes. */
export default async function RecipesPage() {
  const { supabase, staff } = await requireStaff();
  if (staff.role === 'barista') redirect('/admin');

  const { products, addonTargets, stockItems } = await getRecipeData(supabase);

  return <RecipeEditor products={products} addonTargets={addonTargets} stockItems={stockItems} />;
}
