-- Phase 4 Task 2: inventory build-out. stock_items is manager-only under RLS
-- (stock_items_manager_write), but HANDOFF.md says any barista can receive a
-- delivery, run a count or log waste -- so those three actions go through
-- SECURITY DEFINER RPCs (same pattern as every other staff action this
-- build uses), deriving staff_id from auth.uid() and bypassing RLS
-- deliberately, rather than widening the table's own write policy.

create or replace function staff_receive_stock(
  p_stock_item_id uuid, p_quantity numeric, p_total_paid_cents int,
  p_supplier text, p_reference text
)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_staff_id uuid;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null or not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;
  if p_quantity <= 0 then
    raise exception 'quantity must be positive';
  end if;

  insert into stock_movements (stock_item_id, kind, quantity, value_cents, supplier, reference, total_paid_cents, staff_id, business_date)
  values (p_stock_item_id, 'received', p_quantity, p_total_paid_cents, nullif(trim(p_supplier), ''), nullif(trim(p_reference), ''), p_total_paid_cents, v_staff_id, (now() at time zone 'Asia/Manila')::date);

  update stock_items set on_hand = on_hand + p_quantity where id = p_stock_item_id;
end $$;

create or replace function staff_count_stock(p_stock_item_id uuid, p_counted_qty numeric)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_staff_id uuid;
  v_expected numeric;
  v_cost numeric;
  v_delta numeric;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null or not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;
  if p_counted_qty < 0 then
    raise exception 'counted quantity cannot be negative';
  end if;

  select on_hand, cost_cents_per_unit into v_expected, v_cost from stock_items where id = p_stock_item_id;
  if v_expected is null then
    raise exception 'stock item not found';
  end if;
  v_delta := p_counted_qty - v_expected;

  -- AUDIT: a short count is never corrected quietly -- the movement row
  -- carries staff_id and the expected/counted pair, which is what the
  -- owner's "Needs attention" panel surfaces a variance from.
  insert into stock_movements (stock_item_id, kind, quantity, value_cents, expected_qty, counted_qty, staff_id, business_date)
  values (p_stock_item_id, 'count', v_delta, round(v_delta * coalesce(v_cost, 0))::int, v_expected, p_counted_qty, v_staff_id, (now() at time zone 'Asia/Manila')::date);

  update stock_items set on_hand = p_counted_qty, last_counted_at = now() where id = p_stock_item_id;
end $$;

create or replace function staff_log_waste(p_stock_item_id uuid, p_quantity numeric, p_reason waste_reason)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_staff_id uuid;
  v_cost numeric;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null or not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;
  if p_quantity <= 0 then
    raise exception 'quantity must be positive';
  end if;

  select cost_cents_per_unit into v_cost from stock_items where id = p_stock_item_id;

  -- ponytail: going negative is allowed, not blocked -- this is a
  -- reorder guide, not a hard inventory ledger (HANDOFF.md), and a
  -- barista logging real waste should never be refused by the screen.
  insert into stock_movements (stock_item_id, kind, quantity, value_cents, reason, staff_id, business_date)
  values (p_stock_item_id, 'waste', -p_quantity, -round(p_quantity * coalesce(v_cost, 0))::int, p_reason, v_staff_id, (now() at time zone 'Asia/Manila')::date);

  update stock_items set on_hand = on_hand - p_quantity where id = p_stock_item_id;
end $$;

revoke all on function staff_receive_stock(uuid, numeric, int, text, text) from public, anon;
revoke all on function staff_count_stock(uuid, numeric) from public, anon;
revoke all on function staff_log_waste(uuid, numeric, waste_reason) from public, anon;
grant execute on function staff_receive_stock(uuid, numeric, int, text, text) to authenticated;
grant execute on function staff_count_stock(uuid, numeric) to authenticated;
grant execute on function staff_log_waste(uuid, numeric, waste_reason) to authenticated;

-- A paid order that gets voided already deducted stock when it was paid
-- (orders_deduct_stock_on_paid). Mirror the loyalty-stamp-removal decision:
-- voiding a paid order returns the stock it consumed, for deducted items
-- only (counted/untracked were never auto-deducted, so there is nothing
-- to give back).
create or replace function staff_void_order(p_order_id uuid, p_reason void_reason)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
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
         void_approved_by = case when v_is_paid and is_staff_at_least('owner') then v_staff_id else null end
   where id = p_order_id and status = v_order.status;

  if not found then
    raise exception 'order already moved -- refresh and try again';
  end if;

  insert into payments (order_id, method, state, amount_cents, taken_by, voided_at, voided_by)
  values (p_order_id, coalesce(v_last_method, 'cash'), 'voided',
          case when v_is_paid then -v_order.total_cents else 0 end,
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
$$;
