-- Phase 4 Task 4: three leftover gaps.

-- 1. is_staff_at_least has no legitimate anon caller (it reads auth.uid(),
-- which is null for anon and always returns false) -- revoke anyway, RLS
-- policies evaluate it as the querying role (authenticated), not as the
-- function owner, so that grant must stay.
revoke execute on function is_staff_at_least(staff_role) from anon, public;

-- 2. expire_unpaid_orders had no authorization check at all -- any
-- authenticated token, staff or not, could mass-mutate order status. Add the
-- same is_staff_at_least guard every other mutation RPC in this build uses.
create or replace function expire_unpaid_orders()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  n int;
  mins int;
begin
  if not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;

  select pay_window_minutes into mins from store_settings where id;

  with expired as (
    update orders
       set status = 'expired'
     where status = 'accepted'
       and accepted_at < now() - make_interval(mins => coalesce(mins, 30))
    returning id
  )
  insert into payments (order_id, method, state, amount_cents)
  select id, 'cash', 'voided', 0 from expired;

  get diagnostics n = row_count;
  return n;
end $$;

-- 3. advance_order_status took p_staff_id from the client but never used it
-- (v_staff_id was already derived from auth.uid() internally) -- drop the
-- dead, misleading parameter.
drop function advance_order_status(uuid, order_status, order_status, uuid);

create or replace function advance_order_status(p_order_id uuid, p_from order_status, p_to order_status)
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  n int;
  v_staff_id uuid;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null then
    raise exception 'not signed in as staff';
  end if;

  if (p_from, p_to) not in (
    ('placed', 'accepted'),
    ('placed', 'declined'),
    ('accepted', 'paid'),
    ('paid', 'preparing'),
    ('preparing', 'ready'),
    ('ready', 'collected')
  ) then
    raise exception 'not a valid order status transition: % -> %', p_from, p_to;
  end if;

  update orders
     set status       = p_to,
         accepted_at  = case when p_to = 'accepted'  then now() else accepted_at  end,
         accepted_by  = case when p_to = 'accepted'  then v_staff_id else accepted_by end,
         paid_at      = case when p_to = 'paid'      then now() else paid_at      end,
         ready_at     = case when p_to = 'ready'     then now() else ready_at     end,
         collected_at = case when p_to = 'collected' then now() else collected_at end
   where id = p_order_id
     and status = p_from;
  get diagnostics n = row_count;

  if n > 0 then
    insert into audit_log (staff_id, action, entity, entity_id, detail)
    values (v_staff_id, 'status_change', 'order', p_order_id,
            jsonb_build_object('from', p_from, 'to', p_to));
  end if;

  return n;
end $$;

revoke all on function expire_unpaid_orders() from public, anon;
grant execute on function expire_unpaid_orders() to authenticated;
revoke all on function advance_order_status(uuid, order_status, order_status) from public, anon;
grant execute on function advance_order_status(uuid, order_status, order_status) to authenticated;
