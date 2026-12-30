-- Phase 6 S4: a barista voiding a paid order hit a raw Postgres constraint
-- violation (paid_void_needs_approval) instead of a clear message. Raise
-- early; the constraint stays as the backstop.
create or replace function public.staff_void_order(p_order_id uuid, p_reason void_reason)
 returns void
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_staff_id uuid;
  v_order record;
  v_last_method payment_method;
  v_is_paid boolean;
  v_paid_cents int;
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

  if v_is_paid and not is_staff_at_least('owner') then
    raise exception 'voiding a paid order needs owner approval';
  end if;

  select coalesce(sum(amount_cents), 0) into v_paid_cents
    from payments where order_id = p_order_id and state = 'approved';

  select method into v_last_method from payments
   where order_id = p_order_id and state = 'approved'
   order by created_at desc limit 1;

  update orders
     set status = 'voided',
         voided_at = now(),
         voided_by = v_staff_id,
         void_reason = p_reason,
         void_approved_by = case when v_is_paid and is_staff_at_least('owner') then v_staff_id else null end
   where id = p_order_id and status = v_order.status;

  if not found then
    raise exception 'order already moved -- refresh and try again';
  end if;

  delete from loyalty_redemptions where order_id = p_order_id;

  insert into payments (order_id, method, state, amount_cents, taken_by, voided_at, voided_by)
  values (p_order_id, coalesce(v_last_method, 'cash'), 'voided',
          case when v_is_paid then -v_paid_cents else 0 end,
          v_staff_id, now(), v_staff_id);

  if v_is_paid then
    insert into stock_movements (stock_item_id, kind, quantity, value_cents, order_id, staff_id, business_date, note)
    select stock_item_id, 'adjustment', quantity, cost_cents, p_order_id, v_staff_id,
           (now() at time zone 'Asia/Manila')::date, 'returned on void'
      from order_stock_usage(p_order_id);

    update stock_items s
       set on_hand = s.on_hand + x.used
      from (select stock_item_id, sum(quantity) as used from order_stock_usage(p_order_id) group by stock_item_id) x
     where s.id = x.stock_item_id;
  end if;
end;
$function$;
