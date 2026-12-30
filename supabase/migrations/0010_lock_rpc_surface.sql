-- Task 0, BUILD-PHASE-2.md: close the public RPC surface before any public
-- site exists. anon key is public; security definer + anon execute = RLS
-- bypass for whoever holds it. advance_order_status previously trusted its
-- p_staff_id argument — anyone could move any order and attribute it to any
-- staff id. It now derives the real staff id from auth.uid() instead; the
-- parameter stays in the signature so call sites don't change, its value is
-- just ignored.
create or replace function advance_order_status(
  p_order_id uuid, p_from order_status, p_to order_status, p_staff_id uuid
)
returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_staff_id uuid;
  v_count int;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null then
    raise exception 'not signed in as staff';
  end if;

  update orders set status = p_to
   where id = p_order_id and status = p_from;
  get diagnostics v_count = row_count;

  if v_count > 0 then
    insert into audit_log (staff_id, action, detail)
    values (v_staff_id, 'advance_order_status', jsonb_build_object('order_id', p_order_id, 'from', p_from, 'to', p_to));
  end if;

  return v_count;
end $$;

-- deduct_stock_for_order and reset_daily_availability move to trigger-only:
-- removed from the public API surface entirely rather than just access-gated.
create or replace function trg_deduct_stock_on_paid()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    perform deduct_stock_for_order(new.id);
  end if;
  return new;
end $$;

drop trigger if exists orders_deduct_stock_on_paid on orders;
create trigger orders_deduct_stock_on_paid
  after update on orders
  for each row execute function trg_deduct_stock_on_paid();

create or replace function trg_reset_availability_on_close()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform reset_daily_availability();
  return new;
end $$;

drop trigger if exists day_closes_reset_availability on day_closes;
create trigger day_closes_reset_availability
  after insert on day_closes
  for each row execute function trg_reset_availability_on_close();

revoke execute on function advance_order_status(uuid, order_status, order_status, uuid) from anon;
revoke execute on function deduct_stock_for_order(uuid) from anon, authenticated;
revoke execute on function expire_unpaid_orders() from anon;
revoke execute on function reset_daily_availability() from anon, authenticated;

alter function advance_order_status(uuid, order_status, order_status, uuid) set search_path = public, pg_temp;
alter function deduct_stock_for_order(uuid) set search_path = public, pg_temp;
alter function expire_unpaid_orders() set search_path = public, pg_temp;
alter function reset_daily_availability() set search_path = public, pg_temp;
alter function is_staff_at_least(staff_role) set search_path = public, pg_temp;
alter function reference_already_used(text) set search_path = public, pg_temp;
alter function generate_short_code() set search_path = public, pg_temp;
alter function location_is_open(uuid) set search_path = public, pg_temp;
