-- AUDIT-13 finding 1: availability_staff_write had no with_check, so
-- sold_out_by could be attributed to any staff id, not just whoever actually
-- toggled it. Constrain it to null or the real signed-in staff member.
drop policy availability_staff_write on location_products;
create policy availability_staff_write on location_products
  for update
  using (is_staff_at_least('barista'))
  with check (
    is_staff_at_least('barista')
    and (sold_out_by is null or sold_out_by = (select id from staff where auth_user_id = auth.uid()))
  );
