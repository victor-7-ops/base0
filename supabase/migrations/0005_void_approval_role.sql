-- Task 6: voiding a paid order needs the owner (CLAUDE.md rule 7).
--
-- The existing paid_void_needs_approval CHECK (0001) only requires
-- void_approved_by to be non-null. A CHECK constraint can't reference another
-- table, so it never verified that staff member is actually an owner — a
-- barista could void a paid order by setting void_approved_by to their own
-- id. Flagging this: the real guard needs a trigger, since Postgres CHECK
-- constraints can't subquery.
create or replace function enforce_void_approver_is_owner()
returns trigger language plpgsql as $$
begin
  if new.void_reason is not null and new.paid_at is not null then
    if not exists (
      select 1 from staff
       where id = new.void_approved_by
         and role = 'owner'
    ) then
      raise exception 'voiding a paid order needs an owner as void_approved_by';
    end if;
  end if;
  return new;
end;
$$;

create trigger orders_void_approver_is_owner
  before insert or update on orders
  for each row execute function enforce_void_approver_is_owner();
