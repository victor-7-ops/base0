-- Same race, same decision, the GCash-receipt approval path.
create or replace function public.staff_approve_receipt(p_payment_id uuid)
returns table(order_moved boolean, already_paid boolean)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_staff_id uuid;
  v_order_id uuid;
  v_moved_paid boolean;
begin
  select id into v_staff_id from staff where auth_user_id = auth.uid();
  if v_staff_id is null or not is_staff_at_least('barista') then
    raise exception 'not signed in as staff';
  end if;

  select order_id into v_order_id from payments where id = p_payment_id and state = 'pending';
  if v_order_id is null then
    raise exception 'no pending receipt found';
  end if;

  begin
    update payments set state = 'approved', approved_by = v_staff_id
     where id = p_payment_id and state = 'pending';
  exception when unique_violation then
    return query select false, true;
    return;
  end;

  v_moved_paid := advance_order_status(v_order_id, 'accepted', 'paid') > 0;
  if not v_moved_paid then
    if (select status from orders where id = v_order_id) = 'expired' then
      v_moved_paid := advance_order_status(v_order_id, 'expired', 'paid') > 0;
    end if;
    if not v_moved_paid then
      return query select false, false;
      return;
    end if;
  end if;

  return query select advance_order_status(v_order_id, 'paid', 'preparing') > 0, false;
end;
$$;
