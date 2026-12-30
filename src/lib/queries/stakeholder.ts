import type { SupabaseClient } from '@supabase/supabase-js';

export type StakeholderSummary = {
  today_orders: number;
  today_revenue_cents: number;
  week_orders: number;
  week_revenue_cents: number;
  month_orders: number;
  month_revenue_cents: number;
};

export type StakeholderDayClose = {
  business_date: string;
  orders_total: number;
  voided_count: number;
  cash_variance_cents: number;
  gcash_variance_cents: number;
  day_total_cents: number;
};

export async function getStakeholderReport(supabase: SupabaseClient): Promise<{
  summary: StakeholderSummary | null;
  closes: StakeholderDayClose[];
}> {
  const [{ data: summary }, { data: closes }] = await Promise.all([
    supabase.rpc('stakeholder_sales_summary').single<StakeholderSummary>(),
    supabase.rpc('stakeholder_day_closes'),
  ]);
  return { summary, closes: closes ?? [] };
}
