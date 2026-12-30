-- 0043 bug: the pre-insert idempotency lookup reused v_order_id/v_short_code/
-- v_subtotal -- a SELECT INTO with zero matching rows resets ALL its target
-- variables to NULL, even ones already initialized, so a genuinely new order
-- (no existing row) silently corrupted v_subtotal to null before the item
-- loop ever ran, failing the final UPDATE's not-null constraint. Dedicated
-- variables for the pre-check fix it.
create or replace function public.public_place_order(
  p_location_id uuid, p_customer_name text, p_customer_mobile text,
  p_pickup_slot timestamptz, p_items jsonb, p_idempotency_key uuid default null
)
returns table(order_id uuid, short_code text, total_cents integer, notify_token uuid)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_order_id uuid;
  v_short_code text;
  v_subtotal int := 0;
  v_item jsonb;
  v_item_id uuid;
  v_product record;
  v_addon record;
  v_line_total int;
  v_local_slot timestamp;
  v_band record;
  v_booked int;
  v_requested int := 0;
  v_notify_token uuid := gen_random_uuid();
  v_available boolean;
  v_existing_id uuid;
  v_existing_short_code text;
  v_existing_total int;
  v_existing_notify_token uuid;
begin
  if p_idempotency_key is not null then
    select id, orders.short_code, orders.total_cents, orders.notify_token
      into v_existing_id, v_existing_short_code, v_existing_total, v_existing_notify_token
      from orders where idempotency_key = p_idempotency_key;
    if v_existing_id is not null then
      return query select v_existing_id, v_existing_short_code, v_existing_total, v_existing_notify_token;
      return;
    end if;
  end if;

  if coalesce(trim(p_customer_name), '') = '' then
    raise exception 'name is required';
  end if;
  if jsonb_array_length(p_items) = 0 then
    raise exception 'cart is empty';
  end if;
  if jsonb_array_length(p_items) > 30 then
    raise exception 'too many different drinks in one order';
  end if;
  if not location_is_open(p_location_id) then
    raise exception 'online ordering is closed right now';
  end if;

  if p_pickup_slot <= now() then
    raise exception 'that pickup time has already passed';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_location_id::text || p_pickup_slot::text, 0));

  v_local_slot := p_pickup_slot at time zone 'Asia/Manila';
  if not exists (
    select 1 from opening_hours h
     where h.location_id = p_location_id
       and h.day_of_week = extract(dow from v_local_slot)::int
       and v_local_slot::time between h.online_open and h.online_close
  ) then
    raise exception 'that pickup time is outside our online ordering hours';
  end if;

  select * into v_band from capacity_bands
   where location_id = p_location_id
     and v_local_slot::time between from_time and to_time
   limit 1;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if greatest((v_item->>'quantity')::int, 1) > 20 then
      raise exception 'no more than 20 of one drink per order';
    end if;
    v_requested := v_requested + greatest((v_item->>'quantity')::int, 1);

    select lp.available into v_available
      from location_products lp
     where lp.location_id = p_location_id
       and lp.product_id = (v_item->>'product_id')::uuid;
    if v_available is false then
      raise exception 'one of the drinks in your cart just sold out -- please remove it and try again';
    end if;
  end loop;

  if v_band.id is not null then
    select coalesce(sum(oi.quantity), 0) into v_booked
      from orders o join order_items oi on oi.order_id = o.id
     where o.pickup_slot_start = p_pickup_slot
       and o.status not in ('declined', 'expired', 'voided');
    if v_booked + v_requested > v_band.drinks_per_slot then
      raise exception 'that pickup time is fully booked — please choose another';
    end if;
  end if;

  begin
    insert into orders (short_code, location_id, source, fulfilment, status, customer_name, customer_mobile, pickup_slot_start, subtotal_cents, total_cents, notify_token, idempotency_key)
    values (generate_short_code(), p_location_id, 'web', 'pickup', 'placed', trim(p_customer_name), nullif(trim(p_customer_mobile), ''), p_pickup_slot, 0, 0, v_notify_token, p_idempotency_key)
    returning id, orders.short_code into v_order_id, v_short_code;
  exception when unique_violation then
    select id, orders.short_code, orders.total_cents, orders.notify_token
      into v_existing_id, v_existing_short_code, v_existing_total, v_existing_notify_token
      from orders where idempotency_key = p_idempotency_key;
    return query select v_existing_id, v_existing_short_code, v_existing_total, v_existing_notify_token;
    return;
  end;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select p.id, p.name, p.price_cents, c.size_label into v_product
      from products p join categories c on c.id = p.category_id
     where p.id = (v_item->>'product_id')::uuid and not p.archived;
    if v_product.id is null then
      raise exception 'product not found';
    end if;

    v_line_total := v_product.price_cents * greatest((v_item->>'quantity')::int, 1);

    insert into order_items (order_id, product_id, product_name, size_label, unit_price_cents, quantity, line_total_cents)
    values (v_order_id, v_product.id, v_product.name, v_product.size_label, v_product.price_cents,
            greatest((v_item->>'quantity')::int, 1), v_line_total)
    returning id into v_item_id;

    for v_addon in
      select a.id, a.name, a.price_cents
        from addons a
       where a.id in (select jsonb_array_elements_text(coalesce(v_item->'addon_ids', '[]'::jsonb))::uuid)
         and not a.archived
    loop
      insert into order_item_addons (order_item_id, addon_name, option_name, price_cents)
      values (v_item_id, v_addon.name, null, v_addon.price_cents);
      v_line_total := v_line_total + v_addon.price_cents * greatest((v_item->>'quantity')::int, 1);
    end loop;

    update order_items set line_total_cents = v_line_total where id = v_item_id;
    v_subtotal := v_subtotal + v_line_total;
  end loop;

  update orders set subtotal_cents = v_subtotal, total_cents = v_subtotal where id = v_order_id;

  return query select v_order_id, v_short_code, v_subtotal, v_notify_token;
end $$;

create or replace function public.staff_create_order(
  p_location_id uuid, p_source order_source, p_customer_mobile text, p_items jsonb,
  p_idempotency_key uuid default null
)
returns table(order_id uuid, short_code text, total_cents integer)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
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
  v_existing_id uuid;
  v_existing_short_code text;
  v_existing_total int;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null or not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;

  if p_idempotency_key is not null then
    select id, orders.short_code, orders.total_cents into v_existing_id, v_existing_short_code, v_existing_total
      from orders where idempotency_key = p_idempotency_key;
    if v_existing_id is not null then
      return query select v_existing_id, v_existing_short_code, v_existing_total;
      return;
    end if;
  end if;

  if p_source not in ('kiosk', 'staff') then
    raise exception 'invalid order source for this function';
  end if;
  if jsonb_array_length(p_items) = 0 then
    raise exception 'order is empty';
  end if;

  v_short_code := generate_short_code();

  begin
    insert into orders (
      short_code, location_id, source, fulfilment, status,
      accepted_at, accepted_by, entered_by, customer_mobile,
      subtotal_cents, total_cents, idempotency_key
    )
    values (
      v_short_code, p_location_id, p_source, 'counter', 'accepted',
      now(), v_staff_id,
      case when p_source = 'staff' then v_staff_id else null end,
      nullif(trim(coalesce(p_customer_mobile, '')), ''),
      0, 0, p_idempotency_key
    )
    returning id into v_order_id;
  exception when unique_violation then
    select id, orders.short_code, orders.total_cents into v_existing_id, v_existing_short_code, v_existing_total
      from orders where idempotency_key = p_idempotency_key;
    return query select v_existing_id, v_existing_short_code, v_existing_total;
    return;
  end;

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
$$;
