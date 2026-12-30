-- 0018_audit_4_fixes.sql
-- Remediation for AUDIT-4 findings H-1, H-2, H-3, H-4, M-1, L-1.
--
-- Reviewed and applied to the cloud project (loyalty_stamps.order_id was
-- confirmed unique before relying on `on conflict (order_id)`).
--
-- Assumes decision D-1 = (a): customer receipts reconcile as 'gcash_receipt',
-- with 'online' reserved for a future payment gateway. If you choose (b)
-- instead, drop the public_submit_receipt change below and fix the day close
-- in TypeScript instead.
--
-- Assumes decision D-2 = one approved payment per order (no split payments).
-- Assumes decision D-3 = loyalty stamp earned on payment, removed on void.
--
-- C-1 (webhook auth) and C-2 (day-close sums) are code changes, not SQL.
-- They are listed in AUDIT-4.md and must be done in the app.

begin;

-- ---------------------------------------------------------------------------
-- H-1: one approved payment per order.
-- Empty table today, so no dedup step is needed. If this is ever applied to a
-- populated database, resolve duplicates first — the index will fail otherwise.
-- ---------------------------------------------------------------------------
create unique index if not exists payments_one_approved_per_order
  on payments (order_id)
  where state = 'approved';

comment on index payments_one_approved_per_order is
  'AUDIT-4 H-1: two staff on two devices could each record a payment for the '
  'same order, double-counting it at day close. Application code must treat '
  '23505 on this index as "already paid", not as an error.';

-- ---------------------------------------------------------------------------
-- H-2: one pending receipt per order, so the Telegram webhook's
-- .maybeSingle() lookup cannot break on a double submit.
-- ---------------------------------------------------------------------------
create unique index if not exists payments_one_pending_per_order
  on payments (order_id)
  where state = 'pending';

comment on index payments_one_pending_per_order is
  'AUDIT-4 H-2: a customer tapping submit twice created two pending rows, '
  'which made the Telegram approve button error with PGRST116.';

-- ---------------------------------------------------------------------------
-- H-3 + H-4: loyalty stamps earned on payment, from both order paths.
--
-- Replaces the client-side insert in KioskApp.tsx:190 (remove that line) and
-- covers web orders, which never earned a stamp at all.
--
-- loyalty_stamps.order_id is unique, so the insert is idempotent.
-- ---------------------------------------------------------------------------
create or replace function loyalty_stamp_on_paid()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid'
     and new.customer_mobile is not null
     and length(trim(new.customer_mobile)) > 0
  then
    insert into loyalty_stamps (mobile, order_id)
    values (trim(new.customer_mobile), new.id)
    on conflict (order_id) do nothing;
  end if;

  -- D-3: a paid order that is later voided gives the stamp back.
  if new.status = 'voided' and old.status is distinct from 'voided' then
    delete from loyalty_stamps where order_id = new.id;
  end if;

  return new;
end;
$$;

drop trigger if exists orders_loyalty_stamp_on_paid on orders;
create trigger orders_loyalty_stamp_on_paid
  after update of status on orders
  for each row
  execute function loyalty_stamp_on_paid();

revoke all on function loyalty_stamp_on_paid() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- L-1: public_set_telegram_message_id should not be callable by anon.
-- Confirm nothing in the browser calls it before applying this — notify-order
-- runs server-side, so it should be unaffected.
-- ---------------------------------------------------------------------------
revoke execute on function public_set_telegram_message_id(uuid, bigint) from anon;

commit;

-- ---------------------------------------------------------------------------
-- M-1 and the public_submit_receipt method change are deliberately NOT in this
-- file. Both require editing the body of an existing SECURITY DEFINER function,
-- and the current definitions should be pulled with pg_get_functiondef and
-- edited in place rather than guessed at from here. The changes needed:
--
--   public_place_order
--     - reject p_pickup_slot outside the location's open window
--     - count orders already in the pickup band and raise when the insert
--       would exceed capacity_bands.capacity
--     - cap quantity at 20 per line and 30 lines per order
--
--   public_submit_receipt
--     - insert with method 'gcash_receipt' instead of 'online' (decision D-1)
--     - raise a clear error when a pending receipt already exists, so the
--       customer sees "already submitted" rather than a constraint violation
-- ---------------------------------------------------------------------------
