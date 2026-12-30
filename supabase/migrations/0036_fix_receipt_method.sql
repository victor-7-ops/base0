-- Phase 4 Task 5: renamed from 0018a_fix_receipt_method.sql -- that name's
-- letter suffix isn't a valid migration timestamp, so the Supabase CLI
-- silently skipped it on every local `db reset`, and local never got this
-- fix even though it was applied to the cloud project directly. Nothing
-- between the original 0018 and here depends on this function's interim
-- state, so reapplying it at the current end of the sequence is equivalent.
--
-- Task 3 (Phase 3, AUDIT-4 finding C-2): public_submit_receipt wrote
-- method='online' — a value day close's gcashRecorded sum never looked for
-- (it only counts 'gcash_receipt'), so every customer GCash receipt was
-- invisible at close. 'online' is reserved for a future payment gateway;
-- nothing should write it until one exists. Edited in place — only the
-- method literal changes, everything else is untouched from Phase 2.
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

  insert into payments (order_id, method, state, amount_cents, reference, receipt_url)
  values (p_order_id, 'gcash_receipt', 'pending', v_order.total_cents, p_reference, p_receipt_url);
end $function$;
