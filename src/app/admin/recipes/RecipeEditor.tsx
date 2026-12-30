'use client';

import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Button, Card, Input } from '@/components/staff/ui';
import { formatPeso } from '@/lib/money';

export type StockItemOption = { id: string; name: string; unit: string };
export type RecipeLine = { id: string; stock_item_id: string; quantity: number; stock_item_name: string; unit: string };
export type Product = { id: string; name: string; price_cents: number; lines: RecipeLine[] };
export type AddonTarget = { key: string; label: string; addon_id: string; option_id: string | null; lines: RecipeLine[] };

export default function RecipeEditor({
  products: initial,
  addonTargets: initialAddons,
  stockItems,
}: {
  products: Product[];
  addonTargets: AddonTarget[];
  stockItems: StockItemOption[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [tab, setTab] = useState<'drinks' | 'addons'>('drinks');
  const [products, setProducts] = useState(initial);
  const [addonTargets, setAddonTargets] = useState(initialAddons);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ stock_item_id: string; quantity: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const product = tab === 'drinks' ? products.find((p) => p.id === selected) ?? null : null;
  const addon = tab === 'addons' ? addonTargets.find((a) => a.key === selected) ?? null : null;
  const noRecipeCount = products.filter((p) => p.lines.length === 0).length;

  function openProduct(p: Product) {
    setSelected(p.id);
    setDraft(p.lines.map((l) => ({ stock_item_id: l.stock_item_id, quantity: String(l.quantity) })));
    setError(null);
  }

  function openAddon(a: AddonTarget) {
    setSelected(a.key);
    setDraft(a.lines.map((l) => ({ stock_item_id: l.stock_item_id, quantity: String(l.quantity) })));
    setError(null);
  }

  function switchTab(next: 'drinks' | 'addons') {
    setTab(next);
    setSelected(null);
    setDraft([]);
    setError(null);
  }

  function addLine() {
    if (stockItems.length === 0) return;
    setDraft((cur) => [...cur, { stock_item_id: stockItems[0].id, quantity: '' }]);
  }

  function removeLine(i: number) {
    setDraft((cur) => cur.filter((_, idx) => idx !== i));
  }

  async function save() {
    if (!product && !addon) return;
    const lines = draft.filter((l) => l.quantity.trim() && Number(l.quantity) > 0);
    setSaving(true);
    setError(null);

    let delQuery = supabase.from('recipe_lines').delete();
    delQuery = product
      ? delQuery.eq('product_id', product.id)
      : addon!.option_id
        ? delQuery.eq('addon_id', addon!.addon_id).eq('addon_option_id', addon!.option_id)
        : delQuery.eq('addon_id', addon!.addon_id).is('addon_option_id', null);
    const { error: delErr } = await delQuery;
    if (delErr) {
      setSaving(false);
      return setError(delErr.message);
    }
    if (lines.length > 0) {
      const { error: insErr } = await supabase.from('recipe_lines').insert(
        lines.map((l) =>
          product
            ? { product_id: product.id, stock_item_id: l.stock_item_id, quantity: Number(l.quantity) }
            : { addon_id: addon!.addon_id, addon_option_id: addon!.option_id, stock_item_id: l.stock_item_id, quantity: Number(l.quantity) },
        ),
      );
      if (insErr) {
        setSaving(false);
        return setError(insErr.message);
      }
    }

    const newLines = lines.map((l, i) => ({
      id: `local-${i}`,
      stock_item_id: l.stock_item_id,
      quantity: Number(l.quantity),
      stock_item_name: stockItems.find((s) => s.id === l.stock_item_id)?.name ?? '',
      unit: stockItems.find((s) => s.id === l.stock_item_id)?.unit ?? '',
    }));
    if (product) {
      setProducts((cur) => cur.map((p) => (p.id === product.id ? { ...p, lines: newLines } : p)));
    } else if (addon) {
      setAddonTargets((cur) => cur.map((a) => (a.key === addon.key ? { ...a, lines: newLines } : a)));
    }
    setSaving(false);
  }

  return (
    <main className="mx-auto flex max-w-5xl gap-5 p-6">
      <div className="min-w-0 flex-grow">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-lg font-semibold">Recipes &amp; cost per cup</h1>
          {tab === 'drinks' && noRecipeCount > 0 && (
            <span className="rounded-full bg-[#FBF2DF] px-2.5 py-1 text-xs font-semibold text-[#8A5A12]">
              {noRecipeCount} of {products.length} drinks have no recipe yet
            </span>
          )}
        </div>

        <div className="mt-3 flex gap-2">
          <Button variant={tab === 'drinks' ? undefined : 'outline'} onClick={() => switchTab('drinks')}>
            Drinks
          </Button>
          <Button variant={tab === 'addons' ? undefined : 'outline'} onClick={() => switchTab('addons')}>
            Add-ons
          </Button>
        </div>

        {tab === 'drinks' ? (
          <div className="mt-4 overflow-hidden rounded-lg bg-staff-card">
            <div className="flex gap-3 border-b border-staff-line bg-staff-page px-4 py-2 text-xs font-semibold text-staff-muted">
              <span className="flex-grow">DRINK</span>
              <span className="w-16 text-right">PRICE</span>
              <span className="w-24">RECIPE</span>
            </div>
            {products.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => openProduct(p)}
                className={`flex w-full cursor-pointer items-center gap-3 border-b border-staff-line px-4 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-staff-nav ${
                  selected === p.id ? 'bg-staff-page' : 'hover:bg-staff-page'
                }`}
              >
                <span className="min-w-0 flex-grow truncate text-sm font-semibold">{p.name}</span>
                <span className="w-16 text-right text-sm tabular-nums">{formatPeso(p.price_cents)}</span>
                <span className="w-24">
                  {p.lines.length === 0 ? (
                    <span className="rounded-full bg-[#FBF2DF] px-2 py-0.5 text-xs font-semibold text-[#8A5A12]">No recipe</span>
                  ) : (
                    <span className="rounded-full bg-[#E9F4ED] px-2 py-0.5 text-xs font-semibold text-staff-good">{p.lines.length} items</span>
                  )}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-4 overflow-hidden rounded-lg bg-staff-card">
            <div className="flex gap-3 border-b border-staff-line bg-staff-page px-4 py-2 text-xs font-semibold text-staff-muted">
              <span className="flex-grow">ADD-ON</span>
              <span className="w-24">RECIPE</span>
            </div>
            {addonTargets.map((a) => (
              <button
                key={a.key}
                type="button"
                onClick={() => openAddon(a)}
                className={`flex w-full cursor-pointer items-center gap-3 border-b border-staff-line px-4 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-staff-nav ${
                  selected === a.key ? 'bg-staff-page' : 'hover:bg-staff-page'
                }`}
              >
                <span className="min-w-0 flex-grow truncate text-sm font-semibold">{a.label}</span>
                <span className="w-24">
                  {a.lines.length === 0 ? (
                    <span className="rounded-full bg-staff-page px-2 py-0.5 text-xs font-semibold text-staff-muted">Untracked</span>
                  ) : (
                    <span className="rounded-full bg-[#E9F4ED] px-2 py-0.5 text-xs font-semibold text-staff-good">{a.lines.length} items</span>
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="w-80 shrink-0">
        {!product && !addon && (
          <Card className="text-sm text-staff-muted">
            Pick a {tab === 'drinks' ? 'drink' : 'add-on'} to edit its recipe.
          </Card>
        )}
        {(product || addon) && (
          <Card className="space-y-3">
            <div className="text-sm font-semibold">
              {product ? `${product.name} · ${formatPeso(product.price_cents)}` : addon!.label}
            </div>
            {error && <p role="alert" className="text-xs text-staff-danger">{error}</p>}

            {draft.map((line, i) => (
              <div key={i} className="flex items-center gap-2">
                <select
                  value={line.stock_item_id}
                  onChange={(e) =>
                    setDraft((cur) => cur.map((l, idx) => (idx === i ? { ...l, stock_item_id: e.target.value } : l)))
                  }
                  className="h-11 min-w-0 flex-grow rounded-md border border-staff-line px-2 text-sm"
                >
                  {stockItems.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <Input
                  className="w-20"
                  placeholder="qty"
                  value={line.quantity}
                  onChange={(e) => setDraft((cur) => cur.map((l, idx) => (idx === i ? { ...l, quantity: e.target.value } : l)))}
                />
                <Button variant="danger" className="px-2" onClick={() => removeLine(i)}>
                  &times;
                </Button>
              </div>
            ))}

            <Button variant="outline" className="w-full" onClick={addLine}>
              + Add ingredient
            </Button>
            <Button className="w-full" disabled={saving} onClick={save}>
              {saving ? 'Saving…' : 'Save recipe'}
            </Button>
          </Card>
        )}
      </div>
    </main>
  );
}
