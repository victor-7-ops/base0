-- Task 9: a price change needs a row in audit_log with a name against it
-- (BUILD-PHASE-1.md). 0001 gave audit_log only audit_owner_read (select,
-- owner-only) — RLS defaults to deny, so no app code could ever insert an
-- audit row for a manager's own price change; only advance_order_status's
-- own inserts work, because that function runs security definer and
-- bypasses RLS entirely. Flagging, not editing 0001 quietly.
--
-- A manager may log an action, but only as themselves — staff_id must match
-- their own row, so nobody can forge an entry under another name.
create policy audit_manager_insert on audit_log
  for insert
  with check (
    is_staff_at_least('manager')
    and staff_id = (select id from staff where auth_user_id = auth.uid())
  );
