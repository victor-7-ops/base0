-- AUDIT-4 M-2: single-use, atomic — the notify route can't update orders
-- directly (anon has no update policy on orders), and this also closes the
-- race where two calls for the same order both see a matching token.
CREATE OR REPLACE FUNCTION public.public_consume_notify_token(p_order_id uuid, p_token uuid)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  update orders set notify_token = null
   where id = p_order_id and notify_token = p_token
  returning true;
$function$;

revoke all on function public_consume_notify_token(uuid, uuid) from public, authenticated;
grant execute on function public_consume_notify_token(uuid, uuid) to anon;
