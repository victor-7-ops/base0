-- 0012's first live apply omitted generate_short_code() from the insert —
-- orders.short_code has no column default, so the very first real customer
-- order would have failed NOT NULL. Caught and fixed before anyone hit it.
-- The 0012 file in this repo already reflects the fix; this migration name
-- exists only because that's what was actually applied to the cloud project,
-- and this file keeps the two in sync.
select 1; -- no-op: see 0012_public_place_order.sql for the corrected function.
