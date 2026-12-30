-- Task 8 failure-path testing: a broken bot token or a Telegram API error
-- left no trace anywhere a human looks -- the order was fine (placed and
-- queued), but staff had no way to know the group chat never got pinged.
alter table orders add column telegram_notify_failed_at timestamptz;

create or replace function public_mark_telegram_notify_failed(p_order_id uuid)
returns void
language sql
security definer
set search_path to 'public', 'pg_temp'
as $$
  update orders set telegram_notify_failed_at = now() where id = p_order_id;
$$;
