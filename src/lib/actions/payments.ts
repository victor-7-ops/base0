import type { SupabaseClient } from '@supabase/supabase-js';

// Phase 7: named result type for an action whose contract is more than
// success/failure, per BUILD-PHASE-7.md's type pattern -- a component
// imports this instead of an inline object shape.
export type RecordPaymentResult = {
  approved: boolean;
  rejectedReason?: 'reference_already_used';
  orderMoved?: boolean;
  alreadyPaid?: boolean;
};

/**
 * Task 4 in BUILD-PHASE-1.md.
 *
 * AUDIT-12: staffId and amountCents used to come from the client and get
 * written straight into taken_by/approved_by -- `staff_record_payment`
 * derives the staff id from auth.uid() and the amount from the order's own
 * total_cents, both server-side.
 */
export async function recordPayment(
  supabase: SupabaseClient,
  args: { orderId: string; method: 'cash' | 'gcash_receipt'; reference?: string },
): Promise<RecordPaymentResult> {
  const { data, error } = await supabase.rpc('staff_record_payment', {
    p_order_id: args.orderId,
    p_method: args.method,
    p_reference: args.method === 'gcash_receipt' ? args.reference : null,
  });
  if (error) throw error;
  const row = data![0];
  return {
    approved: row.approved,
    rejectedReason: row.rejected_reason ?? undefined,
    orderMoved: row.order_moved ?? undefined,
    alreadyPaid: row.already_paid ?? undefined,
  };
}

/**
 * Task 4: a customer already submitted a GCash receipt from the order
 * status page. Staff approves or rejects it here.
 */
export async function approveReceipt(
  supabase: SupabaseClient,
  args: { paymentId: string },
): Promise<{ orderMoved: boolean; alreadyPaid?: boolean }> {
  const { data, error } = await supabase.rpc('staff_approve_receipt', {
    p_payment_id: args.paymentId,
  });
  if (error) throw error;
  const row = data![0];
  return { orderMoved: row.order_moved, alreadyPaid: row.already_paid ?? undefined };
}

export async function rejectReceipt(
  supabase: SupabaseClient,
  args: { paymentId: string; reason: string; note?: string },
): Promise<void> {
  const { error } = await supabase.rpc('staff_reject_receipt', {
    p_payment_id: args.paymentId,
    p_reason: args.reason,
    p_note: args.note ?? null,
  });
  if (error) throw error;
}

/**
 * Customer-facing: upload a receipt screenshot to the private `receipts`
 * bucket, then submit its path and GCash reference against the order.
 * AUDIT-5 finding 1: `receipts` stays private, so this stores a path, not
 * a public URL.
 */
export async function submitPaymentReceipt(
  supabase: SupabaseClient,
  args: { orderId: string; reference: string; file: File },
): Promise<{ error: string | null }> {
  const path = `${args.orderId}-${Date.now()}.${args.file.name.split('.').pop()}`;
  const { error: uploadErr } = await supabase.storage.from('receipts').upload(path, args.file);
  if (uploadErr) return { error: uploadErr.message };

  const { error: rpcErr } = await supabase.rpc('public_submit_receipt', {
    p_order_id: args.orderId,
    p_reference: args.reference,
    p_receipt_url: path,
  });
  if (rpcErr) return { error: rpcErr.message };
  return { error: null };
}
