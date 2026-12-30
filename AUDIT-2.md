# Audit — end of Phase 2 (2026-12-28)

Full pass: Supabase advisors, migration-history vs. cloud, RLS coverage on
every table, storage bucket policies, and every page in the app loaded live
against the cloud project with console checked.

## Real problem found and fixed

**Repo migration history didn't match the cloud project.** Five migrations
had been applied directly via `apply_migration` during this session's work
but never written to `supabase/migrations/` as files:
`0010_lock_rpc_surface`, `0011_revoke_public_grants`, `0012b_fix_short_code`,
`0016_popup_live_until`, `0017_expiry_cron`. A fresh clone or a local Docker
stack rebuilt from this repo would have been missing the RPC lockdown, the
popup `live_until` fix, and the expiry cron entirely — a quiet, serious gap.
Fixed: all five are now committed migration files reconstructing exactly
what's live.

## Security — clean

`get_advisors(type: security)` shows only the functions meant to be public:
the 6 customer-facing RPCs (`public_place_order`, `public_available_slots`,
`public_get_order`, `public_submit_receipt`, `public_set_telegram_message_id`,
and `is_staff_at_least`, which RLS itself depends on), plus `advance_order_status`
and `expire_unpaid_orders` callable by `authenticated` (staff) only — all
intentional, all from Task 0's design. No new holes.

Every table in `public` has RLS enabled — zero exceptions. Storage: `receipts`
is private with staff-only read and open insert (customers uploading their
own receipt, no path check — accepted risk, noted when built); `gcash-qr` is
public read, manager write, as intended for a QR customers must see.

Still open, needs your hand: **leaked-password protection is off** in Auth
settings — no API for this server to flip it, Dashboard → Auth → Policies →
Password Security.

## Performance — nothing urgent

- 24 foreign keys without a covering index (`INFO` level) — fine at current
  scale, revisit if the queue or ledger ever feel slow.
- ~55 "multiple permissive policies" findings — most tables that are both
  publicly readable (menu, hours, locations) and staff-writable have two
  separate `SELECT`-permitting policies, which Postgres evaluates both of.
  Correct, just not maximally efficient. Pre-existing design from Phase 1,
  not a regression.
- 2 RLS policies (`staff_self_read`, `audit_manager_insert`) re-evaluate
  `auth.uid()` per row instead of once per query. Same: correct, minor.

None of these affect correctness or security — flagged for later, not fixed,
since nothing is slow yet and the fixes are mechanical when they matter.

## Live check — every page

Loaded all 14 routes against the cloud project (home, menu, drink detail,
cart, checkout, kiosk, and 8 admin screens) in one pass. Zero console errors
on any of them.

## Carried forward, not new

- `deduct_stock_for_order` still runs with placeholder costs and 6 of 34
  recipes (flagged in the Phase 1→2 audit already).
- Day close, delivery minimum, and domain/deploy remain the open items from
  `DRY-RUN-CHECKLIST.md` and `BUILD-PHASE-2.md`'s open decisions.
