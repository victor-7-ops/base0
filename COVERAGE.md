# SECURITY DEFINER function coverage — Phase 6 Task 8

Every `SECURITY DEFINER` function in `public`, 2026-12-30, and whether a test
calls it (directly or by triggering it transitively, e.g. a trigger function
fired by a status change).

Part 3's explicitly-named gaps (`staff_redeem_loyalty`, `loyalty_standing`,
`staff_void_order`'s stock-return branch, `deduct_stock_for_order`'s
addon/negative cases, `staff_close_day`'s loyalty-free interaction) are all
now covered — that was the Task 1-6 test-writing work itself.

| Function | Covered by |
|---|---|
| `advance_order_status` | transitively, every order-flow test |
| `deduct_stock_for_order` | stock tests (addon deduct/return, negative) |
| `expire_unpaid_orders` | **none** |
| `is_staff_at_least` | transitively, every RLS-gated test |
| `loyalty_stamp_on_paid` | loyalty accrual + L3 (no-stamp-on-free) tests |
| `loyalty_standing` | loyalty accrual + redemption tests |
| `order_stock_usage` | stock tests |
| `public_available_slots` | **none** |
| `public_consume_notify_token` | **none** |
| `public_get_order` | **none** |
| `public_mark_telegram_notify_failed` | **none** |
| `public_place_order` | capacity test |
| `public_set_telegram_message_id` | **none** |
| `public_submit_receipt` | **none** |
| `reset_daily_availability` | **none** |
| `staff_approve_receipt` | **none** |
| `staff_close_day` | day-close arithmetic test |
| `staff_count_stock` | **none** |
| `staff_create_order` | every staff-order test |
| `staff_log_waste` | **none** |
| `staff_receive_stock` | **none** |
| `staff_record_payment` | every payment test |
| `staff_redeem_loyalty` | loyalty redemption + L3 tests |
| `staff_reject_receipt` | **none** |
| `staff_void_order` | void tests (unpaid, paid-rejected, arithmetic, free-order, stock-return) |
| `stakeholder_day_closes` | **none** |
| `stakeholder_sales_summary` | **none** |
| `trg_deduct_stock_on_paid` | transitively, stock tests |
| `trg_reset_availability_on_close` | **none** |

16 of 29 have no automated coverage. None of them are money paths (the
Telegram-notify, receipt-approval, inventory-receive/waste, availability-reset
and stakeholder-read functions) — real gaps, but lower stakes than what Phase
6 Tasks 1-6 fixed, and out of this task's named scope. Worth a follow-up pass
before stage 2 (web ordering), since `public_submit_receipt` and the receipt
approve/reject pair sit directly on the GCash payment path.
