'use client';

import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatPeso, parsePeso } from '@/lib/money';

export type MenuProduct = {
  id: string;
  category_id: string;
  name: string;
  price_cents: number;
  image_url: string | null;
  available: boolean;
};

export default function MenuTable({
  staffId,
  locationId,
  canEditPrice,
  categories,
  products: initialProducts,
}: {
  staffId: string;
  locationId: string;
  canEditPrice: boolean;
  categories: { id: string; name: string }[];
  products: MenuProduct[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [products, setProducts] = useState(initialProducts);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftPrice, setDraftPrice] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visible = categoryFilter
    ? products.filter((p) => p.category_id === categoryFilter)
    : products;

  function startEdit(p: MenuProduct) {
    setEditingId(p.id);
    setDraftPrice(formatPeso(p.price_cents).slice(1));
    setError(null);
  }

  async function savePrice(p: MenuProduct) {
    const newPrice = parsePeso(draftPrice);
    if (newPrice === null || newPrice < 0) {
      setError('Enter a valid price.');
      return;
    }
    setBusyId(p.id);
    setError(null);

    const { data: updated, error: updateErr } = await supabase
      .from('products')
      .update({ price_cents: newPrice })
      .eq('id', p.id)
      .select('id');
    if (updateErr) {
      setBusyId(null);
      setError(updateErr.message);
      return;
    }
    if (!updated || updated.length === 0) {
      // RLS silently excludes the row from a zero-match update instead of
      // erroring -- treat "nothing updated" as the failure it is.
      setBusyId(null);
      setError("Price wasn't saved -- you may not have permission.");
      return;
    }

    // Price changes are logged against the person who made them (rule: done
    // when the change is in audit_log with a name against it).
    const { error: auditErr } = await supabase.from('audit_log').insert({
      staff_id: staffId,
      action: 'price_change',
      entity: 'product',
      entity_id: p.id,
      detail: { product_name: p.name, from_cents: p.price_cents, to_cents: newPrice },
    });

    setBusyId(null);
    if (auditErr) {
      setError(`Price saved, but audit log failed: ${auditErr.message}`);
    }
    setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, price_cents: newPrice } : x)));
    setEditingId(null);
  }

  async function toggleAvailable(p: MenuProduct) {
    setBusyId(p.id);
    setError(null);
    const nextAvailable = !p.available;
    const { error: toggleErr } = await supabase
      .from('location_products')
      .update({
        available: nextAvailable,
        sold_out_at: nextAvailable ? null : new Date().toISOString(),
        sold_out_by: nextAvailable ? null : staffId,
      })
      .eq('location_id', locationId)
      .eq('product_id', p.id);
    setBusyId(null);
    if (toggleErr) {
      setError(toggleErr.message);
      return;
    }
    setProducts((prev) =>
      prev.map((x) => (x.id === p.id ? { ...x, available: nextAvailable } : x)),
    );
  }

  return (
    <main className="flex gap-5 p-6">
      <div className="w-48 shrink-0 rounded-xl bg-staff-card p-2">
        <button
          type="button"
          aria-pressed={categoryFilter === null}
          onClick={() => setCategoryFilter(null)}
          className={`min-h-[44px] w-full cursor-pointer rounded-md px-3 py-2.5 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav ${
            categoryFilter === null
              ? 'bg-staff-nav font-semibold text-white'
              : 'text-staff-ink'
          }`}
        >
          All · {products.length}
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={categoryFilter === c.id}
            onClick={() => setCategoryFilter(c.id)}
            className={`min-h-[44px] w-full cursor-pointer rounded-md px-3 py-2.5 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav ${
              categoryFilter === c.id
                ? 'bg-staff-nav font-semibold text-white'
                : 'text-staff-ink'
            }`}
          >
            {c.name} · {products.filter((p) => p.category_id === c.id).length}
          </button>
        ))}
      </div>

      <div className="flex-grow overflow-hidden rounded-xl bg-staff-card">
        <div className="flex items-center gap-3.5 bg-[#F7F6F2] px-4.5 py-3 text-xs font-semibold text-staff-muted">
          <span className="flex-grow">DRINK</span>
          <span className="w-20 text-right">PRICE</span>
          <span className="w-24 text-right">AVAILABLE</span>
        </div>
        {visible.map((p) => (
          <div
            key={p.id}
            className={`flex items-center gap-3.5 border-t border-staff-line px-4.5 py-2.5 first:border-t-0 ${
              editingId === p.id ? 'bg-[#FBF2DE]' : ''
            }`}
          >
            <span className="flex-grow truncate text-sm font-medium">{p.name}</span>

            {editingId === p.id ? (
              <>
                <label htmlFor={`price-${p.id}`} className="sr-only">
                  Price for {p.name}
                </label>
                <input
                  id={`price-${p.id}`}
                  value={draftPrice}
                  onChange={(e) => setDraftPrice(e.target.value)}
                  className="h-11 w-20 rounded-md border-[1.5px] border-staff-nav px-2 text-right text-sm font-semibold tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
                />
              </>
            ) : (
              <button
                type="button"
                disabled={!canEditPrice || busyId === p.id}
                onClick={() => startEdit(p)}
                aria-label={`Edit price for ${p.name}, currently ${formatPeso(p.price_cents)}`}
                className="h-11 w-20 cursor-pointer text-right text-sm font-semibold tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav disabled:cursor-default"
              >
                {formatPeso(p.price_cents)}
              </button>
            )}

            {editingId === p.id ? (
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="h-11 min-w-[44px] cursor-pointer rounded-md px-2.5 text-xs text-staff-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyId === p.id}
                  onClick={() => savePrice(p)}
                  className="h-11 min-w-[44px] cursor-pointer rounded-md bg-staff-nav px-3 text-xs font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
                >
                  Save
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busyId === p.id}
                onClick={() => toggleAvailable(p)}
                aria-pressed={p.available}
                aria-label={`${p.name} is ${p.available ? 'available' : 'sold out'}, tap to toggle`}
                className={`flex h-11 w-24 cursor-pointer items-center justify-end text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav ${
                  p.available ? 'text-staff-good' : 'text-staff-danger'
                }`}
              >
                {p.available ? 'On' : 'Sold out'}
              </button>
            )}
          </div>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 rounded-md bg-[#FBEEEA] px-4 py-2.5 text-xs font-semibold text-staff-danger shadow"
        >
          {error}
        </div>
      )}
    </main>
  );
}
