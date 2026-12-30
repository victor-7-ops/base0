-- Task 3: accept-then-pay. Customer looks up their order by its unguessable
-- uuid (held from checkout) — no broad SELECT policy on orders needed.
create or replace function public_get_order(p_order_id uuid)
returns table(
  short_code text, status order_status, customer_name text, total_cents int,
  pickup_slot_start timestamptz, declined_reason text,
  gcash_account_name text, gcash_account_number text, gcash_qr_url text,
  payment_state payment_state, payment_rejected_reason rejection_reason, payment_rejected_note text,
  pay_window_minutes int
)
language sql stable security definer set search_path = public, pg_temp as $$
  select o.short_code, o.status, o.customer_name, o.total_cents, o.pickup_slot_start, o.declined_reason,
         s.gcash_account_name, s.gcash_account_number, s.gcash_qr_url,
         p.state, p.rejected_reason, p.rejected_note,
         s.pay_window_minutes
    from orders o
    cross join store_settings s
    left join lateral (
      select * from payments where order_id = o.id order by created_at desc limit 1
    ) p on true
   where o.id = p_order_id;
$$;

-- receipts: customer uploads are write-only from their side (no listing/
-- reading someone else's receipt); staff can view to verify payment.
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false)
on conflict (id) do nothing;

create policy receipts_anon_insert on storage.objects for insert
  with check (bucket_id = 'receipts');

create policy receipts_staff_read on storage.objects for select
  using (bucket_id = 'receipts' and is_staff_at_least('barista'));

-- Customer submits a GCash receipt for an order staff already accepted.
-- Amount is the order's total, never taken from the client (rule 2's
-- intent extended to payments: the customer picks a reference, not a price).
create or replace function public_submit_receipt(
  p_order_id uuid, p_reference text, p_receipt_url text
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_order record;
begin
  select id, status, total_cents into v_order from orders where id = p_order_id;
  if v_order.id is null then
    raise exception 'order not found';
  end if;
  if v_order.status <> 'accepted' then
    raise exception 'this order is not waiting on payment';
  end if;
  if reference_already_used(p_reference) then
    raise exception 'that GCash reference has already been used';
  end if;

  insert into payments (order_id, method, state, amount_cents, reference, receipt_url)
  values (p_order_id, 'online', 'pending', v_order.total_cents, p_reference, p_receipt_url);
end $$;

revoke execute on function public_get_order(uuid) from public;
grant execute on function public_get_order(uuid) to anon, authenticated;
revoke execute on function public_submit_receipt(uuid, text, text) from public;
grant execute on function public_submit_receipt(uuid, text, text) to anon, authenticated;
