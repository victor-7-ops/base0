'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { formatPeso } from '@/lib/money';

type OrderRow = {
  short_code: string;
  status: string;
  customer_name: string;
  total_cents: number;
  pickup_slot_start: string | null;
  declined_reason: string | null;
  gcash_account_name: string | null;
  gcash_account_number: string | null;
  gcash_qr_url: string | null;
  payment_state: string | null;
  payment_rejected_reason: string | null;
  payment_rejected_note: string | null;
  pay_window_minutes: number;
};

export default function OrderStatus({ orderId }: { orderId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [order, setOrder] = useState<OrderRow | null | undefined>(undefined);
  const [reference, setReference] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('public_get_order', { p_order_id: orderId });
    setOrder(data?.[0] ?? null);
  }, [supabase, orderId]);

  useEffect(() => {
    load();
    const interval = setInterval(load, 10000);
    return () => clearInterval(interval);
  }, [load]);

  async function submitReceipt() {
    if (!file || !reference.trim()) return;
    setSubmitting(true);
    setError(null);

    const path = `${orderId}-${Date.now()}.${file.name.split('.').pop()}`;
    const { error: uploadErr } = await supabase.storage.from('receipts').upload(path, file);
    if (uploadErr) {
      setSubmitting(false);
      setError(uploadErr.message);
      return;
    }

    // AUDIT-5 finding 1: `receipts` is a private bucket (payment screenshots,
    // rule: never a public record). Store the path, not a public URL that
    // 400s — staff fetch a signed URL for it at render time.
    const { error: rpcErr } = await supabase.rpc('public_submit_receipt', {
      p_order_id: orderId,
      p_reference: reference.trim(),
      p_receipt_url: path,
    });
    setSubmitting(false);
    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }
    load();
  }

  if (order === undefined) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-shop-page text-sm text-shop-muted">
        Loading…
      </main>
    );
  }

  if (order === null) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-shop-page px-5 text-center text-shop-ink">
        <p className="text-sm text-shop-muted">We couldn&apos;t find that order.</p>
        <Link href="/" className="text-sm font-semibold text-gold">
          Back to Base 0
        </Link>
      </main>
    );
  }

  const slotLabel = order.pickup_slot_start
    ? new Date(order.pickup_slot_start).toLocaleTimeString('en-PH', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Manila',
      })
    : null;

  return (
    <main className="flex min-h-screen flex-col gap-4 bg-shop-page px-5 py-6 text-shop-ink">
      <Link href="/" className="text-sm font-semibold text-[#F4EDE1]">
        ← Base 0
      </Link>
      <div className="font-display text-3xl text-gold">{order.short_code}</div>
      {slotLabel && <p className="text-sm text-shop-muted">Collection around {slotLabel}</p>}
      <p className="text-sm font-semibold text-gold tabular-nums">{formatPeso(order.total_cents)}</p>

      {order.status === 'placed' && (
        <div className="rounded-lg bg-shop-card p-4 text-sm text-[#F4EDE1]">
          Waiting for the shop to confirm your order. This page updates on its own — no need to
          pay anything yet.
        </div>
      )}

      {order.status === 'declined' && (
        <div role="alert" className="rounded-lg bg-shop-card p-4 text-sm text-shop-danger">
          Sorry, we couldn&apos;t take this order{order.declined_reason ? `: ${order.declined_reason}` : '.'}
        </div>
      )}

      {order.status === 'expired' && (
        <div role="alert" className="rounded-lg bg-shop-card p-4 text-sm text-shop-danger">
          This order wasn&apos;t paid within {order.pay_window_minutes} minutes of being accepted, so it
          expired. Place a new order if you&apos;d still like it.
        </div>
      )}

      {order.status === 'accepted' && order.payment_state !== 'pending' && order.payment_state !== 'approved' && (
        <div className="flex flex-col gap-3 rounded-lg bg-shop-card p-4">
          <p className="text-sm text-[#F4EDE1]">
            Confirmed! Pay by GCash within {order.pay_window_minutes} minutes to lock in your slot.
          </p>
          {order.payment_state === 'rejected' && (
            <div role="alert" className="text-xs font-semibold text-shop-danger">
              Your last receipt was rejected
              {order.payment_rejected_note ? `: ${order.payment_rejected_note}` : '.'} Please try again.
            </div>
          )}
          {order.gcash_qr_url && (
            <img src={order.gcash_qr_url} alt="GCash payment QR code" className="h-40 w-40 self-center" />
          )}
          <p className="text-center text-sm text-[#F4EDE1]">
            {order.gcash_account_name} · {order.gcash_account_number}
          </p>

          <label htmlFor="reference" className="text-xs font-semibold text-shop-muted">
            GCash reference number
          </label>
          <input
            id="reference"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            className="h-11 rounded-lg border border-shop-line bg-shop-page px-3 text-sm text-[#F4EDE1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          />
          <label htmlFor="receipt" className="text-xs font-semibold text-shop-muted">
            Screenshot of the receipt
          </label>
          <input
            id="receipt"
            type="file"
            accept="image/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="cursor-pointer text-xs text-shop-muted"
          />
          {error && (
            <div role="alert" className="text-xs font-semibold text-shop-danger">
              {error}
            </div>
          )}
          <button
            type="button"
            disabled={submitting || !file || !reference.trim()}
            onClick={submitReceipt}
            className="h-11 cursor-pointer rounded-lg bg-gold text-sm font-semibold text-gold-on disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          >
            {submitting ? 'Submitting…' : 'I\u2019ve paid'}
          </button>
        </div>
      )}

      {order.status === 'accepted' && order.payment_state === 'pending' && (
        <div role="status" className="rounded-lg bg-shop-card p-4 text-sm text-[#F4EDE1]">
          Receipt submitted — a barista is checking it now.
        </div>
      )}

      {(order.status === 'paid' || order.status === 'preparing') && (
        <div role="status" className="rounded-lg bg-shop-card p-4 text-sm text-[#F4EDE1]">
          Paid — your order is being made.
        </div>
      )}

      {order.status === 'ready' && (
        <div role="status" className="rounded-lg bg-gold p-4 text-sm font-semibold text-gold-on">
          Ready for pickup!
        </div>
      )}

      {order.status === 'collected' && (
        <div role="status" className="rounded-lg bg-shop-card p-4 text-sm text-[#F4EDE1]">
          Collected. Thanks for ordering from Base 0!
        </div>
      )}
    </main>
  );
}
