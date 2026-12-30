import { requireStaff } from '@/lib/queries/auth';
import { getDayCloseData } from '@/lib/queries/day-close';
import DayClosePanel from './DayClosePanel';

/**
 * Task 7 in BUILD-PHASE-1.md. Board: AdminOps (day-close section; manual
 * order entry and loyalty on that board are other tasks).
 */
export default async function DayClosePage() {
  const { supabase } = await requireStaff();
  const { locationId, businessDate, alreadyClosed, summary } = await getDayCloseData(supabase);

  return (
    <DayClosePanel
      locationId={locationId}
      businessDate={businessDate}
      alreadyClosed={alreadyClosed}
      summary={summary}
    />
  );
}
