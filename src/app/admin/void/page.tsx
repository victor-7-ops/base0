import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import VoidPanel, { type VoidableOrder } from './VoidPanel';

/**
 * Task 6 in BUILD-PHASE-1.md. Board: AdminOps (void section only — day
 * close, manual order and loyalty on that board are other, later tasks).
 */
export default async function VoidPage() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/admin/login');

  const { data: staff } = await supabase
    .from('staff')
    .select('id, display_name, role')
    .eq('auth_user_id', user.id)
    .single();
  if (!staff) redirect('/admin/login');

  const { data: orders } = await supabase
    .from('orders')
    .select('id, short_code, source, total_cents, paid_at, status')
    .in('status', ['placed', 'accepted', 'paid', 'preparing', 'ready'])
    .order('placed_at', { ascending: false });

  const voidable: VoidableOrder[] = (orders ?? []).map((o) => ({
    id: o.id,
    shortCode: o.short_code,
    source: o.source,
    totalCents: o.total_cents,
    isPaid: o.paid_at !== null,
  }));

  return (
    <VoidPanel orders={voidable} isOwner={staff.role === 'owner'} />
  );
}
