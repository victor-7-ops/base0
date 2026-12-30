-- anon lacked EXECUTE on is_staff_at_least, breaking every public-read RLS
-- policy on a table that also carries a manager-write ALL policy using it
-- (Postgres must evaluate both permissive policies' USING clauses to OR
-- them, so anon hit "permission denied for function" instead of false).
-- Blast radius: products, categories, location_products, opening_hours,
-- locations, capacity_bands -- the entire public /menu flow.
-- Safe to grant: SECURITY DEFINER, reads only the caller's own staff row
-- keyed off auth.uid(), returns false with no session. See GAP-REGISTER.md.
grant execute on function is_staff_at_least(staff_role) to anon;
