import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Task 9 (Phase 4). Thresholds from BUILD-PHASE-4.md: accepted-unpaid > 20
 * min, paid-not-preparing > 5 min, preparing > 30 min. `paid_at` stands in
 * for "entered preparing" -- every payment path advances paid -> preparing
 * in the same call, so an order sitting at `paid` instead of `preparing`
 * means that second step itself failed or the UI never reflected it.
 */
const THRESHOLDS = {
  accepted: 20,
  paid: 5,
  preparing: 30,
} as const;

export type StuckOrder = {
  id: string;
  short_code: string;
  status: 'accepted' | 'paid' | 'preparing';
  source: string;
  total_cents: number;
  since: string;
  minutes: number;
};

export async function getStuckOrders(supabase: SupabaseClient): Promise<StuckOrder[]> {
  const { data: rows } = await supabase
    .from('orders')
    .select('id, short_code, status, source, total_cents, accepted_at, paid_at')
    .in('status', ['accepted', 'paid', 'preparing']);

  const now = Date.now();
  const stuck: StuckOrder[] = [];
  for (const o of rows ?? []) {
    const since = o.status === 'accepted' ? o.accepted_at : o.paid_at;
    if (!since) continue;
    const minutes = Math.floor((now - new Date(since).getTime()) / 60000);
    if (minutes >= THRESHOLDS[o.status as keyof typeof THRESHOLDS]) {
      stuck.push({
        id: o.id,
        short_code: o.short_code,
        status: o.status as StuckOrder['status'],
        source: o.source,
        total_cents: o.total_cents,
        since,
        minutes,
      });
    }
  }
  stuck.sort((a, b) => b.minutes - a.minutes);
  return stuck;
}
