-- Task 8 scenario 6: cron can expire an accepted order in the same instant
-- staff is recording its payment. The payment is real money -- dropping it
-- would be worse than a late cron tick. Decision: a payment that lands on an
-- order that expired (and only expired -- not declined or voided, where a
-- human already said no) un-expires it, same as if the timeout had lost the
-- race. Still goes through advance_order_status, so this stays one
-- auditable transition, not a bypass.
create or replace function public.staff_record_payment(p_order_id uuid, p_method payment_method, p_reference text)
returns table(approved boolean, rejected_reason rejection_reason, order_moved boolean, already_paid boolean)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_staff_id uuid;
  v_order record;
  v_attempt int;
  v_used boolean;
  v_moved_paid boolean;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null or not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;
  if p_method not in ('cash', 'gcash_receipt') then
    raise exception 'invalid payment method for this function';
  end if;

  select id, total_cents into v_order from orders where id = p_order_id;
  if v_order.id is null then raise exception 'order not found'; end if;

  select coalesce(max(attempt), 0) + 1 into v_attempt from payments where order_id = p_order_id;

  if p_method = 'gcash_receipt' then
    select reference_already_used(p_reference) into v_used;
    if v_used then
      insert into payments (order_id, method, state, amount_cents, reference, attempt, rejected_reason, taken_by)
      values (p_order_id, 'gcash_receipt', 'rejected', v_order.total_cents, p_reference, v_attempt, 'reference_already_used', v_staff_id);
      return query select false, 'reference_already_used'::rejection_reason, null::boolean, null::boolean;
      return;
    end if;
  end if;

  begin
    insert into payments (order_id, method, state, amount_cents, reference, attempt, taken_by, approved_by)
    values (p_order_id, p_method, 'approved', v_order.total_cents,
            case when p_method = 'gcash_receipt' then p_reference else null end,
            v_attempt, v_staff_id, v_staff_id);
  exception when unique_violation then
    return query select true, null::rejection_reason, null::boolean, true;
    return;
  end;

  v_moved_paid := advance_order_status(p_order_id, 'accepted', 'paid') > 0;
  if not v_moved_paid then
    if (select status from orders where id = p_order_id) = 'expired' then
      v_moved_paid := advance_order_status(p_order_id, 'expired', 'paid') > 0;
    end if;
    if not v_moved_paid then
      return query select true, null::rejection_reason, false, false;
      return;
    end if;
  end if;

  return query select true, null::rejection_reason,
                      advance_order_status(p_order_id, 'paid', 'preparing') > 0,
                      false;
end;
$$;
