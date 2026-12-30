-- AUDIT-6 finding 4: loyalty_standing() is plain SQL (invoker rights) and
-- reads store_settings.loyalty_orders_needed, which only manager+ can SELECT
-- (settings_manager policy). A barista calling this -- the Loyalty screen's
-- actual daily user -- always gets needed=null, so free_due computes as
-- null, which the client renders as false. The "FREE DUE" trigger the whole
-- screen exists for never fired for the role that uses the screen.
--
-- Fix: SECURITY DEFINER, since this only returns an aggregate count and one
-- settings number, not the settings row itself. Also revoke from anon --
-- nothing customer-facing calls it, and it lets anyone probe any mobile
-- number's order count.
CREATE OR REPLACE FUNCTION public.loyalty_standing(p_mobile text)
 RETURNS TABLE(stamps integer, needed integer, free_due boolean)
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select count(*)::int,
         (select loyalty_orders_needed from store_settings where id),
         count(*)::int > 0
           and count(*)::int % (select loyalty_orders_needed from store_settings where id) = 0
    from loyalty_stamps
   where mobile = p_mobile
$function$;

revoke all on function loyalty_standing(text) from public, anon;
grant execute on function loyalty_standing(text) to authenticated;
