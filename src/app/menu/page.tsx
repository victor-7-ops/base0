import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { formatPeso } from '@/lib/money';

/**
 * Public menu. Board: Menu. Anonymous, read-only — no cart yet (task 2).
 * Sold-out drinks show greyed, not hidden, per CLAUDE.md task 1 spec.
 */
export default async function MenuPage({
  searchParams,
}: {
  searchParams: { category?: string };
}) {
  const supabase = createClient();

  const { data: location } = await supabase
    .from('locations')
    .select('id')
    .eq('kind', 'shop')
    .eq('active', true)
    .limit(1)
    .single();

  const { data: categories } = await supabase
    .from('categories')
    .select('id, name, size_label, sort_order')
    .eq('archived', false)
    .order('sort_order', { ascending: true });

  const active = categories?.find((c) => c.id === searchParams.category) ?? categories?.[0];

  const { data: products } = active
    ? await supabase
        .from('products')
        .select('id, name, description, price_cents, category_id')
        .eq('category_id', active.id)
        .eq('archived', false)
        .order('name', { ascending: true })
    : { data: [] };

  const { data: availability } = location
    ? await supabase
        .from('location_products')
        .select('product_id, available')
        .eq('location_id', location.id)
    : { data: [] };

  const availableMap = new Map((availability ?? []).map((a) => [a.product_id, a.available]));

  return (
    <main className="flex min-h-screen flex-col bg-shop-page text-shop-ink">
      <div className="flex items-center justify-between gap-3 border-b border-shop-line bg-shop-card px-5 py-4">
        <Link href="/" className="text-sm font-semibold text-[#F4EDE1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
          ← Base 0
        </Link>
        <span className="rounded-full bg-gold px-2.5 py-1.5 text-[10px] font-semibold text-gold-on">
          MENU
        </span>
      </div>

      <nav aria-label="Categories" className="flex gap-2 overflow-x-auto px-5 py-3.5">
        {(categories ?? []).map((c) => {
          const isActive = c.id === active?.id;
          return (
            <Link
              key={c.id}
              href={`/menu?category=${c.id}`}
              aria-current={isActive ? 'page' : undefined}
              className={`flex h-9 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-3.5 text-[13px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold ${
                isActive
                  ? 'bg-shop-green font-semibold text-[#F4EDE1]'
                  : 'border border-shop-line bg-shop-card text-[#CFC5B6]'
              }`}
            >
              {c.name}
            </Link>
          );
        })}
      </nav>

      <div className="flex flex-col gap-2.5 px-5 pb-8">
        {active && (
          <div className="flex items-baseline justify-between">
            <h1 className="font-display text-2xl font-semibold text-[#F4EDE1]">{active.name}</h1>
            <span className="text-xs text-shop-muted">all {active.size_label}</span>
          </div>
        )}

        {(products ?? []).map((p) => {
          const available = availableMap.get(p.id) ?? true;
          const card = (
            <div
              className={`flex items-center gap-3 rounded-lg border border-shop-line bg-shop-card p-2.5 ${
                available ? '' : 'opacity-45'
              }`}
            >
              <div className={`h-[68px] w-[68px] shrink-0 rounded-lg bg-shop-line ${available ? '' : 'grayscale'}`} />
              <div className="min-w-0 flex-grow">
                <div className="text-[15px] font-semibold text-[#F4EDE1]">{p.name}</div>
                {available ? (
                  <div className="mt-0.5 text-xs text-shop-muted">{p.description}</div>
                ) : (
                  <div className="mt-0.5 text-xs font-semibold text-shop-danger">Sold out today</div>
                )}
              </div>
              <div className={`whitespace-nowrap text-[15px] font-semibold ${available ? 'text-gold' : 'text-shop-muted'}`}>
                {formatPeso(p.price_cents)}
              </div>
            </div>
          );
          return available ? (
            <Link
              key={p.id}
              href={`/menu/${p.id}`}
              className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              {card}
            </Link>
          ) : (
            <div key={p.id}>{card}</div>
          );
        })}
      </div>
    </main>
  );
}
