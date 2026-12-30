-- 0043's `create or replace` with a new parameter added a second overload
-- instead of replacing the original -- PostgREST then couldn't pick between
-- the 5-arg and 6-arg versions. Drop the old signatures explicitly.
drop function public.public_place_order(uuid, text, text, timestamptz, jsonb);
drop function public.staff_create_order(uuid, order_source, text, jsonb);
