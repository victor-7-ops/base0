-- Task 0 follow-up. Postgres grants EXECUTE to the PUBLIC pseudo-role by
-- default at function creation; anon and authenticated inherit it through
-- PUBLIC membership. 0010's "revoke ... from anon" alone did nothing —
-- confirmed via has_function_privilege() showing anon still executable
-- after that migration. Revoking from PUBLIC directly is what actually
-- closes it; re-grant to authenticated only where staff still need it.
revoke execute on function advance_order_status(uuid, order_status, order_status, uuid) from public;
revoke execute on function deduct_stock_for_order(uuid) from public;
revoke execute on function expire_unpaid_orders() from public;
revoke execute on function reset_daily_availability() from public;
revoke execute on function trg_deduct_stock_on_paid() from public;
revoke execute on function trg_reset_availability_on_close() from public;

grant execute on function advance_order_status(uuid, order_status, order_status, uuid) to authenticated;
grant execute on function expire_unpaid_orders() to authenticated;
