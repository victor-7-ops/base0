-- Task 6: Telegram notify. Add items to the customer's order lookup (so the
-- notify route can build the message without a broader anon read on
-- order_items), and a narrow write-back for the posted message id.
-- OUT list gains `items`, so CREATE OR REPLACE alone won't do it -- drop first.
drop function if exists public_get_order(uuid);

create or replace function public_get_order(p_order_id uuid)
returns table(
  short_code text, status order_status, customer_name text, total_cents int,
  pickup_slot_start timestamptz, declined_reason text,
  gcash_account_name text, gcash_account_number text, gcash_qr_url text,
  payment_state payment_state, payment_rejected_reason rejection_reason, payment_rejected_note text,
  pay_window_minutes int, items jsonb
)
language sql stable security definer set search_path = public, pg_temp as $$
  select o.short_code, o.status, o.customer_name, o.total_cents, o.pickup_slot_start, o.declined_reason,
         s.gcash_account_name, s.gcash_account_number, s.gcash_qr_url,
         p.state, p.rejected_reason, p.rejected_note,
         s.pay_window_minutes,
         coalesce((
           select jsonb_agg(jsonb_build_object('name', oi.product_name, 'quantity', oi.quantity))
             from order_items oi where oi.order_id = o.id
         ), '[]'::jsonb) as items
    from orders o
    cross join store_settings s
    left join lateral (
      select * from payments where order_id = o.id order by created_at desc limit 1
    ) p on true
   where o.id = p_order_id;
$$;

-- Only web orders notify (task 6), only the notify route calls this, and
-- only to attach the message id it just got back from Telegram.
create or replace function public_set_telegram_message_id(p_order_id uuid, p_message_id bigint)
returns void language sql security definer set search_path = public, pg_temp as $$
  update orders set telegram_message_id = p_message_id
   where id = p_order_id and source = 'web';
$$;

revoke execute on function public_set_telegram_message_id(uuid, bigint) from public;
grant execute on function public_set_telegram_message_id(uuid, bigint) to anon, authenticated;
