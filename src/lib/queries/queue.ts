import type { SupabaseClient } from '@supabase/supabase-js';
import type { QueueOrder, PendingReceipt } from '@/app/admin/QueueBoard';

export type GcashSettings = {
  gcash_account_name: string | null;
  gcash_account_number: string | null;
  gcash_qr_url: string | null;
};

export async function getQueueData(supabase: SupabaseClient): Promise<{
  orders: QueueOrder[];
  pendingReceipts: PendingReceipt[];
  settings: GcashSettings | null;
}> {
  const { data: orders } = await supabase
    .from('orders')
    .select('id, short_code, status, source, total_cents, placed_at, telegram_notify_failed_at')
    .in('status', ['placed', 'accepted', 'preparing', 'ready'])
    .order('placed_at', { ascending: true });

  const { data: pendingReceipts } = await supabase
    .from('payments')
    .select('id, order_id, reference, receipt_url, amount_cents')
    .eq('state', 'pending')
    .eq('method', 'gcash_receipt');

  const { data: settings } = await supabase
    .from('store_settings')
    .select('gcash_account_name, gcash_account_number, gcash_qr_url')
    .single();

  return {
    orders: (orders ?? []) as QueueOrder[],
    pendingReceipts: (pendingReceipts ?? []) as PendingReceipt[],
    settings,
  };
}

// AUDIT-5 finding 1: `receipts` is a private bucket, so the stored value
// is a storage path, not a URL -- sign it here so staff can see the screenshot.
export async function getSignedReceiptUrl(
  supabase: SupabaseClient,
  receiptPath: string,
): Promise<string | null> {
  const { data } = await supabase.storage.from('receipts').createSignedUrl(receiptPath, 3600);
  return data?.signedUrl ?? null;
}

export async function isReferenceAlreadyUsed(
  supabase: SupabaseClient,
  reference: string,
): Promise<boolean> {
  const { data } = await supabase.rpc('reference_already_used', { p_reference: reference });
  return Boolean(data);
}
