import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import { formatPeso } from './money';

export type TelegramOrder = {
  short_code: string;
  status: string;
  customer_name: string;
  total_cents: number;
  pickup_slot_start: string | null;
  items: { name: string; quantity: number }[];
};

/**
 * Task 7 (Phase 2): every Telegram tap goes through the same
 * `advance_order_status` the dashboard uses — so this signs in as a real
 * staff account rather than inventing a second, parallel way to move an
 * order.
 *
 * AUDIT-4 L-2: used to sign in on every call. GoTrue rate-limits sign-ins,
 * so a rush of taps started failing. Cache the session at module scope —
 * Supabase's client auto-refreshes the token, so `getSession()` is enough
 * to reuse it; only re-sign-in if that comes back empty or errors.
 */
let cachedClient: SupabaseClient | null = null;

export async function telegramStaffClient() {
  if (cachedClient) {
    const { data, error } = await cachedClient.auth.getSession();
    if (!error && data.session) return cachedClient;
  }

  const client = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  const { error } = await client.auth.signInWithPassword({
    email: process.env.TELEGRAM_BOT_EMAIL!,
    password: process.env.TELEGRAM_BOT_PASSWORD!,
  });
  if (error) throw error;
  cachedClient = client;
  return client;
}

function keyboardFor(status: string, orderId: string) {
  const row = (buttons: { text: string; action: string }[]) => [
    buttons.map((b) => ({ text: b.text, callback_data: `${b.action}:${orderId}` })),
  ];
  switch (status) {
    case 'placed':
      return row([{ text: '✅ Accept', action: 'accept' }, { text: '❌ Decline', action: 'decline' }]);
    case 'accepted':
      return row([{ text: '💰 Approve payment', action: 'approve' }, { text: '❌ Decline', action: 'decline' }]);
    case 'paid':
    case 'preparing':
      return row([{ text: '✅ Mark ready', action: 'ready' }]);
    case 'ready':
      return row([{ text: '📦 Mark collected', action: 'collected' }]);
    default:
      return [];
  }
}

// AUDIT-14: customer_name is free text from checkout -- a stray _ * ` [
// breaks Telegram's (legacy) Markdown parser and silently kills the
// notification, and every later status edit for that order, forever.
// Legacy Markdown only recognizes these four as special (unlike
// MarkdownV2's much longer escape set) -- escape only these, or the
// backslash itself shows up literally in the message.
function escapeMarkdown(s: string): string {
  return s.replace(/[_*`[\\]/g, '\\$&');
}

export function buildOrderMessage(order: TelegramOrder, orderId: string) {
  const slotLabel = order.pickup_slot_start
    ? new Date(order.pickup_slot_start).toLocaleTimeString('en-PH', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Manila',
      })
    : 'ASAP';

  const statusLine: Record<string, string> = {
    placed: '🆕 New order',
    accepted: '⏳ Waiting on payment',
    paid: '💰 Paid',
    preparing: '☕ Preparing',
    ready: '✅ Ready for pickup',
    collected: '📦 Collected',
    declined: '❌ Declined',
    expired: '⌛ Expired, unpaid',
    voided: '🚫 Voided',
  };

  const text = [
    `${statusLine[order.status] ?? order.status} — *${order.short_code}* — ${escapeMarkdown(order.customer_name)}`,
    ...order.items.map((i) => `• ${i.quantity}x ${escapeMarkdown(i.name)}`),
    '',
    `Collection: ${slotLabel}`,
    `Total: ${formatPeso(order.total_cents)}`,
  ].join('\n');

  return { text, reply_markup: { inline_keyboard: keyboardFor(order.status, orderId) } };
}

// Task 9: every non-2xx (or ok:false) from the Telegram API gets logged with
// whatever order it was for, so a dead token shows up in the function logs
// instead of vanishing into an unread response body.
async function callTelegram(method: string, body: Record<string, unknown>, orderId?: string) {
  const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await res.json();
  if (!res.ok || !result.ok) {
    console.error(`[telegram] ${method} failed`, { status: res.status, orderId, description: result.description });
  }
  return result;
}

export async function sendTelegramMessage(
  chatId: string,
  text: string,
  replyMarkup?: unknown,
  orderId?: string,
) {
  return callTelegram('sendMessage', { chat_id: chatId, text, parse_mode: 'Markdown', reply_markup: replyMarkup }, orderId);
}

export async function editTelegramMessage(
  chatId: string,
  messageId: number,
  text: string,
  replyMarkup?: unknown,
  orderId?: string,
) {
  return callTelegram(
    'editMessageText',
    { chat_id: chatId, message_id: messageId, text, parse_mode: 'Markdown', reply_markup: replyMarkup },
    orderId,
  );
}

export async function answerCallback(callbackQueryId: string, text?: string) {
  await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/answerCallbackQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ callback_query_id: callbackQueryId, text, show_alert: false }),
  });
}
