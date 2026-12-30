import { requireStaff } from '@/lib/queries/auth';
import { getManualOrderData } from '@/lib/queries/manual-order';
import ManualOrderForm from './ManualOrderForm';

/**
 * Task 8 in BUILD-PHASE-1.md. Board: AdminOps (manual-entry section).
 *
 * A barista enters an order by hand when a tablet is down. source='staff',
 * entered_by set — same two places (ledger, day close) already show that
 * tag, built in sessions 6 and 8.
 */
export default async function ManualOrderPage() {
  const { supabase } = await requireStaff();
  const { locationId, products } = await getManualOrderData(supabase);

  return <ManualOrderForm locationId={locationId} products={products} />;
}
