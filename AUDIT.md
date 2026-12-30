# Base 0 — Phase 1 audit

Full read-through of schema, lib/, and every admin + kiosk screen, done before
starting Phase 2. Three real bugs found and fixed live in this pass (on top
of the ones already fixed in earlier sessions). Everything else checked out.

## Fixed in this pass

1. **Admin sidebar nav was dead** (`src/app/admin/layout.tsx`). The five nav
   items were plain `<li>` text, not links — clicking "Queue"/"Payments"/etc
   did nothing. Staff could only reach Void, Manual order, or Loyalty by
   typing the URL directly; those three weren't even listed. Rebuilt as real
   `next/link`s with all 8 screens, active-route highlight, and a guard so
   `/admin/login` renders standalone instead of wrapped in a sidebar before
   the user is signed in.

2. **Login errors were silently dropped** (`src/app/admin/login/page.tsx`).
   A failed sign-in redirected to `?error=...` in the URL, but the page never
   read that param — a wrong password just showed the same blank form with
   no feedback. Now displayed as an inline message.

3. **PaymentsLedger missed the UI pass** — its search box, filters, and
   export button were still 28–38px (the UI-polish pass covered the other 7
   admin screens but skipped this one). Brought in line: 44px targets, focus
   rings, labels, tabular-nums on amounts.

## Checked, no issue

- **Schema / RLS / functions** (`0001`–`0008` migrations): consistent. Every
  staff-write path is gated by `is_staff_at_least`, money is integer centavos
  throughout, `advance_order_status` and the void trigger are the only ways
  orders change status or get voided, matching CLAUDE.md rules 4/5/7.
- **`lib/orders.ts`, `lib/payments.ts`, `lib/void.ts`, `lib/money.ts`**:
  logic matches the rules exactly — every order gets a payment row, GCash
  duplicates are rejected not silently dropped, voiding a paid order can
  only carry an owner's id (enforced twice: app-level and DB trigger), no
  floats anywhere.
- **Every admin screen + kiosk**: re-checked after the UI-polish pass;
  touch targets, labels, and error handling are consistent now that
  PaymentsLedger and the login page are caught up.

## Flagged, not fixed — your call

- **`deduct_stock_for_order()` and `expire_unpaid_orders()` are dead code.**
  Both exist in the schema (0001) but nothing in the app ever calls either —
  correct for now, since inventory and auto-expiry are explicitly Phase 2/not-now
  in CLAUDE.md. Just noting they're built and waiting, not forgotten.
  `expire_unpaid_orders` in particular needs a cron trigger (Supabase
  scheduled function or similar) once it's wanted — nothing calls it on a
  timer today, so an accepted-but-unpaid order sits forever unless a barista
  acts on it.
- **Stock items' unit costs are placeholder estimates** (flagged already in
  `0002_seed.sql`) and only 6 of 34 drinks have recipes. Not a bug — explicitly
  called out as unfinished in the seed file — but it means the inventory
  screens, if built in Phase 2, would start from fake numbers until a manager
  fixes them.

## Not re-verified this pass

Didn't re-run the full dry-run checklist (`DRY-RUN-CHECKLIST.md`) end-to-end
against the cloud project — that was run once against local Docker in an
earlier session. Worth a repeat against the real cloud DB before go-live,
since GoTrue needed two manual fixes (missing `auth.identities` row, NULL
token columns) when staff accounts were created there by hand.
