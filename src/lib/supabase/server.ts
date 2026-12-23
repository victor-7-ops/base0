import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';

type CookieToSet = { name: string; value: string; options: CookieOptions };

/**
 * Server client, still on the anon key and still under RLS.
 *
 * There is deliberately no service-role client in this file. If a query only
 * works with the service key, the policy is wrong — fix the policy. See
 * CLAUDE.md rule 4.
 */
export function createClient() {
  const store = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list: CookieToSet[]) => {
          try {
            list.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            // Called from a Server Component; the middleware refreshes the
            // session instead. Safe to ignore here, and only here.
          }
        },
      },
    },
  );
}
