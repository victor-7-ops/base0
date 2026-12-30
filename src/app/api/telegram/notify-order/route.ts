import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { buildOrderMessage, type TelegramOrder } from '@/lib/telegram';

/**
 * Task 6: online orders only. Counter and door orders don't call this — the
 * barista is standing there, and a buzz per walk-in trains people to ignore
 * the group. The bot token only ever lives server-side (route handler),
 * never in client JS.
 *
 * AUDIT-4 M-2: any POST with any order id used to make the bot post a real
 * order card — spam at will. public_place_order now mints a single-use
 * notify_token per order; this route must present it, and
 * public_consume_notify_token clears it atomically on first use. A retry,
 * a guess, or a replay of an old request body gets nothing.
 */
export async function POST(request: Request) {
  const { orderId, notifyToken } = await request.json();
  if (!orderId || !notifyToken) {
    return NextResponse.json({ error: 'orderId and notifyToken required' }, { status: 400 });
  }

  const supabase = createClient();

  const { data: consumed } = await supabase.rpc('public_consume_notify_token', {
    p_order_id: orderId,
    p_token: notifyToken,
  });
  if (!consumed) return NextResponse.json({ sent: false });

  const { data: order } = await supabase
    .rpc('public_get_order', { p_order_id: orderId })
    .single<Omit<TelegramOrder, 'status'>>();
  if (!order) return NextResponse.json({ error: 'order not found' }, { status: 404 });

  const { data: location } = await supabase
    .from('locations')
    .select('telegram_chat_id')
    .eq('kind', 'shop')
    .eq('active', true)
    .limit(1)
    .single();

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !location?.telegram_chat_id) {
    // No group configured yet — not an error, just nothing to notify.
    return NextResponse.json({ sent: false });
  }

  const { text, reply_markup } = buildOrderMessage(
    { ...order, status: 'placed', items: order.items ?? [] },
    orderId,
  );

  let result: { ok: boolean; description?: string; result?: { message_id: number } };
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: location.telegram_chat_id,
        text,
        parse_mode: 'Markdown',
        reply_markup,
      }),
    });
    result = await res.json();
  } catch (err) {
    // Unreachable Telegram (bad token's DNS-level sibling, a timeout, a
    // network blip) throws instead of returning ok:false -- same failure,
    // same flag.
    console.error('[telegram notify-order] sendMessage failed', { orderId, err });
    await supabase.rpc('public_mark_telegram_notify_failed', { p_order_id: orderId });
    return NextResponse.json({ sent: false, error: String(err) }, { status: 502 });
  }
  if (!result.ok) {
    console.error('[telegram notify-order] sendMessage failed', { orderId, description: result.description });
    await supabase.rpc('public_mark_telegram_notify_failed', { p_order_id: orderId });
    return NextResponse.json({ sent: false, error: result.description }, { status: 502 });
  }

  if (result.result) {
    await supabase.rpc('public_set_telegram_message_id', {
      p_order_id: orderId,
      p_message_id: result.result.message_id,
    });
  }

  return NextResponse.json({ sent: true });
}
