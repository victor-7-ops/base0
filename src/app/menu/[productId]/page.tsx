import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { formatPeso } from '@/lib/money';
import { getDrinkMeta, getDrinkDetail } from '@/lib/queries/drink';
import DrinkAddForm from './DrinkAddForm';

export async function generateMetadata({
  params,
}: {
  params: { productId: string };
}): Promise<Metadata> {
  const supabase = createClient();
  const product = await getDrinkMeta(supabase, params.productId);
  if (!product) return {};
  const title = `${product.name} · Base 0`;
  const description = `${formatPeso(product.price_cents)} — ${product.description ?? 'From Base 0, 20 Lemon St.'}`;
  return { title, description, openGraph: { title, description } };
}

/** Board: Drink. */
export default async function DrinkPage({ params }: { params: { productId: string } }) {
  const supabase = createClient();
  const product = await getDrinkDetail(supabase, params.productId);

  if (!product) notFound();

  return (
    <main className="flex min-h-screen flex-col bg-shop-page text-shop-ink">
      <div className="flex h-[186px] shrink-0 items-center justify-center bg-shop-line text-xs text-shop-muted">
        {product.name} photo
      </div>

      <div className="flex flex-grow flex-col gap-4 px-5 pt-4.5">
        <div>
          <div className="flex items-start justify-between gap-3">
            <Link href="/menu" className="text-sm font-semibold text-shop-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
              ← Menu
            </Link>
            <div className="whitespace-nowrap text-lg font-semibold text-gold">
              {formatPeso(product.price_cents)}
            </div>
          </div>
          <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight text-gold">
            {product.name}
          </h1>
          <div className="mt-1.5 flex items-center gap-2">
            {product.sizeLabel && (
              <span className="rounded-full bg-[#23201C] px-2.5 py-1 text-[11px] font-semibold text-gold">
                {product.sizeLabel}
              </span>
            )}
            {product.description && (
              <span className="text-xs text-shop-muted">{product.description}</span>
            )}
          </div>
          {!product.available && (
            <p className="mt-2 text-sm font-semibold text-shop-danger">Sold out today</p>
          )}
        </div>

        <DrinkAddForm
          productId={product.id}
          name={product.name}
          sizeLabel={product.sizeLabel}
          priceCents={product.price_cents}
          available={product.available}
          addons={product.addons}
        />
      </div>
    </main>
  );
}
