import type { SupabaseClient } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export type CurrentStaff = { id: string; display_name: string; role: string };

/**
 * Phase 7: the auth-guard pattern repeated at the top of every admin
 * Server Component page, unified into one call. Creates the server client
 * itself and hands it back, so the page never imports '@/lib/supabase/server'
 * directly (the boundary rule). `redirect()` thrown here still works --
 * Next.js catches it as a special error regardless of where it's thrown.
 */
export async function requireStaff(
  opts?: { redirectTo?: string },
): Promise<{ supabase: SupabaseClient; staff: CurrentStaff }> {
  const redirectTo = opts?.redirectTo ?? '/admin/login';
  const supabase = createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(redirectTo);

  const { data: staff } = await supabase
    .from('staff')
    .select('id, display_name, role')
    .eq('auth_user_id', user.id)
    .single();
  if (!staff) redirect(redirectTo);

  return { supabase, staff };
}

/**
 * Like requireStaff, but a signed-in account with no staff row gets
 * `staff: null` back instead of a redirect loop to login — used by
 * admin/page.tsx so it can show a message instead.
 */
export async function requireUserOptionalStaff(
  opts?: { redirectTo?: string },
): Promise<{ supabase: SupabaseClient; staff: CurrentStaff | null }> {
  const redirectTo = opts?.redirectTo ?? '/admin/login';
  const supabase = createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(redirectTo);

  const { data: staff } = await supabase
    .from('staff')
    .select('id, display_name, role')
    .eq('auth_user_id', user.id)
    .single();

  return { supabase, staff: staff ?? null };
}
