import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';

/**
 * Not a task on its own — task 2 needs a way into the admin at all.
 * Email + password only; Supabase Auth does the rest.
 */
export default function LoginPage({
  searchParams,
}: {
  searchParams: { next?: string; error?: string };
}) {
  const next = searchParams.next === '/kiosk' ? '/kiosk' : '/admin';
  const error = searchParams.error;

  async function signIn(formData: FormData) {
    'use server';
    const email = String(formData.get('email') ?? '');
    const password = String(formData.get('password') ?? '');
    const dest = String(formData.get('next') ?? '/admin');
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      redirect(`/admin/login?error=${encodeURIComponent(error.message)}`);
    }
    redirect(dest);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-staff-page">
      <form action={signIn} className="w-full max-w-sm rounded-xl bg-staff-card p-8 shadow-sm">
        <input type="hidden" name="next" value={next} />
        <h1 className="font-display text-2xl text-staff-ink">Base 0 admin</h1>
        <p className="mt-1 text-sm text-staff-muted">Sign in to the queue.</p>
        {error && (
          <div role="alert" className="mt-4 rounded-md bg-[#FBEEEA] px-3 py-2.5 text-sm font-semibold text-staff-danger">
            {error === 'Invalid login credentials' ? 'Wrong email or password.' : error}
          </div>
        )}
        <label className="mt-6 block text-sm font-medium text-staff-ink">
          Email
          <input
            name="email"
            type="email"
            autoComplete="username"
            required
            className="mt-1 h-11 w-full rounded-md border border-staff-line px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
          />
        </label>
        <label className="mt-4 block text-sm font-medium text-staff-ink">
          Password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="mt-1 h-11 w-full rounded-md border border-staff-line px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
          />
        </label>
        <button
          type="submit"
          className="mt-6 h-11 w-full cursor-pointer rounded-md bg-staff-nav text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
        >
          Sign in
        </button>
      </form>
    </main>
  );
}
