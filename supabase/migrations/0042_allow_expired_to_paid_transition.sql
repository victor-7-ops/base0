-- The two callers added in 0040/0041 call advance_order_status('expired',
-- 'paid') to recover from the cron-vs-payment race -- but the whitelist
-- here rejected it, so the recovery silently never fired (caught in
-- testing: the exception was swallowed by nothing, it just rolled back the
-- whole payment-recording call along with the approved payment row).
create or replace function public.advance_order_status(p_order_id uuid, p_from order_status, p_to order_status)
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
    ('expired', 'paid'),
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
