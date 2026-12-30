-- AUDIT-11: QueueBoard.tsx subscribes to postgres_changes on `payments`
-- (channel 'payments-queue') to show a submitted GCash receipt live -- the
-- whole point being staff don't have to refresh to see a customer has paid.
-- Only `orders` was ever added to the supabase_realtime publication
-- (0003_realtime.sql), so that subscription has been a silent no-op since
-- it was written: a submitted receipt never pushed to an open queue screen,
-- only ever appearing on the next manual page load.
alter publication supabase_realtime add table payments;
