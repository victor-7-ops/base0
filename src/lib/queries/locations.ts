import type { SupabaseClient } from '@supabase/supabase-js';

export type AdminLocation = {
  id: string;
  name: string;
  kind: string;
  active: boolean;
  live_until: string | null;
};

export async function getLocations(supabase: SupabaseClient): Promise<AdminLocation[]> {
  const { data } = await supabase
    .from('locations')
    .select('id, name, kind, active, live_until')
    .order('kind');
  return data ?? [];
}
