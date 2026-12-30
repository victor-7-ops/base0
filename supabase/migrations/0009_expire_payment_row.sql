-- expire_unpaid_orders (0001) only flipped status — no payment row, breaking
-- rule 6 (every order gets one, so the day reconciles). An expired order
-- never took money, same as an unpaid void: a 0-amount row, state 'voided'
-- (not 'rejected' — nothing was submitted to reject, it just timed out).
create or replace function expire_unpaid_orders()
returns int language plpgsql security definer as $$
declare
  n int;
  mins int;
begin
  select pay_window_minutes into mins from store_settings where id;

  with expired as (
    update orders
       set status = 'expired'
     where status = 'accepted'
       and accepted_at < now() - make_interval(mins => coalesce(mins, 30))
    returning id
  )
  insert into payments (order_id, method, state, amount_cents)
  select id, 'cash', 'voided', 0 from expired;

  get diagnostics n = row_count;
  return n;
end $$;
