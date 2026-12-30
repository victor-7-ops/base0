# SECURITY DEFINER function coverage — Phase 6 Task 8

Every `SECURITY DEFINER` function in `public`, 2026-12-30. All 29 now have
automated coverage.

| Function | Covered by |
|---|---|
| `advance_order_status` | transitively, every order-flow test |
| `deduct_stock_for_order` | stock tests (addon deduct/return, negative) |
| `expire_unpaid_orders` | expire test (0-cent void payment on timeout) |
| `is_staff_at_least` | transitively, every RLS-gated test |
| `loyalty_stamp_on_paid` | loyalty accrual + L3 (no-stamp-on-free) tests |
| `loyalty_standing` | loyalty accrual + redemption tests |
| `order_stock_usage` | stock tests |
| `public_available_slots` | web order plumbing test |
| `public_consume_notify_token` | web order plumbing test (one-time use) |
| `public_get_order` | web order plumbing test |
| `public_mark_telegram_notify_failed` | web order plumbing test |
| `public_place_order` | capacity test, web order plumbing test |
| `public_set_telegram_message_id` | web order plumbing test |
| `public_submit_receipt` | receipt flow tests |
| `reset_daily_availability` | day-close sold-out-reset test |
| `staff_approve_receipt` | receipt flow test (submit + approve) |
| `staff_close_day` | day-close arithmetic test + sold-out-reset test |
| `staff_count_stock` | inventory test |
| `staff_create_order` | every staff-order test |
| `staff_log_waste` | inventory test |
| `staff_receive_stock` | inventory test |
| `staff_record_payment` | every payment test |
| `staff_redeem_loyalty` | loyalty redemption + L3 tests |
| `staff_reject_receipt` | receipt flow test (submit + reject) |
| `staff_void_order` | void tests (unpaid, paid-rejected, arithmetic, free-order, stock-return) |
| `stakeholder_day_closes` | stakeholder reports smoke test |
| `stakeholder_sales_summary` | stakeholder reports smoke test |
| `trg_deduct_stock_on_paid` | transitively, stock tests |
| `trg_reset_availability_on_close` | day-close sold-out-reset test |

29 of 29 covered, 20 tests, 0 fail. The plumbing/reporting/inventory tests
added in this follow-up pass are smoke tests confirming each function runs
and does what its one job is (deduct, add, flip a flag, return a row shape)
— they don't re-prove arithmetic the money tests already cover in depth.
