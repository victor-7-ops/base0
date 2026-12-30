import type { SupabaseClient } from '@supabase/supabase-js';

export async function getHomeData(supabase: SupabaseClient): Promise<{
  isOpen: boolean | null;
  popular: { id: string; name: string; price_cents: number }[];
}> {
  const { data: location } = await supabase
    .from('locations')
    .select('id, name')
    .eq('kind', 'shop')
    .eq('active', true)
    .limit(1)
    .single();

  const { data: isOpen } = location
    ? await supabase.rpc('location_is_open', { p_location: location.id })
    : { data: null };

  const { data: popular } = await supabase
    .from('products')
    .select('id, name, price_cents')
    .eq('archived', false)
    .limit(3);

  return { isOpen, popular: popular ?? [] };
}
