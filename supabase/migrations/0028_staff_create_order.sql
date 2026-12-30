-- AUDIT-11 finding 3: kiosk and manual orders inserted order_items/orders
-- directly from the browser with whatever price the client happened to hold
-- in memory, and RLS placed no floor under it at all (order_items_staff_all
-- had with_check: null). Any barista session could insert an order at a
-- fabricated price via a raw REST call -- the day would still reconcile,
-- since recordPayment just trusts the order's own total_cents.
--
-- Mirrors public_place_order's pattern: re-look-up every price server-side,
-- ignore whatever the client sent for money. Then lock the tables down so
-- that's the only way in for a new order.

CREATE OR REPLACE FUNCTION public.staff_create_order(
  p_location_id uuid,
  p_source order_source,
  p_customer_mobile text,
  p_items jsonb
)
 RETURNS TABLE(order_id uuid, short_code text, total_cents integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_staff_id uuid;
  v_order_id uuid;
  v_short_code text;
  v_subtotal int := 0;
  v_item jsonb;
  v_addon_item jsonb;
  v_item_id uuid;
  v_product record;
  v_addon record;
  v_option_name text;
  v_line_total int;
  v_qty int;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null or not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;

  if p_source not in ('kiosk', 'staff') then
    raise exception 'invalid order source for this function';
  end if;
  if jsonb_array_length(p_items) = 0 then
    raise exception 'order is empty';
  end if;

  v_short_code := generate_short_code();

  insert into orders (
    short_code, location_id, source, fulfilment, status,
    accepted_at, accepted_by, entered_by, customer_mobile,
    subtotal_cents, total_cents
  )
  values (
    v_short_code, p_location_id, p_source, 'counter', 'accepted',
    now(), v_staff_id,
    case when p_source = 'staff' then v_staff_id else null end,
    nullif(trim(coalesce(p_customer_mobile, '')), ''),
    0, 0
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select p.id, p.name, p.price_cents, c.size_label into v_product
      from products p join categories c on c.id = p.category_id
     where p.id = (v_item->>'product_id')::uuid and not p.archived;
    if v_product.id is null then
      raise exception 'product not found';
    end if;

    v_qty := greatest(coalesce((v_item->>'quantity')::int, 1), 1);
    v_line_total := v_product.price_cents * v_qty;

    insert into order_items (
      order_id, product_id, product_name, size_label,
      unit_price_cents, quantity, line_total_cents
    )
    values (
      v_order_id, v_product.id, v_product.name, v_product.size_label,
      v_product.price_cents, v_qty, v_line_total
    )
    returning id into v_item_id;

    for v_addon_item in select * from jsonb_array_elements(coalesce(v_item->'addons', '[]'::jsonb)) loop
      select a.id, a.name, a.price_cents into v_addon
        from addons a
       where a.id = (v_addon_item->>'addon_id')::uuid and not a.archived;
      if v_addon.id is null then
        raise exception 'add-on not found';
      end if;

      v_option_name := null;
      if v_addon_item->>'option_id' is not null then
        select o.name into v_option_name from addon_options o
         where o.id = (v_addon_item->>'option_id')::uuid and o.addon_id = v_addon.id;
      end if;

      insert into order_item_addons (order_item_id, addon_name, option_name, price_cents)
      values (v_item_id, v_addon.name, v_option_name, v_addon.price_cents * v_qty);

      v_line_total := v_line_total + v_addon.price_cents * v_qty;
    end loop;

    update order_items set line_total_cents = v_line_total where id = v_item_id;
    v_subtotal := v_subtotal + v_line_total;
  end loop;

  update orders set subtotal_cents = v_subtotal, total_cents = v_subtotal where id = v_order_id;

  return query select v_order_id, v_short_code, v_subtotal;
end;
$function$;

revoke all on function staff_create_order(uuid, order_source, text, jsonb) from public, anon;
grant execute on function staff_create_order(uuid, order_source, text, jsonb) to authenticated;

-- Lock the tables down: staff can read and (for orders) update their own
-- lifecycle, but a new order/order_item/order_item_addon only comes from
-- this function now.
drop policy orders_staff_all on orders;
create policy orders_staff_select on orders for select using (is_staff_at_least('barista'));
create policy orders_staff_update on orders for update using (is_staff_at_least('barista')) with check (is_staff_at_least('barista'));

drop policy order_items_staff_all on order_items;
create policy order_items_staff_select on order_items for select using (is_staff_at_least('barista'));

drop policy order_item_addons_staff_all on order_item_addons;
create policy order_item_addons_staff_select on order_item_addons for select using (is_staff_at_least('barista'));
