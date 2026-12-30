-- Task 2: the app needs to look up "who am I" (role, display name) for the
-- signed-in user to render anything. staff_owner (0001) only lets an owner
-- read the staff table, so a barista or manager couldn't read their own row.
-- Added, not edited into 0001, because it wasn't needed until this task.
create policy staff_self_read on staff
  for select using (auth_user_id = auth.uid());
