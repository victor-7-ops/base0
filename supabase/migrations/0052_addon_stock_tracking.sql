-- Phase 6 S1, decided: track it. recipe_lines keyed only on product_id, so
-- add-ons (extra shot, syrup, etc.) deducted no stock -- inventory drifted
-- invisibly on every drink with an add-on. Add an addon path to the same
-- table: exactly one of product_id / addon_id is set per row.
--
-- order_item_addons stores a point-in-time name snapshot (addon_name,
-- option_name), not an addon/option id -- by the same rule that keeps
-- order_items' price a snapshot (CLAUDE.md rule 2). Matching the recipe by
-- name at deduction time is correct here: deduction happens at order time,
-- not weeks later against a renamed addon.

alter table recipe_lines
  alter column product_id drop not null,
  add column addon_id uuid references addons(id) on delete cascade,
  add column addon_option_id uuid references addon_options(id) on delete cascade,
  add constraint recipe_lines_exactly_one_target
    check ((product_id is not null)::int + (addon_id is not null)::int = 1),
  add constraint recipe_lines_addon_id_stock_item_id_key
    unique (addon_id, addon_option_id, stock_item_id);

-- Real recipes for the two add-ons that have a matching stock item today.
-- Oatmilk Upgrade, Extra Whipped Cream, and every non-caramel flavor pump
-- have no matching stock_items row yet -- they stay untracked (deduct
-- nothing, error nothing) until that ingredient is added to inventory.
insert into recipe_lines (addon_id, stock_item_id, quantity)
select '20000000-0000-0000-0000-000000000003', id, 18 -- Extra Espresso Shot: 18g beans
  from stock_items where name = 'Arabica beans · house blend';

insert into recipe_lines (addon_id, addon_option_id, stock_item_id, quantity)
select ao.addon_id, ao.id, s.id, 15 -- Caramel pump: 15ml syrup
  from addon_options ao, stock_items s
 where ao.name = 'Caramel' and ao.addon_id = '20000000-0000-0000-0000-000000000002'
   and s.name = 'Caramel syrup';

-- One source of truth for "what did this order actually consume", reused
-- by both deduction (on payment) and return (on void of a paid order).
create or replace function public.order_stock_usage(p_order_id uuid)
 returns table(stock_item_id uuid, quantity numeric, cost_cents int)
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select r.stock_item_id,
         r.quantity * oi.quantity,
         round(r.quantity * oi.quantity * s.cost_cents_per_unit)::int
    from order_items oi
    join recipe_lines r on r.product_id = oi.product_id
    join stock_items  s on s.id = r.stock_item_id
   where oi.order_id = p_order_id
     and s.tracking = 'deducted'

  union all

  select r.stock_item_id,
         r.quantity,
         round(r.quantity * s.cost_cents_per_unit)::int
    from order_items oi
    join order_item_addons oia on oia.order_item_id = oi.id
    join addons a on a.name = oia.addon_name
    left join addon_options ao on ao.addon_id = a.id and ao.name = oia.option_name
    join recipe_lines r on r.addon_id = a.id and r.addon_option_id is not distinct from ao.id
    join stock_items  s on s.id = r.stock_item_id
   where oi.order_id = p_order_id
     and s.tracking = 'deducted'
$function$;

create or replace function public.deduct_stock_for_order(p_order_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
begin
  insert into stock_movements (stock_item_id, kind, quantity, value_cents, order_id)
  select stock_item_id, 'sold', -quantity, -cost_cents, p_order_id
    from order_stock_usage(p_order_id);

  update stock_items s
     set on_hand = s.on_hand - x.used
    from (select stock_item_id, sum(quantity) as used from order_stock_usage(p_order_id) group by stock_item_id) x
   where s.id = x.stock_item_id;
end $function$;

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
