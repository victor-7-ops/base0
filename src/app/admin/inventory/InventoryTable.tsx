'use client';

import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { receiveStock, countStock, logWaste as logWasteAction, saveStockCostAndPar } from '@/lib/actions/inventory';
import { Button, Card, Input } from '@/components/staff/ui';
import { formatPeso } from '@/lib/money';

export type StockItem = {
  id: string;
  name: string;
  unit: string;
  tracking: 'deducted' | 'counted' | 'untracked';
  category: string | null;
  on_hand: number;
  par_level: number | null;
  cost_cents_per_unit: number | null;
  last_counted_at: string | null;
};

const WASTE_REASONS = [
  { value: 'gone_off', label: 'Gone off' },
  { value: 'spilled', label: 'Spilled' },
  { value: 'remade', label: 'Remade a drink' },
  { value: 'staff_drink', label: 'Staff drink' },
  { value: 'other', label: 'Other' },
] as const;

function statusOf(item: StockItem): 'out' | 'low' | 'ok' | 'untracked' {
  if (item.tracking === 'untracked') return 'untracked';
  if (item.on_hand <= 0) return 'out';
  if (item.par_level !== null && item.on_hand < item.par_level) return 'low';
  return 'ok';
}

const STATUS_STYLE: Record<string, string> = {
  out: 'bg-staff-danger text-white',
  low: 'bg-[#FBF2DF] text-[#8A5A12]',
  ok: 'bg-[#E9F4ED] text-staff-good',
  untracked: 'bg-staff-page text-staff-muted',
};
const STATUS_LABEL: Record<string, string> = { out: 'Out', low: 'Low', ok: 'OK', untracked: 'Untracked' };

export default function InventoryTable({
  items: initial,
  isManager,
}: {
  items: StockItem[];
  isManager: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState(initial);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [receiveQty, setReceiveQty] = useState('');
  const [receivePaid, setReceivePaid] = useState('');
  const [receiveSupplier, setReceiveSupplier] = useState('');
  const [receiveRef, setReceiveRef] = useState('');
  const [countQty, setCountQty] = useState('');
  const [wasteQty, setWasteQty] = useState('');
  const [wasteReason, setWasteReason] = useState<(typeof WASTE_REASONS)[number]['value']>('gone_off');
  const [costInput, setCostInput] = useState('');
  const [parInput, setParInput] = useState('');

  const item = items.find((i) => i.id === selected) ?? null;

  function refreshItem(id: string, patch: Partial<StockItem>) {
    setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  async function receive() {
    if (!item || !receiveQty.trim()) return;
    setBusy(true);
    setError(null);
    const qty = Number(receiveQty);
    const { error: err } = await receiveStock(supabase, {
      stockItemId: item.id,
      quantity: qty,
      totalPaidCents: receivePaid.trim() ? Math.round(Number(receivePaid) * 100) : 0,
      supplier: receiveSupplier,
      reference: receiveRef,
    });
    setBusy(false);
    if (err) return setError(err);
    refreshItem(item.id, { on_hand: item.on_hand + qty });
    setReceiveQty('');
    setReceivePaid('');
    setReceiveSupplier('');
    setReceiveRef('');
  }

  async function count() {
    if (!item || !countQty.trim()) return;
    setBusy(true);
    setError(null);
    const qty = Number(countQty);
    const { error: err } = await countStock(supabase, { stockItemId: item.id, countedQty: qty });
    setBusy(false);
    if (err) return setError(err);
    refreshItem(item.id, { on_hand: qty, last_counted_at: new Date().toISOString() });
    setCountQty('');
  }

  async function logWaste() {
    if (!item || !wasteQty.trim()) return;
    setBusy(true);
    setError(null);
    const qty = Number(wasteQty);
    const { error: err } = await logWasteAction(supabase, { stockItemId: item.id, quantity: qty, reason: wasteReason });
    setBusy(false);
    if (err) return setError(err);
    refreshItem(item.id, { on_hand: item.on_hand - qty });
    setWasteQty('');
  }

  async function saveCostAndPar() {
    if (!item) return;
    setBusy(true);
    setError(null);
    const patch: Record<string, number | null> = {};
    if (costInput.trim()) patch.cost_cents_per_unit = Math.round(Number(costInput) * 100);
    if (parInput.trim()) patch.par_level = Number(parInput);
    const { error: err } = await saveStockCostAndPar(supabase, item.id, patch as { cost_cents_per_unit?: number; par_level?: number });
    setBusy(false);
    if (err) return setError(err);
    refreshItem(item.id, patch as Partial<StockItem>);
    setCostInput('');
    setParInput('');
  }

  const needsAttention = items.filter((i) => statusOf(i) === 'out' || statusOf(i) === 'low');

  return (
    <main className="mx-auto flex max-w-5xl gap-5 p-6">
      <div className="min-w-0 flex-grow">
        <h1 className="text-lg font-semibold">Inventory</h1>
        <p className="mt-1 text-sm text-staff-muted">What is on hand, and what is about to run out.</p>

        <div className="mt-4 overflow-hidden rounded-lg bg-staff-card">
          <div className="flex gap-3 border-b border-staff-line bg-staff-page px-4 py-2 text-xs font-semibold text-staff-muted">
            <span className="flex-grow">ITEM</span>
            <span className="w-20 text-right">ON HAND</span>
            <span className="w-16 text-right">PAR</span>
            <span className="w-20">STATUS</span>
          </div>
          {items.map((i) => {
            const st = statusOf(i);
            return (
              <button
                key={i.id}
                type="button"
                onClick={() => setSelected(i.id)}
                className={`flex w-full cursor-pointer items-center gap-3 border-b border-staff-line px-4 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-staff-nav ${
                  selected === i.id ? 'bg-staff-page' : 'hover:bg-staff-page'
                }`}
              >
                <div className="min-w-0 flex-grow">
                  <div className="text-sm font-semibold">{i.name}</div>
                  <div className="text-xs text-staff-muted">
                    {i.tracking === 'deducted' ? 'deducts per drink' : i.tracking === 'counted' ? 'counted only' : 'not tracked'}
                  </div>
                </div>
                <span className="w-20 text-right text-sm font-semibold tabular-nums">
                  {i.tracking === 'untracked' ? '—' : `${i.on_hand} ${i.unit}`}
                </span>
                <span className="w-16 text-right text-xs tabular-nums text-staff-muted">
                  {i.par_level ?? '—'}
                </span>
                <span className="w-20">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[st]}`}>
                    {STATUS_LABEL[st]}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="w-80 shrink-0 space-y-4">
        {needsAttention.length > 0 && (
          <Card className="border-l-[3px] border-staff-danger">
            <div className="text-sm font-semibold">Needs attention</div>
            <ul className="mt-2 space-y-1 text-xs text-staff-muted">
              {needsAttention.map((i) => (
                <li key={i.id}>
                  <span className="font-semibold text-staff-ink">{i.name}</span> is {statusOf(i)}
                </li>
              ))}
            </ul>
          </Card>
        )}

        {!item && <Card className="text-sm text-staff-muted">Pick an item to receive stock, count it, or log waste.</Card>}

        {item && (
          <Card className="space-y-4">
            <div>
              <div className="text-sm font-semibold">{item.name}</div>
              <div className="text-xs text-staff-muted">
                {item.on_hand} {item.unit} on hand
                {item.cost_cents_per_unit != null && ` · ${formatPeso(Math.round(item.cost_cents_per_unit), { alwaysCents: true })}/${item.unit}`}
              </div>
            </div>

            {error && <p role="alert" className="text-xs text-staff-danger">{error}</p>}

            {item.tracking !== 'untracked' && (
              <>
                <div>
                  <div className="text-xs font-semibold text-staff-muted">Receive a delivery</div>
                  <div className="mt-1.5 flex gap-2">
                    <Input placeholder="Quantity" value={receiveQty} onChange={(e) => setReceiveQty(e.target.value)} />
                    <Input placeholder="Total paid ₱" value={receivePaid} onChange={(e) => setReceivePaid(e.target.value)} />
                  </div>
                  <div className="mt-1.5 flex gap-2">
                    <Input placeholder="Supplier" value={receiveSupplier} onChange={(e) => setReceiveSupplier(e.target.value)} />
                    <Input placeholder="Reference" value={receiveRef} onChange={(e) => setReceiveRef(e.target.value)} />
                  </div>
                  <Button className="mt-1.5 w-full" disabled={busy || !receiveQty.trim()} onClick={receive}>
                    Record delivery
                  </Button>
                </div>

                <div>
                  <div className="text-xs font-semibold text-staff-muted">Count the shelf</div>
                  <div className="mt-1.5 flex gap-2">
                    <Input placeholder={`Counted (${item.unit})`} value={countQty} onChange={(e) => setCountQty(e.target.value)} />
                    <Button variant="outline" disabled={busy || !countQty.trim()} onClick={count}>
                      Save count
                    </Button>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-staff-muted">Log waste</div>
                  <div className="mt-1.5 flex gap-2">
                    <Input placeholder="Quantity" value={wasteQty} onChange={(e) => setWasteQty(e.target.value)} />
                    <select
                      value={wasteReason}
                      onChange={(e) => setWasteReason(e.target.value as typeof wasteReason)}
                      className="h-11 rounded-md border border-staff-line px-2 text-sm"
                    >
                      {WASTE_REASONS.map((r) => (
                        <option key={r.value} value={r.value}>{r.label}</option>
                      ))}
                    </select>
                  </div>
                  <Button variant="danger" className="mt-1.5 w-full" disabled={busy || !wasteQty.trim()} onClick={logWaste}>
                    Log it
                  </Button>
                </div>
              </>
            )}

            {isManager && (
              <div className="border-t border-staff-line pt-3">
                <div className="text-xs font-semibold text-staff-muted">Cost &amp; par (manager)</div>
                <div className="mt-1.5 flex gap-2">
                  <Input placeholder="Cost per unit ₱" value={costInput} onChange={(e) => setCostInput(e.target.value)} />
                  <Input placeholder="Par level" value={parInput} onChange={(e) => setParInput(e.target.value)} />
                </div>
                <Button variant="outline" className="mt-1.5 w-full" disabled={busy || (!costInput.trim() && !parInput.trim())} onClick={saveCostAndPar}>
                  Save
                </Button>
              </div>
            )}
          </Card>
        )}
      </div>
    </main>
  );
}
