import { requireStaff } from '@/lib/queries/auth';
import { getLoyaltyCandidates } from '@/lib/queries/loyalty';
import LoyaltyPanel from './LoyaltyPanel';

/**
 * Task 11 in BUILD-PHASE-1.md. Board: AdminOps ("Loyalty, as staff see it").
 * Surfaced during the task 10 dry run: loyalty_standing() already counted
 * correctly, but nothing showed a barista when a mobile hit 10, and (fixed
 * alongside this) the kiosk never wrote to loyalty_stamps in the first
 * place.
 */
export default async function LoyaltyPage() {
  const { supabase } = await requireStaff();
  const orders = await getLoyaltyCandidates(supabase);

  return <LoyaltyPanel orders={orders} />;
}
