import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { notifyOrderViaTelegram } from '@/lib/actions/telegram-notify';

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
  const result = await notifyOrderViaTelegram(supabase, { orderId, notifyToken });

  if (result.error) {
    return NextResponse.json({ sent: false, error: result.error }, { status: result.status ?? 500 });
  }
  return NextResponse.json({ sent: result.sent });
}
