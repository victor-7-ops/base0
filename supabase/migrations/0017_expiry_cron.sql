-- Task 10: expiry must not depend on a staff member having the queue page
-- open. Customers wait on a payment window now, so run it on a schedule.
create extension if not exists pg_cron with schema extensions;

select cron.schedule(
  'expire-unpaid-orders',
  '*/5 * * * *',
  $$select expire_unpaid_orders();$$
);
