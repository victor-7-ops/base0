import { requireStaff } from '@/lib/queries/auth';
import { getPaymentsLedger } from '@/lib/queries/payments-ledger';
import PaymentsLedger from './PaymentsLedger';

/**
 * Task 5 in BUILD-PHASE-1.md. Board: AdminPayments.
 *
 * "Worth a look" and the per-order audit-trail panel on the board are not
 * part of this task's done-when (search/filter/export/footer totals) — left
 * out rather than built unasked.
 */
export default async function PaymentsPage() {
  const { supabase } = await requireStaff();
  const rows = await getPaymentsLedger(supabase);

  return <PaymentsLedger rows={rows} />;
}
