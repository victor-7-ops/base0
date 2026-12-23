'use client';

import { createBrowserClient } from '@supabase/ssr';

/**
 * Browser client. Uses the anon key, so every query runs under RLS as the
 * signed-in staff member. That is the point — see CLAUDE.md rule 4.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
