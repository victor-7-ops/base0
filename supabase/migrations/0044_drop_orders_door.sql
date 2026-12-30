-- Phase 5 Task 3c: orders_door was hardcoded to 0 on every close -- there is
-- no second kiosk device anywhere in the schema (order_source has one
-- 'kiosk' value, no per-device identity), so there was nothing real to
-- populate it with. Dropping it rather than pretending a split exists.
alter table day_closes drop column orders_door;
