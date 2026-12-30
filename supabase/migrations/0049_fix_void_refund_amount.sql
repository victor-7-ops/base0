-- Phase 6 M1: voiding a loyalty-free order (paid_at set, amount_cents=0)
-- refunded -total_cents instead of -0, overstating the drawer by the full
-- price of every voided free drink. Void amount must be what was actually
-- collected (sum of approved payments), not what was owed (total_cents).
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

  insert into payments (order_id, method, state, amount_cents, taken_by, voided_at, voided_by)
  values (p_order_id, coalesce(v_last_method, 'cash'), 'voided',
          case when v_is_paid then -v_paid_cents else 0 end,
          v_staff_id, now(), v_staff_id);

  if v_is_paid then
    insert into stock_movements (stock_item_id, kind, quantity, value_cents, order_id, staff_id, business_date, note)
    select r.stock_item_id,
           'adjustment',
           r.quantity * oi.quantity,
           round(r.quantity * oi.quantity * s.cost_cents_per_unit)::int,
           p_order_id, v_staff_id, (now() at time zone 'Asia/Manila')::date,
           'returned on void'
      from order_items oi
      join recipe_lines r on r.product_id = oi.product_id
      join stock_items  s on s.id = r.stock_item_id
     where oi.order_id = p_order_id
       and s.tracking = 'deducted';

    update stock_items s
       set on_hand = s.on_hand + x.used
      from (
        select r.stock_item_id, sum(r.quantity * oi.quantity) as used
          from order_items oi
          join recipe_lines r on r.product_id = oi.product_id
          join stock_items  s2 on s2.id = r.stock_item_id
         where oi.order_id = p_order_id
           and s2.tracking = 'deducted'
         group by r.stock_item_id
      ) x
     where s.id = x.stock_item_id;
  end if;
end;
$function$;
