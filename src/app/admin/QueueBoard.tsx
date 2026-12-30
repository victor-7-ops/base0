'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { createClient } from '@/lib/supabase/client';
import { advanceOrderStatus, type OrderStatus } from '@/lib/actions/orders';
import { recordPayment, approveReceipt, rejectReceipt } from '@/lib/actions/payments';
import { formatPeso } from '@/lib/money';
import { Button, Card, Input, Spinner } from '@/components/staff/ui';

export type QueueOrder = {
  id: string;
  short_code: string;
  status: OrderStatus;
  source: 'web' | 'kiosk' | 'staff';
  total_cents: number;
  placed_at: string;
  telegram_notify_failed_at: string | null;
};

const VISIBLE: OrderStatus[] = ['placed', 'accepted', 'preparing', 'ready'];

const COLUMNS: { status: OrderStatus; title: string }[] = [
  { status: 'placed', title: 'New' },
  { status: 'accepted', title: 'Waiting on payment' },
  { status: 'preparing', title: 'Preparing' },
  { status: 'ready', title: 'Ready' },
];

export type PendingReceipt = {
  id: string;
  order_id: string;
  reference: string;
  receipt_url: string;
  amount_cents: number;
};

export default function QueueBoard({
  initialOrders,
  initialReceipts,
  gcashAccountName,
  gcashAccountNumber,
  gcashQrUrl,
}: {
  initialOrders: QueueOrder[];
  initialReceipts: PendingReceipt[];
  gcashAccountName: string | null;
  gcashAccountNumber: string | null;
  gcashQrUrl: string | null;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [orders, setOrders] = useState<QueueOrder[]>(initialOrders);
  const [receipts, setReceipts] = useState<PendingReceipt[]>(initialReceipts);
  // Order ids with a transition in flight — disables their buttons so a
  // double tap can't fire a second request before the first lands. The real
  // guarantee is the DB's status guard (zero rows updated = no-op); this is
  // just to stop the UI from looking like it double-fired.
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [rejected, setRejected] = useState<Record<string, string>>({});
  const [, startTransition] = useTransition();

  useEffect(() => {
    const channel = supabase
      .channel('orders-queue')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        (payload) => {
          setOrders((current) => {
            if (payload.eventType === 'DELETE') {
              const old = payload.old as { id: string };
              return current.filter((o) => o.id !== old.id);
            }
            const row = payload.new as QueueOrder;
            if (!VISIBLE.includes(row.status)) {
              return current.filter((o) => o.id !== row.id);
            }
            const exists = current.some((o) => o.id === row.id);
            return exists
              ? current.map((o) => (o.id === row.id ? row : o))
              : [...current, row];
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  useEffect(() => {
    const channel = supabase
      .channel('payments-queue')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'payments' },
        (payload) => {
          setReceipts((current) => {
            if (payload.eventType === 'DELETE') {
              const old = payload.old as { id: string };
              return current.filter((r) => r.id !== old.id);
            }
            const row = payload.new as PendingReceipt & { state: string; method: string };
            if (row.state !== 'pending' || row.method !== 'gcash_receipt') {
              return current.filter((r) => r.id !== row.id);
            }
            const exists = current.some((r) => r.id === row.id);
            return exists ? current.map((r) => (r.id === row.id ? row : r)) : [...current, row];
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  function transition(order: QueueOrder, to: OrderStatus) {
    if (pending.has(order.id)) return; // already moving — no-op, not a retry
    setPending((p) => new Set(p).add(order.id));
    startTransition(async () => {
      try {
        await advanceOrderStatus(supabase, {
          orderId: order.id,
          from: order.status,
          to,
        });
        // Realtime will update local state; if this tab's own tap raced
        // another tab's, the DB guard already decided the winner.
      } finally {
        setPending((p) => {
          const next = new Set(p);
          next.delete(order.id);
          return next;
        });
      }
    });
  }

  function pay(order: QueueOrder, method: 'cash' | 'gcash_receipt', reference?: string) {
    if (pending.has(order.id)) return;
    setPending((p) => new Set(p).add(order.id));
    setRejected((r) => ({ ...r, [order.id]: '' }));
    startTransition(async () => {
      try {
        const result = await recordPayment(supabase, { orderId: order.id, method, reference });
        if (!result.approved) {
          setRejected((r) => ({
            ...r,
            [order.id]: 'That GCash reference was already approved on another order.',
          }));
        } else if (result.alreadyPaid) {
          setRejected((r) => ({
            ...r,
            [order.id]: 'Already paid by someone else just now — no second charge recorded.',
          }));
        } else if (result.orderMoved === false) {
          setRejected((r) => ({
            ...r,
            [order.id]: 'Payment recorded, but this order already changed — check its current status.',
          }));
        }
      } finally {
        setPending((p) => {
          const next = new Set(p);
          next.delete(order.id);
          return next;
        });
      }
    });
  }

  function approve(order: QueueOrder, receipt: PendingReceipt) {
    if (pending.has(order.id)) return;
    setPending((p) => new Set(p).add(order.id));
    startTransition(async () => {
      try {
        const result = await approveReceipt(supabase, { paymentId: receipt.id });
        if (result.alreadyPaid) {
          setRejected((r) => ({
            ...r,
            [order.id]: 'Already paid by someone else just now — this receipt was not also charged.',
          }));
        } else if (!result.orderMoved) {
          setRejected((r) => ({
            ...r,
            [order.id]: 'Payment approved, but this order already changed — check its current status.',
          }));
        }
        setReceipts((cur) => cur.filter((r) => r.id !== receipt.id));
      } finally {
        setPending((p) => {
          const next = new Set(p);
          next.delete(order.id);
          return next;
        });
      }
    });
  }

  function reject(order: QueueOrder, receipt: PendingReceipt, reason: string) {
    if (pending.has(order.id)) return;
    setPending((p) => new Set(p).add(order.id));
    startTransition(async () => {
      try {
        await rejectReceipt(supabase, { paymentId: receipt.id, reason });
        setReceipts((cur) => cur.filter((r) => r.id !== receipt.id));
      } finally {
        setPending((p) => {
          const next = new Set(p);
          next.delete(order.id);
          return next;
        });
      }
    });
  }

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg bg-staff-card py-16 text-center">
        <p className="text-[17px] font-semibold text-staff-ink">No open orders</p>
        <p className="max-w-xs text-sm leading-relaxed text-staff-muted">
          New orders land here and ping the Telegram group. Nothing to do right now.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-start gap-4">
      {COLUMNS.map((col) => {
        const items = orders
          .filter((o) => o.status === col.status)
          .sort((a, b) => a.placed_at.localeCompare(b.placed_at));
        return (
          <section key={col.status} className="min-w-[260px] flex-1">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-staff-muted">
                {col.title}
              </h2>
              <span className="rounded-full bg-[#FBF2DE] px-2 py-0.5 text-xs font-semibold text-[#8A6A2E]">
                {items.length}
              </span>
            </div>
            <div className="flex flex-col gap-2.5">
              {items.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  busy={pending.has(order.id)}
                  rejectedMessage={rejected[order.id]}
                  pendingReceipt={receipts.find((r) => r.order_id === order.id)}
                  onTransition={(to) => transition(order, to)}
                  onPay={(method, reference) => pay(order, method, reference)}
                  onApprove={(receipt) => approve(order, receipt)}
                  onReject={(receipt, reason) => reject(order, receipt, reason)}
                  gcashAccountName={gcashAccountName}
                  gcashAccountNumber={gcashAccountNumber}
                  gcashQrUrl={gcashQrUrl}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function OrderCard({
  order,
  busy,
  rejectedMessage,
  pendingReceipt,
  onTransition,
  onPay,
  onApprove,
  onReject,
  gcashAccountName,
  gcashAccountNumber,
  gcashQrUrl,
}: {
  order: QueueOrder;
  busy: boolean;
  rejectedMessage?: string;
  pendingReceipt?: PendingReceipt;
  onTransition: (to: OrderStatus) => void;
  onPay: (method: 'cash' | 'gcash_receipt', reference?: string) => void;
  onApprove: (receipt: PendingReceipt) => void;
  onReject: (receipt: PendingReceipt, reason: string) => void;
  gcashAccountName: string | null;
  gcashAccountNumber: string | null;
  gcashQrUrl: string | null;
}) {
  const [showQr, setShowQr] = useState(false);
  const [reference, setReference] = useState('');
  const [dupWarning, setDupWarning] = useState(false);
  const [receiptImageUrl, setReceiptImageUrl] = useState<string | null>(null);
  const supabaseForCheck = useMemo(() => createClient(), []);

  // AUDIT-5 finding 1: `receipts` is private — the stored value is a storage
  // path, not a URL. Sign it here so staff can actually see the screenshot.
  useEffect(() => {
    if (!pendingReceipt) {
      setReceiptImageUrl(null);
      return;
    }
    let cancelled = false;
    supabaseForCheck.storage
      .from('receipts')
      .createSignedUrl(pendingReceipt.receipt_url, 3600)
      .then(({ data }) => {
        if (!cancelled) setReceiptImageUrl(data?.signedUrl ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [pendingReceipt, supabaseForCheck]);

  async function checkDuplicate(ref: string) {
    if (!ref.trim()) {
      setDupWarning(false);
      return;
    }
    const { data } = await supabaseForCheck.rpc('reference_already_used', { p_reference: ref.trim() });
    setDupWarning(Boolean(data));
  }

  return (
    <Card>
      <div className="flex items-center justify-between gap-2.5">
        <span className="text-lg font-semibold text-staff-ink">{order.short_code}</span>
        <span className="text-sm font-semibold tabular-nums text-staff-nav">
          {formatPeso(order.total_cents)}
        </span>
      </div>
      <div className="mt-1.5 text-xs uppercase tracking-wide text-staff-muted">
        {order.source}
      </div>
      {order.telegram_notify_failed_at && (
        <div className="mt-1.5 text-xs font-semibold text-staff-danger">
          ⚠ Telegram group wasn&rsquo;t notified
        </div>
      )}

      {order.status === 'placed' && (
        <div className="mt-3 flex gap-2">
          <Button
            variant="good"
            disabled={busy}
            onClick={() => onTransition('accepted')}
            className="flex-1"
            aria-label={`Accept order ${order.short_code}`}
          >
            {busy ? <Spinner /> : 'Accept'}
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => onTransition('declined')}
            className="flex-1"
            aria-label={`Decline order ${order.short_code}`}
          >
            Decline
          </Button>
        </div>
      )}

      {order.status === 'accepted' && pendingReceipt && (
        <div className="mt-3 rounded-md border border-staff-gcash bg-[#EAF3FA] p-3">
          <div className="mb-1.5 text-xs font-semibold text-staff-ink">
            Customer submitted a GCash receipt
          </div>
          {receiptImageUrl ? (
            <a href={receiptImageUrl} target="_blank" rel="noreferrer">
              <img
                src={receiptImageUrl}
                alt={`Receipt for order ${order.short_code}`}
                className="h-32 w-full rounded-md border border-staff-line object-contain"
              />
            </a>
          ) : (
            <div className="flex h-32 w-full items-center justify-center rounded-md border border-staff-line text-xs text-staff-muted">
              Loading receipt…
            </div>
          )}
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-staff-muted">Expected</span>
            <span className="font-semibold tabular-nums text-staff-ink">
              {formatPeso(order.total_cents)}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-staff-muted">Sent</span>
            <span className="font-semibold tabular-nums text-staff-ink">
              {formatPeso(pendingReceipt.amount_cents)}
            </span>
          </div>
          <div className="mt-1 text-xs text-staff-muted">Reference: {pendingReceipt.reference}</div>
          <div className="mt-3 flex gap-2">
            <Button
              variant="good"
              disabled={busy}
              onClick={() => onApprove(pendingReceipt)}
              className="flex-1"
              aria-label={`Approve payment for order ${order.short_code}`}
            >
              {busy ? <Spinner /> : 'Approve'}
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => onReject(pendingReceipt, 'receipt_unreadable')}
              className="flex-1"
              aria-label={`Reject payment for order ${order.short_code}`}
            >
              Reject
            </Button>
          </div>
        </div>
      )}

      {order.status === 'accepted' && !pendingReceipt && (
        <div className="mt-3">
          <div className="mb-1.5 text-xs font-semibold text-staff-ink">Taking payment</div>
          <div className="flex gap-2">
            <Button
              variant="good"
              disabled={busy}
              onClick={() => onPay('cash')}
              className="flex-1"
              aria-label={`Take cash for order ${order.short_code}`}
            >
              {busy ? <Spinner /> : 'Cash'}
            </Button>
            <Input
              value={reference}
              onChange={(e) => {
                setReference(e.target.value);
                checkDuplicate(e.target.value);
              }}
              placeholder="GCash reference"
              aria-label="GCash reference number"
              className="w-0 flex-1"
            />
            <Button
              variant="gcash"
              disabled={busy || reference.trim().length === 0}
              onClick={() => onPay('gcash_receipt', reference.trim())}
              className="flex-1"
              aria-label={`Take GCash payment for order ${order.short_code}`}
            >
              {busy ? <Spinner /> : 'GCash'}
            </Button>
          </div>
          {dupWarning && (
            <div role="alert" className="mt-1.5 text-xs font-semibold text-staff-danger">
              That reference has already been used on another order.
            </div>
          )}
          {gcashQrUrl && (
            <button
              type="button"
              onClick={() => setShowQr((v) => !v)}
              className="mt-2 cursor-pointer text-xs font-semibold text-staff-gcash underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-staff-nav"
            >
              {showQr ? 'Hide QR' : 'Show QR for customer'}
            </button>
          )}
          {showQr && gcashQrUrl && (
            <div className="mt-2 flex flex-col items-center rounded-md border border-staff-line p-3">
              <img src={gcashQrUrl} alt="GCash payment QR code" className="h-40 w-40 object-contain" />
              {gcashAccountName && (
                <div className="mt-2 text-sm font-semibold text-staff-ink">{gcashAccountName}</div>
              )}
              {gcashAccountNumber && (
                <div className="text-xs tabular-nums text-staff-muted">{gcashAccountNumber}</div>
              )}
            </div>
          )}
          {rejectedMessage && (
            <div role="alert" className="mt-2 text-xs font-semibold text-staff-danger">
              {rejectedMessage}
            </div>
          )}
        </div>
      )}

      {order.status === 'preparing' && (
        <Button
          variant="navOutline"
          disabled={busy}
          onClick={() => onTransition('ready')}
          className="mt-3 w-full"
          aria-label={`Mark order ${order.short_code} ready`}
        >
          {busy ? <Spinner /> : 'Mark ready'}
        </Button>
      )}

      {order.status === 'ready' && (
        <Button
          variant="navOutline"
          disabled={busy}
          onClick={() => onTransition('collected')}
          className="mt-3 w-full"
          aria-label={`Mark order ${order.short_code} collected`}
        >
          {busy ? <Spinner /> : 'Mark collected'}
        </Button>
      )}
    </Card>
  );
}
