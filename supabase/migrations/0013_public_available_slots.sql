-- Task 2: checkout needs today's pickup slots with how full each is, without
-- a broad anon SELECT on orders (which would leak every customer's order).
create or replace function public_available_slots(p_location_id uuid)
returns table(slot timestamptz, capacity int, booked int)
language sql stable security definer set search_path = public, pg_temp as $$
  with today as (
    select (now() at time zone 'Asia/Manila')::date as d,
           extract(dow from (now() at time zone 'Asia/Manila'))::int as dow
  ),
  hours as (
    select h.online_open, h.online_close from opening_hours h, today
     where h.location_id = p_location_id and h.day_of_week = today.dow
       and h.online_open is not null and h.online_close is not null
  ),
  loc as (select slot_minutes from locations where id = p_location_id),
  band as (
    select drinks_per_slot from capacity_bands
     where location_id = p_location_id limit 1
  ),
  slots as (
    select timezone('Asia/Manila', s) as slot_start
      from today, hours, loc,
           generate_series(today.d + hours.online_open, today.d + hours.online_close,
                            make_interval(mins => loc.slot_minutes)) as s
  )
  select
    slot_start as slot,
    coalesce((select drinks_per_slot from band), 8) as capacity,
    coalesce((
      select sum(oi.quantity)::int from orders o join order_items oi on oi.order_id = o.id
       where o.pickup_slot_start = slots.slot_start
         and o.status not in ('declined', 'expired', 'voided')
    ), 0) as booked
  from slots;
$$;
