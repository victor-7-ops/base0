-- Phase 6 L3, decided: stamps represent purchases, not free drinks. A
-- redeemed loyalty-free order must not earn a stamp toward the next one.
create or replace function public.loyalty_stamp_on_paid()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
begin
  if new.status = 'paid' and old.status is distinct from 'paid'
     and new.customer_mobile is not null
     and length(trim(new.customer_mobile)) > 0
     and not new.is_loyalty_free
  then
    insert into loyalty_stamps (mobile, order_id)
    values (trim(new.customer_mobile), new.id)
    on conflict (order_id) do nothing;
  end if;

  if new.status = 'voided' and old.status is distinct from 'voided' then
    delete from loyalty_stamps where order_id = new.id;
  end if;

  return new;
end;
$function$;
