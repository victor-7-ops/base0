import type { SupabaseClient } from '@supabase/supabase-js';
import { buildOrderMessage, type TelegramOrder } from '@/lib/telegram';

/**
 * Moved out of the route handler (Phase 7 Milestone 9) so the route itself
 * is just parse, call, respond. Logic unchanged from the route.
 */
export async function notifyOrderViaTelegram(
  supabase: SupabaseClient,
  args: { orderId: string; notifyToken: string },
): Promise<{ sent: boolean; error?: string; status?: number }> {
  const { data: consumed } = await supabase.rpc('public_consume_notify_token', {
    p_order_id: args.orderId,
    p_token: args.notifyToken,
  });
  if (!consumed) return { sent: false };

  const { data: order } = await supabase
    .rpc('public_get_order', { p_order_id: args.orderId })
    .single<Omit<TelegramOrder, 'status'>>();
  if (!order) return { sent: false, error: 'order not found', status: 404 };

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
    return { sent: false };
  }

  const { text, reply_markup } = buildOrderMessage(
    { ...order, status: 'placed', items: order.items ?? [] },
    args.orderId,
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
    console.error('[telegram notify-order] sendMessage failed', { orderId: args.orderId, err });
    await supabase.rpc('public_mark_telegram_notify_failed', { p_order_id: args.orderId });
    return { sent: false, error: String(err), status: 502 };
  }
  if (!result.ok) {
    console.error('[telegram notify-order] sendMessage failed', { orderId: args.orderId, description: result.description });
    await supabase.rpc('public_mark_telegram_notify_failed', { p_order_id: args.orderId });
    return { sent: false, error: result.description, status: 502 };
  }

  if (result.result) {
    await supabase.rpc('public_set_telegram_message_id', {
      p_order_id: args.orderId,
      p_message_id: result.result.message_id,
    });
  }

  return { sent: true };
}
