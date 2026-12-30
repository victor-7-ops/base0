-- Phase 6 L1/L2: `stamps % N = 0` never accounted for redemptions already
-- taken, so a redeemed order stayed free_due forever (5 stamps, redeem,
-- still 5 % 5 = 0), and even without redemptions the modulo was wrong once
-- a customer got ahead of the counter (12 stamps, N=5, 12 % 5 = 2 -- not
-- due, though two free drinks were earned and none taken). Entitlement is
-- now floor(stamps / N) - redemptions already given, which is correct in
-- both cases.
create or replace function public.loyalty_standing(p_mobile text)
 returns table(stamps integer, needed integer, free_due boolean)
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select
    (select count(*)::int from loyalty_stamps where mobile = p_mobile) as stamps,
    (select loyalty_orders_needed from store_settings where id) as needed,
    (select count(*)::int from loyalty_stamps where mobile = p_mobile)
        / (select loyalty_orders_needed from store_settings where id)
      > (select count(*)::int from loyalty_redemptions where mobile = p_mobile)
      as free_due
$function$;

-- Phase 6 L4: voiding a redeemed free order left the redemption recorded,
-- which (now that L1 is fixed) would permanently burn an entitlement the
-- customer never got. Delete the redemption row too, same transaction as
-- the void.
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

  delete from loyalty_redemptions where order_id = p_order_id;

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
