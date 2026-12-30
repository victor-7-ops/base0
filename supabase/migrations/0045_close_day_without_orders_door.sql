create or replace function public.staff_close_day(p_location_id uuid, p_cash_counted_cents integer, p_gcash_received_cents integer, p_note text)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_staff_id uuid;
  v_business_date date;
  v_cash_recorded int;
  v_gcash_recorded int;
  v_voided_cents int;
  v_voided_count int;
  v_orders_total int;
  v_orders_web int;
  v_orders_kiosk int;
  v_orders_staff int;
  v_loyalty_count int;
  v_loyalty_cents int;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null or not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;

  v_business_date := (now() at time zone 'Asia/Manila')::date;

  select coalesce(sum(amount_cents), 0) into v_cash_recorded from payments
   where business_date = v_business_date and method = 'cash' and state = 'approved';
  select coalesce(sum(amount_cents), 0) into v_gcash_recorded from payments
   where business_date = v_business_date and method = 'gcash_receipt' and state = 'approved';
  select coalesce(-sum(amount_cents), 0) into v_voided_cents from payments
   where business_date = v_business_date and state = 'voided';

  select count(*) filter (where status = 'voided'),
         count(*),
         count(*) filter (where source = 'web'),
         count(*) filter (where source = 'kiosk'),
         count(*) filter (where source = 'staff'),
         count(*) filter (where is_loyalty_free),
         coalesce(sum(total_cents) filter (where is_loyalty_free), 0)
    into v_voided_count, v_orders_total, v_orders_web, v_orders_kiosk, v_orders_staff, v_loyalty_count, v_loyalty_cents
    from orders
   where business_date = v_business_date;

  insert into day_closes (
    location_id, business_date,
    cash_recorded_cents, cash_counted_cents,
    gcash_recorded_cents, gcash_received_cents,
    orders_total, orders_counter, orders_online, orders_staff_entered,
    voided_count, voided_cents,
    loyalty_free_count, loyalty_free_cents,
    day_total_cents, note, closed_by
  ) values (
    p_location_id, v_business_date,
    v_cash_recorded, p_cash_counted_cents,
    v_gcash_recorded, p_gcash_received_cents,
    v_orders_total, v_orders_kiosk, v_orders_web, v_orders_staff,
    v_voided_count, v_voided_cents,
    v_loyalty_count, v_loyalty_cents,
    v_cash_recorded + v_gcash_recorded - v_voided_cents,
    nullif(trim(coalesce(p_note, '')), ''), v_staff_id
  );
end;
$$;
