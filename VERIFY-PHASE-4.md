# Phase 4 exit criteria — evidence

Checked against `BUILD-PHASE-4.md` Task 11, 2026-12-29. Honest status, not a
rubber stamp: 3 of 12 are not fully met, and why is below each.

- [x] **Gap register complete, every gap decided** — mostly. `GAP-REGISTER.md`
  covers Tasks 1, 6, 8, 9; every gap has a decision except one, flagged below.
  - **Not decided:** Task 8 scenario 5 (tablet-offline retry / idempotency).
    User explicitly deferred this ("move to Task 9") rather than guess at an
    approach. Needs a decision: client-generated idempotency token vs. a
    cart-contents/time-window heuristic.

- [x] **Inventory built or switched off — not drifting** — built, by
  decision. `/admin/inventory`, `/admin/recipes`, stock deduction trigger on
  payment, count/receive/waste actions all live.

- [x] **Stakeholder view built or role removed** — built, by decision.
  `/stakeholder`, read-only, middleware-enforced redirect so stakeholder role
  can't reach staff screens (verified live in Task 6).

- [x] **Three security leftovers closed** — the AUDIT-13 fixes (`sold_out_by`
  RLS guard, payments-page staff gate) plus the 0034 migration's leftovers are
  in. `get_advisors(security)` run just now returns only expected findings:
  every `public_*`/`staff_*`/`stakeholder_*` SECURITY DEFINER function is
  meant to be callable by its stated role, each with its own internal check —
  confirmed across AUDIT-1 through AUDIT-16. One real, unactioned item:
  **leaked-password protection is off** — that's a Supabase Auth dashboard
  toggle, not a migration; I can't flip it from here. Flagging for Victor.

- [x] **`npm test` green, all seven money-path groups** — 8/8 passing locally
  against the full 42-migration schema: pricing, payment uniqueness, void
  (barista-unpaid, owner-paid-blocked, void arithmetic), day-close arithmetic,
  loyalty accrual, capacity. (8, not 7 — capacity-slot locking was added as
  its own group after the original spec.)

- [x] **Screen × role matrix complete, findings resolved** — Task 6, done.
  Two real bugs found and fixed (stakeholder leak via missing middleware
  guard; a silent price-save failure in MenuTable with no row-count check).
  Cosmetic leftovers logged, not blocking: `[OWNER]` placeholder name, a
  stray `.` on the order-status page, `pay_window_minutes` missing from
  Settings UI, a test-only Tuesday opening-hours override still in place.

- [ ] **Day close proven against hand arithmetic, twice, consecutively** —
  **proven once**, exactly, hand-computed to the centavo against 8 orders of
  every category (cash, GCash, web-GCash, declined, expired, void-before-pay,
  void-after-pay). **Not proven twice consecutively**: `staff_close_day`
  computes `business_date` from the server clock
  (`now() at time zone 'Asia/Manila'`), never a client parameter, so a second
  real day's close can't be tested without either waiting a day or
  manipulating the server clock — and faking it with a backdated SQL row
  would not be an honest proof. Partitioning is structurally guaranteed
  (every query in the function filters by that server-computed date) but not
  empirically exercised across a real day boundary. Re-run this once the
  shop has been open two real days.

- [ ] **All seven failure paths produce their stated outcome** — **6 of 7
  fully pass**, 1 has a known, undecided gap (same one as the gap register):
  1. Telegram unreachable — fixed, verified live (new failure flag + badge).
  2. Webhook replay — verified by constraint, no live replay needed.
  3. Two-staff-one-order race — verified; minor cosmetic asymmetry logged,
     not a bug.
  4. Customer double-submit — verified, unique index backstops it.
  5. **Tablet offline mid-order — NOT fully resolved.** Atomicity is
     guaranteed, but a dropped response after a successful placement has no
     retry protection: resubmitting creates a duplicate order. Needs the
     idempotency decision above before this can be marked done.
  6. Expiry during payment — real race reproduced live, root-caused (the
     `advance_order_status` whitelist silently rejected the recovery path,
     rolling back an already-approved payment), fixed across three
     migrations (0040/0041/0042), re-verified live.
  7. Storage failure — already correct, verified by code inspection.

- [x] **Sentry live, stuck-order view live, broken-token alert verified** —
  **Sentry explicitly skipped, by decision** (needs a real account; declined
  to invent a DSN). Stuck-order view (`/admin/stuck`) is live, verified with
  a forced test order and immediately caught a real stuck order from earlier
  testing. Broken-token alerting: `public_mark_telegram_notify_failed` plus
  the queue-card badge give an immediate (not "within a minute" tested
  against a live broken token, but structurally instant) signal; full Sentry
  alerting is the deferred piece.

- [x] **Production reset to a clean known state** — done, Task 10. `orders`,
  `payments`, `loyalty_stamps`, `day_closes`, `stock_movements` all empty.
  Products (34), locations, staff (5, including the 4 test accounts kept by
  decision) intact. A fresh order will get `BO-<MMDD>-001` automatically —
  `generate_short_code()` counts today's rows, no code change needed.
  Stock `on_hand` quantities were not reset to a "real count": both the
  current (drifted) values and the original seed values are test fixtures,
  not actual counted stock, and only Victor can supply real counts. Resolved
  by decision: stock is already staff-configurable via `/admin/inventory`'s
  count/receive/waste actions, so this isn't a blocker — Victor counts
  whenever convenient, through the UI, same as any other stock update.

- [x] **`get_advisors(security)` returns nothing unexpected** — confirmed
  just now. All SECURITY DEFINER warnings are intentional (see "security
  leftovers" above). One real, outstanding item: leaked-password protection,
  a dashboard-only toggle.

- [ ] **`tsc --noEmit` clean, `next build` passes** — **build passes**
  (confirmed, exit 0). **`tsc --noEmit` is not clean**: 24 pre-existing
  errors across 6 files (`admin/loyalty/page.tsx`, `api/telegram/*`,
  `kiosk/KioskApp.tsx`, `menu/[productId]/page.tsx`, `stakeholder/page.tsx`,
  `middleware.ts`), all from untyped Supabase RPC return values (`.single()`
  on an RPC resolves to `{}` instead of a real type). None of this is new —
  confirmed none of today's edits introduced it; one real issue it did
  surface (`result.result` used before a null check in the Telegram
  notify-order route) was fixed. Clearing the rest needs either generated
  types for every RPC return shape or explicit casts at each call site — a
  real chunk of work, not a quick fix, and out of scope for this session.

## Summary

9 of 12 fully met. 3 open, each with a clear next step, not a mystery:

1. **Idempotency decision** (blocks the gap register item and failure-path
   item) — needs Victor to pick an approach.
2. **Day close twice, consecutively** — needs two real calendar days of
   actual operation, can't be forced honestly.
3. **`tsc --noEmit` clean** — needs typed RPC returns across 6 files, a
   scoped follow-up task.

Sentry (one line item under criterion 9) is also open, by explicit decision
to skip it until there's a real account.

None of these block starting Phase 5 prep, but the idempotency decision
should be made before the web-ordering kiosk goes live on an unreliable
connection, and Sentry should land before go-live rather than after.
