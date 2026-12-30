# VERIFY-PHASE-3

Task 8 of BUILD-PHASE-3.md. All checks ran against the cloud project
(`bcshegvplnemjzcejwxt`) using throwaway test rows, deleted after each check.
`orders`/`payments`/`loyalty_stamps` are back to 0 rows.

## 1. C-1 exploit re-run

No deployment exists yet, so this ran against the local dev server instead of
"the deployed site" as the task says — only gap in this verification.

- POST with no `x-telegram-bot-api-secret-token` header → `401`.
- POST with a wrong header value → `401`.
- `approve:<id>` on an order with no pending payment → no payment row
  inserted, `orders.status` unchanged, `payments` count for that order `0`.
- A real `accept` tap with the correct header → order moved `placed`→`accepted`.

## 2. Web order, full cycle

checkout → `public_submit_receipt` → Telegram approve → ready → collected.

- Final status: `collected`.
- Payment rows: 1 (not 2 — H-1's unique index held).
- Loyalty stamps: 1 (not 0, not 2 — H-3/H-4's trigger held).
- `payments.method` was `gcash_receipt`, not `online` (C-2/D-1 held).

## 3. Kiosk order, full cycle

kiosk → cash tap in the queue (browser UI, signed in as `barista@base0.test`).

- Final status: `preparing`.
- Payment rows: 1.
- Loyalty stamps: 1, created only once cash was taken — not at kiosk send
  (confirmed 0 stamps while status was still `accepted`).

## 4. Void a paid order

Voided the kiosk order above as `owner@base0.test`.

- `orders.status` → `voided`.
- Loyalty stamps for that order: 0 (D-3 held — the stamp given at payment
  was removed on void).

## 5. Day-close arithmetic

Payments across both test orders at the point of voiding:
- `cash` approved: ₱70.00 (the now-voided kiosk order)
- `gcash_receipt` approved: ₱70.00 (the web order)
- `voided` state sum: −₱70.00 (the reversal row `void.ts` inserts)

`dayTotalCents = cashRecorded + gcashRecorded - voidedCents`
`= 7000 + 7000 - (-(-7000)) = 7000 + 7000 - 7000 = ₱70.00`

Matches hand arithmetic: the only money that actually stuck was the web
order's ₱70. The voided kiosk cash cancels itself out.

## 6. Advisors re-run

- Security: same findings as before this phase (intentional anon/authenticated
  RPC exposure on the `public_*` functions, plus the still-pending leaked
  password toggle, which needs the dashboard — no API for it). One new line
  for `public_consume_notify_token`, which is the same intentional category.
  Nothing new or unexpected.
- Performance: same pre-existing lints as AUDIT-2/AUDIT-3 (unindexed FKs on
  audit columns, two RLS initplan warnings, unused indexes, overlapping
  permissive SELECT policies). Nothing new from this phase's migrations.

## Not covered by this phase

Per BUILD-PHASE-3.md: `OrderStatus.tsx`, delivery, events, and the pop-up
location screens were not in AUDIT-4's scope and are not verified here.
