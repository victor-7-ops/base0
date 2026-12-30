-- AUDIT-9: advance_order_status checked the order's current status matched
-- p_from, but never checked that p_from -> p_to is a legal step at all. Every
-- real caller in the app only ever uses six pairs (placed->accepted,
-- placed->declined, accepted->paid, paid->preparing, preparing->ready,
-- ready->collected) -- void and expiry go through their own separate code
-- paths with their own guards (enforce_void_approver_is_owner trigger,
-- expire_unpaid_orders), not this function. Without a whitelist, a direct
-- RPC call could jump straight from placed to collected, skipping payment,
-- stock deduction and the loyalty stamp entirely.
CREATE OR REPLACE FUNCTION public.advance_order_status(p_order_id uuid, p_from order_status, p_to order_status, p_staff_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
end $function$;
