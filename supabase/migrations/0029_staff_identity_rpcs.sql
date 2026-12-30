-- AUDIT-12: every "who did this" field (taken_by/approved_by/void_approved_by/
-- voided_by/given_by/closed_by) was written from a client-supplied staffId
-- parameter, never checked against auth.uid(). Anyone with devtools open
-- could call these client functions with someone else's staff id -- most
-- seriously, forging an owner's approval on a paid void, defeating rule 7
-- without ever tripping the trigger that's supposed to enforce it.
--
-- Same fix shape as staff_create_order (0028): move each write into a
-- SECURITY DEFINER function that derives staff_id itself from auth.uid(),
-- then lock the tables down so that's the only way in.

CREATE OR REPLACE FUNCTION public.staff_void_order(p_order_id uuid, p_reason void_reason)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_staff_id uuid;
  v_order record;
  v_last_method payment_method;
  v_is_paid boolean;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null or not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;

  select id, status, total_cents, paid_at into v_order from orders where id = p_order_id;
  if v_order.id is null then
    raise exception 'order not found';
  end if;
  v_is_paid := v_order.paid_at is not null;

  select method into v_last_method from payments
   where order_id = p_order_id and state = 'approved'
   order by created_at desc limit 1;

  update orders
     set status = 'voided',
         voided_at = now(),
         voided_by = v_staff_id,
         void_reason = p_reason,
         -- Owner-ness is checked here, server-side, against the real signed-in
         -- staff -- not taken as a claim from the client the way the old
         -- isOwner flag was.
         void_approved_by = case when v_is_paid and is_staff_at_least('owner') then v_staff_id else null end
   where id = p_order_id and status = v_order.status;

  if not found then
    raise exception 'order already moved -- refresh and try again';
  end if;

  insert into payments (order_id, method, state, amount_cents, taken_by, voided_at, voided_by)
  values (p_order_id, coalesce(v_last_method, 'cash'), 'voided',
          case when v_is_paid then -v_order.total_cents else 0 end,
          v_staff_id, now(), v_staff_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.staff_record_payment(p_order_id uuid, p_method payment_method, p_reference text)
 RETURNS TABLE(approved boolean, rejected_reason rejection_reason, order_moved boolean, already_paid boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_staff_id uuid;
  v_order record;
  v_attempt int;
  v_used boolean;
  v_moved_paid boolean;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null or not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;
  if p_method not in ('cash', 'gcash_receipt') then
    raise exception 'invalid payment method for this function';
  end if;

  select id, total_cents into v_order from orders where id = p_order_id;
  if v_order.id is null then raise exception 'order not found'; end if;

  select coalesce(max(attempt), 0) + 1 into v_attempt from payments where order_id = p_order_id;

  if p_method = 'gcash_receipt' then
    select reference_already_used(p_reference) into v_used;
    if v_used then
      insert into payments (order_id, method, state, amount_cents, reference, attempt, rejected_reason, taken_by)
      values (p_order_id, 'gcash_receipt', 'rejected', v_order.total_cents, p_reference, v_attempt, 'reference_already_used', v_staff_id);
      return query select false, 'reference_already_used'::rejection_reason, null::boolean, null::boolean;
      return;
    end if;
  end if;

  begin
    insert into payments (order_id, method, state, amount_cents, reference, attempt, taken_by, approved_by)
    values (p_order_id, p_method, 'approved', v_order.total_cents,
            case when p_method = 'gcash_receipt' then p_reference else null end,
            v_attempt, v_staff_id, v_staff_id);
  exception when unique_violation then
    return query select true, null::rejection_reason, null::boolean, true;
    return;
  end;

  v_moved_paid := advance_order_status(p_order_id, 'accepted', 'paid', v_staff_id) > 0;
  if not v_moved_paid then
    return query select true, null::rejection_reason, false, false;
    return;
  end if;

  return query select true, null::rejection_reason,
                      advance_order_status(p_order_id, 'paid', 'preparing', v_staff_id) > 0,
                      false;
end;
$function$;

CREATE OR REPLACE FUNCTION public.staff_approve_receipt(p_payment_id uuid)
 RETURNS TABLE(order_moved boolean, already_paid boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_staff_id uuid;
  v_order_id uuid;
  v_moved_paid boolean;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null or not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;

  select order_id into v_order_id from payments where id = p_payment_id and state = 'pending';
  if v_order_id is null then
    raise exception 'no pending receipt found';
  end if;

  begin
    update payments set state = 'approved', approved_by = v_staff_id
     where id = p_payment_id and state = 'pending';
  exception when unique_violation then
    return query select false, true;
    return;
  end;

  v_moved_paid := advance_order_status(v_order_id, 'accepted', 'paid', v_staff_id) > 0;
  if not v_moved_paid then
    return query select false, false;
    return;
  end if;

  return query select advance_order_status(v_order_id, 'paid', 'preparing', v_staff_id) > 0, false;
end;
$function$;

CREATE OR REPLACE FUNCTION public.staff_reject_receipt(p_payment_id uuid, p_reason rejection_reason, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_staff_id uuid;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null or not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;

  update payments
     set state = 'rejected', rejected_reason = p_reason, rejected_note = p_note, approved_by = v_staff_id
   where id = p_payment_id and state = 'pending';
end;
$function$;

CREATE OR REPLACE FUNCTION public.staff_redeem_loyalty(p_order_id uuid, p_mobile text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_staff_id uuid;
  v_needed int;
  v_free_due boolean;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null or not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;

  select needed, free_due into v_needed, v_free_due from loyalty_standing(p_mobile);
  if not coalesce(v_free_due, false) then
    raise exception 'this mobile number does not have a free drink due right now';
  end if;

  insert into loyalty_redemptions (mobile, order_id, given_by, stamps_used)
  values (p_mobile, p_order_id, v_staff_id, v_needed);

  insert into payments (order_id, method, state, amount_cents, taken_by, approved_by)
  values (p_order_id, 'cash', 'approved', 0, v_staff_id, v_staff_id);

  update orders set is_loyalty_free = true where id = p_order_id;

  if advance_order_status(p_order_id, 'accepted', 'paid', v_staff_id) > 0 then
    perform advance_order_status(p_order_id, 'paid', 'preparing', v_staff_id);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.staff_close_day(p_location_id uuid, p_cash_counted_cents integer, p_gcash_received_cents integer, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

  -- Computed here, not taken from the client, so a tampered "today" can't
  -- backdate or re-close a day.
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
    orders_total, orders_door, orders_counter, orders_online, orders_staff_entered,
    voided_count, voided_cents,
    loyalty_free_count, loyalty_free_cents,
    day_total_cents, note, closed_by
  ) values (
    p_location_id, v_business_date,
    v_cash_recorded, p_cash_counted_cents,
    v_gcash_recorded, p_gcash_received_cents,
    v_orders_total, 0, v_orders_kiosk, v_orders_web, v_orders_staff,
    v_voided_count, v_voided_cents,
    v_loyalty_count, v_loyalty_cents,
    v_cash_recorded + v_gcash_recorded - v_voided_cents,
    nullif(trim(coalesce(p_note, '')), ''), v_staff_id
  );
end;
$function$;

revoke all on function staff_void_order(uuid, void_reason) from public, anon;
revoke all on function staff_record_payment(uuid, payment_method, text) from public, anon;
revoke all on function staff_approve_receipt(uuid) from public, anon;
revoke all on function staff_reject_receipt(uuid, rejection_reason, text) from public, anon;
revoke all on function staff_redeem_loyalty(uuid, text) from public, anon;
revoke all on function staff_close_day(uuid, integer, integer, text) from public, anon;
grant execute on function staff_void_order(uuid, void_reason) to authenticated;
grant execute on function staff_record_payment(uuid, payment_method, text) to authenticated;
grant execute on function staff_approve_receipt(uuid) to authenticated;
grant execute on function staff_reject_receipt(uuid, rejection_reason, text) to authenticated;
grant execute on function staff_redeem_loyalty(uuid, text) to authenticated;
grant execute on function staff_close_day(uuid, integer, integer, text) to authenticated;

-- Lock the tables down: these functions are the only way in now. orders
-- UPDATE for staff is dropped entirely -- void was the only direct client
-- update on orders, and it now goes through staff_void_order.
drop policy orders_staff_update on orders;

drop policy payments_staff_all on payments;
create policy payments_staff_select on payments for select using (is_staff_at_least('barista'));

drop policy day_close_staff on day_closes;
create policy day_closes_staff_select on day_closes for select using (is_staff_at_least('barista'));

drop policy redemptions_staff_all on loyalty_redemptions;
create policy redemptions_staff_select on loyalty_redemptions for select using (is_staff_at_least('barista'));
