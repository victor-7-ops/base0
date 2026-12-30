import type { SupabaseClient } from '@supabase/supabase-js';
import { advanceOrderStatus } from '@/lib/actions/orders';
import { approveReceipt } from '@/lib/actions/payments';
import { buildOrderMessage, editTelegramMessage, answerCallback, type TelegramOrder } from '@/lib/telegram';

/**
 * Moved out of the route handler (Phase 7 Milestone 9) so the route itself
 * is just auth-check, parse, call, respond. Logic unchanged from the route.
 */
export async function handleTelegramCallback(
  supabase: SupabaseClient,
  cb: { id: string; data: string; message: { chat: { id: number }; message_id: number } },
) {
  const [action, orderId] = cb.data.split(':');
  const chatId = cb.message.chat.id;
  const messageId = cb.message.message_id;

  // The secret proves the call came from Telegram; this proves it came from
  // *our* group, not some other chat the same bot might be added to.
  const { data: location } = await supabase
    .from('locations')
    .select('telegram_chat_id')
    .eq('kind', 'shop')
    .eq('active', true)
    .limit(1)
    .single();
  if (String(chatId) !== location?.telegram_chat_id) {
    console.error('[telegram webhook] rejected: wrong chat', { chatId, orderId });
    return;
  }

  let toastText: string | undefined;
  try {
    if (action === 'accept') {
      const moved = await advanceOrderStatus(supabase, { orderId, from: 'placed', to: 'accepted' });
      if (!moved) toastText = 'Already handled';
    } else if (action === 'decline') {
      const moved = await advanceOrderStatus(supabase, { orderId, from: 'placed', to: 'declined' });
      if (!moved) toastText = 'Already handled';
    } else if (action === 'approve') {
      // AUDIT-4 H-2: payments_one_pending_per_order (migration 0018) now
      // guarantees at most one row here, but .order().limit(1) degrades
      // gracefully instead of erroring (PGRST116) if that's ever not true.
      const { data: pending } = await supabase
        .from('payments')
        .select('id')
        .eq('order_id', orderId)
        .eq('state', 'pending')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (pending) {
        const result = await approveReceipt(supabase, { paymentId: pending.id });
        if (result.alreadyPaid) toastText = 'Already paid by someone else';
        else if (!result.orderMoved) toastText = 'Already handled';
      } else {
        // Task 2 (Phase 3, finding C-1 second half): there is no "approve on
        // trust" path. Cash is recorded at the counter; GCash only becomes
        // approvable once a receipt exists via `public_submit_receipt`. A tap
        // with nothing pending means it was already handled elsewhere, or
        // never submitted — either way, nothing to approve.
        toastText = 'No receipt pending — already handled, or none was submitted';
      }
    } else if (action === 'ready') {
      const moved = await advanceOrderStatus(supabase, { orderId, from: 'preparing', to: 'ready' });
      if (!moved) toastText = 'Already handled';
    } else if (action === 'collected') {
      const moved = await advanceOrderStatus(supabase, { orderId, from: 'ready', to: 'collected' });
      if (!moved) toastText = 'Already handled';
    }
  } catch (err) {
    console.error('[telegram webhook] action failed', { action, orderId, err });
    toastText = err instanceof Error ? err.message : 'Error';
  }

  const { data: order } = await supabase
    .rpc('public_get_order', { p_order_id: orderId })
    .single<TelegramOrder>();
  if (order) {
    const { text, reply_markup } = buildOrderMessage({ ...order, items: order.items ?? [] }, orderId);
    await editTelegramMessage(String(chatId), messageId, text, reply_markup, orderId);
  }
  await answerCallback(cb.id, toastText);
}
