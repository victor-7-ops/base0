-- Phase 4 Task 5: renamed from 0018b_receipt_dup_message.sql for the same
-- reason as 0036 (invalid timestamp suffix, silently skipped locally).
--
-- AUDIT-4 H-2 follow-up: 0018's payments_one_pending_per_order index stops
-- a double submit from breaking the Telegram approve button, but the
-- customer saw a raw "duplicate key value violates unique constraint"
-- error. Check for the existing pending row explicitly and raise the same
-- kind of friendly exception as the other guards in this function.
CREATE OR REPLACE FUNCTION public.public_submit_receipt(p_order_id uuid, p_reference text, p_receipt_url text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_order record;
begin
  select id, status, total_cents into v_order from orders where id = p_order_id;
  if v_order.id is null then
    raise exception 'order not found';
  end if;
  if v_order.status <> 'accepted' then
    raise exception 'this order is not waiting on payment';
  end if;
  if reference_already_used(p_reference) then
    raise exception 'that GCash reference has already been used';
  end if;
  if exists (select 1 from payments where order_id = p_order_id and state = 'pending') then
    raise exception 'a receipt for this order is already waiting on staff to check it';
  end if;

  insert into payments (order_id, method, state, amount_cents, reference, receipt_url)
  values (p_order_id, 'gcash_receipt', 'pending', v_order.total_cents, p_reference, p_receipt_url);
end $function$;
