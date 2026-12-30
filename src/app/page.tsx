import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { formatPeso } from '@/lib/money';

/**
 * Public home. Board: Home. Anonymous, read-only — no cart yet (task 2).
 */
export default async function Page() {
  const supabase = createClient();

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

  return (
    <main className="flex min-h-screen flex-col bg-shop-page text-shop-ink">
      <div className="px-5 pb-6 pt-8">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold">
          From humble beginnings
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold leading-tight text-[#F4EDE1]">
          Specialty coffee
          <br />
          on Lemon St.
        </h1>
        {isOpen !== null && (
          <span className="mt-3 inline-block rounded-full bg-gold px-3 py-1.5 text-[10px] font-semibold tracking-wide text-gold-on">
            {isOpen ? 'OPEN NOW' : 'CLOSED'}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-4 px-5 pb-6">
        <div className="flex flex-col gap-2">
          <Link
            href="/menu"
            className="flex h-[54px] cursor-pointer items-center justify-center rounded-lg bg-gold text-[15px] font-semibold text-gold-on focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          >
            View menu
          </Link>
          <p className="text-center text-[11px] text-shop-muted">
            Order ahead and pay by GCash, or walk in — your call.
          </p>
        </div>

        {popular && popular.length > 0 && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between">
              <span className="text-[13px] font-semibold text-[#F4EDE1]">Popular today</span>
              <Link href="/menu" className="text-xs font-semibold text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
                Full menu
              </Link>
            </div>
            <div className="flex gap-2.5">
              {popular.map((p) => (
                <Link
                  key={p.id}
                  href={`/menu/${p.id}`}
                  className="min-w-0 flex-1 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                >
                  <div className="aspect-square rounded-lg bg-shop-line" />
                  <div className="mt-1.5 text-xs font-semibold text-[#F4EDE1]">{p.name}</div>
                  <div className="text-xs text-gold">{formatPeso(p.price_cents)}</div>
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-2.5 rounded-lg border border-shop-line bg-shop-card p-3.5">
          <div className="shrink-0 font-display text-2xl leading-none text-shop-muted">01</div>
          <p className="text-xs leading-relaxed text-shop-muted">
            We confirm your order first, then ask for payment — so you never pay for something
            we&rsquo;ve run out of.
          </p>
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-shop-line bg-[#120F0C] px-5 py-3.5">
        <p className="text-[11px] leading-relaxed text-shop-muted">
          20 Lemon St., Basak San Nicolas
          <br />
          Walk-ins 5 – 10 PM
        </p>
        <a
          href="https://www.instagram.com/base0cafe/"
          className="text-xs font-semibold text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          Instagram &rarr;
        </a>
      </div>
    </main>
  );
}
