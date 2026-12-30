import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * AUDIT-8: `src/lib/supabase/server.ts` has always said "the middleware
 * refreshes the session instead" — but this file never existed. Server
 * Components can't write cookies back to the browser (that's why its
 * setAll is wrapped in a swallowed try/catch), so with no middleware a
 * refreshed access token never reaches the browser. With rotating
 * refresh tokens (Supabase's default), the next request reuses the same
 * already-spent refresh token and fails — logging staff out mid-shift
 * instead of silently staying signed in.
 */
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list: { name: string; value: string; options?: CookieOptions }[]) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Stakeholder has no business on the operational staff surface (queue,
  // void, payments, customer mobiles) -- only its own read-only dashboard.
  // One place to enforce it, so no /admin page has to remember to.
  const path = request.nextUrl.pathname;
  if (user && path.startsWith('/admin') && path !== '/admin/login') {
    const { data: staff } = await supabase
      .from('staff')
      .select('role')
      .eq('auth_user_id', user.id)
      .single();
    if (staff?.role === 'stakeholder') {
      return NextResponse.redirect(new URL('/stakeholder', request.url));
    }
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
