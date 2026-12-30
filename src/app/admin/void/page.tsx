import { requireStaff } from '@/lib/queries/auth';
import { getVoidableOrders } from '@/lib/queries/voidable-orders';
import VoidPanel from './VoidPanel';

/**
 * Task 6 in BUILD-PHASE-1.md. Board: AdminOps (void section only — day
 * close, manual order and loyalty on that board are other, later tasks).
 */
export default async function VoidPage() {
  const { supabase, staff } = await requireStaff();
  const voidable = await getVoidableOrders(supabase);

  return (
    <VoidPanel orders={voidable} isOwner={staff.role === 'owner'} />
  );
}
