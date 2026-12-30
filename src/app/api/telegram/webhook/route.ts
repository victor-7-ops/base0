import { timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { telegramStaffClient } from '@/lib/telegram';
import { handleTelegramCallback } from '@/lib/actions/telegram-webhook';

/**
 * Task 1 (Phase 3, AUDIT-4 finding C-1): this route had no auth at all —
 * anyone who found the URL could tap "approve" on any order. Telegram signs
 * every real webhook call with `secret_token` (set via `setWebhook`); check
 * it before parsing the body, constant-time, and reject early.
 */
function validSecret(header: string | null): boolean {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!expected || !header || header.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

export async function POST(request: Request) {
  if (!validSecret(request.headers.get('x-telegram-bot-api-secret-token'))) {
    console.error('[telegram webhook] rejected: bad or missing secret token');
    return new NextResponse(null, { status: 401 });
  }

  const update = await request.json();
  const cb = update.callback_query;
  if (!cb) return NextResponse.json({ ok: true });

  const supabase = await telegramStaffClient();
  await handleTelegramCallback(supabase, cb);

  return NextResponse.json({ ok: true });
}
