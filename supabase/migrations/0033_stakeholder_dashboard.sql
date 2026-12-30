-- Phase 4 Task 3: the existing `stakeholder_read` policy on `orders` used
-- `is_staff_at_least('stakeholder')`, which is true for every staff role (the
-- lowest rank) and applies to the WHOLE table -- a stakeholder session could
-- read customer_name, customer_mobile, every price, directly via the REST
-- API, regardless of what the UI shows. Drop it; the dashboard reads only
-- through two SECURITY DEFINER functions returning pre-aggregated figures,
-- same pattern as every other staff RPC in this build.
drop policy if exists stakeholder_read on orders;

revoke all on stakeholder_daily_summary from public, anon, authenticated;

create or replace function stakeholder_sales_summary()
returns table(
  today_orders bigint, today_revenue_cents bigint,
  week_orders bigint, week_revenue_cents bigint,
  month_orders bigint, month_revenue_cents bigint
)
language sql stable security definer set search_path = public, pg_temp as $$
  select
    coalesce(sum(orders_completed) filter (where business_date = (now() at time zone 'Asia/Manila')::date), 0),
    coalesce(sum(revenue_cents) filter (where business_date = (now() at time zone 'Asia/Manila')::date), 0),
    coalesce(sum(orders_completed) filter (where business_date > (now() at time zone 'Asia/Manila')::date - 7), 0),
    coalesce(sum(revenue_cents) filter (where business_date > (now() at time zone 'Asia/Manila')::date - 7), 0),
    coalesce(sum(orders_completed) filter (where business_date > (now() at time zone 'Asia/Manila')::date - 30), 0),
    coalesce(sum(revenue_cents) filter (where business_date > (now() at time zone 'Asia/Manila')::date - 30), 0)
  from stakeholder_daily_summary
  where is_staff_at_least('stakeholder');
$$;

create or replace function stakeholder_day_closes()
returns table(
  business_date date, day_total_cents int, cash_variance_cents int,
  gcash_variance_cents int, orders_total int, voided_count int, closed_at timestamptz
)
language sql stable security definer set search_path = public, pg_temp as $$
  select business_date, day_total_cents, cash_variance_cents, gcash_variance_cents, orders_total, voided_count, closed_at
    from day_closes
   where is_staff_at_least('stakeholder')
   order by business_date desc
   limit 14;
$$;

revoke all on function stakeholder_sales_summary() from public, anon;
revoke all on function stakeholder_day_closes() from public, anon;
grant execute on function stakeholder_sales_summary() to authenticated;
grant execute on function stakeholder_day_closes() to authenticated;
