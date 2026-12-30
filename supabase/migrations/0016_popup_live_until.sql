-- Task 9: a popup past its live_until must stop taking orders on its own,
-- no admin switch required. location_is_open previously only checked the
-- opening_hours window — never active or live_until, so a popup would keep
-- accepting orders forever once set up.
create or replace function location_is_open(p_location uuid)
returns boolean
language sql stable set search_path = public, pg_temp as $$
  select exists (
    select 1 from locations l
    join opening_hours h on h.location_id = l.id
     where l.id = p_location
       and l.active
       and (l.live_until is null or l.live_until > now())
       and h.day_of_week = extract(dow from (now() at time zone 'Asia/Manila'))::int
       and (now() at time zone 'Asia/Manila')::time
             between h.online_open and h.online_close
  );
$$;
