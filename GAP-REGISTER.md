# GAP-REGISTER — Phase 4, Task 1

Checked all 33 design boards against the live app (19 routes) and every table,
enum value and function against `src/`.

## Built (confirmed, no gap)

Home, Menu, Drink detail, Cart, Checkout, Order status (`/order/[orderId]`),
Kiosk + KioskDone, staff Queue/dashboard, Payments ledger, Void, Manual order,
Loyalty (staff side), Menu admin (products/addons/prices/sold-out), Locations,
Settings, Telegram webhook + accept/decline/approve buttons.

`AdminOps.dc.html` turns out to be one combined board covering void + manual
entry + staff-side loyalty, which the app built as three separate pages
(`/admin/void`, `/admin/manual`, `/admin/loyalty`) — same features, split
differently. Not a gap, a layout difference.

`MarketingCards.dc.html`, `CustomerGaps.dc.html`, `CustomerMore.dc.html`,
`States.dc.html`, `Landing.dc.html`, `Main.dc.html` are reference/collage
boards (edge-case states, marketing copy ideas, a holding page) rather than
screens the app is meant to expose as routes — not counted as gaps.

## Database-only — decision needed

| Gap | Built | Board | Decision |
|---|---|---|---|
| **Inventory** — `stock_items`, `recipe_lines`, `stock_movements`, `products_using_stock_item()`, `orders_deduct_stock_on_paid` trigger | DB only. Trigger live, 18 movements recorded, zero screens. | `AdminInventory.dc.html`, `AdminStockMove.dc.html`, `AdminRecipes.dc.html` | **?** |
| **Stakeholder** — `staff_role` enum value, `stakeholder_daily_summary` table, 1 RLS policy | DB only. No `/stakeholder` route, no code reference. | `Stakeholder.dc.html` | **?** |
| **Delivery** — `delivery_details`, `delivery_zones` tables | DB only. No UI, no order flow, no fulfilment branch for it. | `AdminDelivery.dc.html` | **?** |

Only 6 of 34 drinks have `recipe_lines` today (per `AdminRecipes.dc.html`'s
own copy) — relevant to the inventory decision: building the screens now
means they'd report wrong numbers for 28 of 34 drinks until that data entry
happens.

## Decisions (2026-12-29)

**Inventory — build it.** Option A: `/admin/inventory`, `/admin/recipes`,
stock adjustment screens (Task 2).

**Stakeholder — build it.** Read-only `/stakeholder` dashboard (Task 3).

**Delivery — deferred.** Out of Phase 4 entirely, matching HANDOFF.md's own
build order. `delivery_details`/`delivery_zones` stay dormant, untouched.

## Task 6 — screen x role x state walkthrough findings

All 7 required order-state transitions reached by real click-through against
cloud (not local): placed→accepted→paid→preparing→ready→collected (kiosk,
cash), placed→declined, accepted→expired by cron (web order, real
`expire_unpaid_orders()` RPC call via a staff page load after backdating
`accepted_at`, not a raw status UPDATE), paid→voided by owner, paid→void
attempted by barista (refused, UI and DB both checked), receipt
submitted→approved, receipt submitted→rejected→resubmitted→approved.

Every admin screen visited under barista, manager, owner; `/stakeholder` and
customer-facing pages (`/`, `/menu`, `/menu/[id]`, `/cart`, `/checkout`,
`/order/[id]`) confirmed working.

**Fixed:**

- **Stakeholder landed on the full staff queue, not `/stakeholder`.** Logging
  in at `/admin/login` dropped a stakeholder onto the same operational
  interface as a barista — full sidebar, Void/Payments/Menu/Manual order all
  loaded (mutations would still be refused server-side by
  `is_staff_at_least('barista')`, confirmed in `staff_void_order` etc., but
  the page itself showed customer mobiles, references and controls the
  `/stakeholder` dashboard explicitly promises not to). No page had ever
  checked for this role. Fixed once in `src/middleware.ts` — redirects any
  signed-in stakeholder off `/admin/*` to `/stakeholder` — instead of adding
  the same check to every admin page.
- **Menu price edit didn't check whether the update actually wrote.**
  `MenuTable.tsx`'s `savePrice` only checked for a Postgrest error; an
  RLS-excluded zero-row update returns no error, so a blocked price change
  would have shown "saved" while leaving the price untouched. Fixed to check
  the update's returned row, not just its error field.

**Cosmetic, not fixed (logged, no user-facing or money impact):**

- Owner's `staff.display_name` is literally `"[OWNER]"` — a placeholder never
  replaced, visible in the queue header and Settings. Needs a real name.
- Home page product cards: only the text link navigates to
  `/menu/[productId]`; clicking the image area does nothing.
- `/order/[orderId]` renders a stray `.` on its own line between the status
  banner and the GCash form.
- `/checkout`: picking a pickup slot can shift the page (an error line
  appears/disappears above "Place order"), so a click queued immediately
  after can land on empty space. Not seen to lose an order — the button is
  still there on the next click.
- `pay_window_minutes` (defaults to 30) has no Settings UI field — only
  changeable via direct DB access.
- Test-only: `opening_hours` now has Tuesday open 00:00-23:59, added to
  unblock checkout testing. Should be set to real hours before Phase 4 is
  considered shippable.

## Task 8 — failure-path testing

1. **Telegram unreachable.** Order placement and the queue were already
   correctly independent of Telegram (the RPC that creates the order has
   already committed before `notify-order` is even called). The failure
   itself, though, vanished with nothing a human could see — the client
   fire-and-forgets the call and the only trace was `telegram_message_id`
   staying null, indistinguishable from "this is a kiosk order that was
   never supposed to get one." **Fixed:** `notify-order` now calls
   `public_mark_telegram_notify_failed` on any send failure (API error or
   network exception), and the queue card shows "⚠ Telegram group wasn't
   notified" on that order. Verified live.
2. **Webhook replay.** Same `approve` callback twice: the second finds no
   `pending` receipt (already `approved`) and raises "no pending receipt
   found", caught by the webhook's own try/catch into a toast. One approved
   payment row, backed by `payments_one_approved_per_order`. No live replay
   needed — the unique index is the actual guarantee, confirmed by reading
   it.
3. **Two staff, one order.** `advance_order_status`'s `where status = $from`
   update is the race guard; the loser gets `0` rows, which the dashboard
   already treats as "someone moved it, don't retry" (no error shown) and
   Telegram already shows as an explicit "Already handled" toast. The
   dashboard side is silent rather than toasted — realtime just re-renders
   to match the winner's state — which is adequate (no duplicate payment,
   no wrong state) but asymmetric with Telegram's clearer feedback. Logged,
   not fixed; cosmetic.
4. **Customer double-submit.** `public_submit_receipt` checks for an
   existing `pending` row and raises a clear error; `payments_one_pending_per_order`
   backs it for a true concurrent double-tap. Telegram's approve path
   already degrades gracefully when nothing is pending (this was AUDIT-4
   H-2, already fixed before this task).
5. **Tablet offline mid-order.** Placing an order is one transactional RPC
   — nothing half-written is structurally guaranteed. But there is no
   protection at all against a *retry*: if the network drops after the RPC
   commits but before the response reaches the tablet, resubmitting the
   same cart creates a second, fully distinct order with no way to tell the
   two apart. **Not fixed — needs a decision**, not a guess: an idempotency
   key would mean either a client-generated token carried through checkout,
   or a time-window + cart-contents heuristic, and both have trade-offs
   worth discussing before building.
6. **Expiry during payment.** Reproduced live: backdated an order's
   `accepted_at` past the pay window, ran `expire_unpaid_orders()` (the
   real RPC), then called `staff_record_payment` for the same order — the
   exact race. Before any fix: the payment was recorded (`approved`,
   real money) but the order stayed `expired` forever, with no path back —
   a silent split between "the payment exists" and "the order says it
   never happened," something only a close inspection of the Payments
   ledger would catch, and the discrepancy would show up as unexplained
   extra cash in the day close until someone found it. **Fixed:** a
   payment that lands on an `expired` order now un-expires it (`expired` →
   `paid` → `preparing`, added to `advance_order_status`'s whitelist, same
   as the existing `accepted` → `paid` path) rather than orphaning the
   money. Declined and voided orders are untouched — those are a human
   decision, not a timeout, and payment handlers still only ever fail soft
   on them. Verified live end to end after the fix: `order_moved: true`,
   final status `preparing`. Same fix applied to `staff_approve_receipt`
   (GCash side has the identical race).
7. **Storage failure.** Already correct: the receipt upload happens before
   `public_submit_receipt` is ever called, and the function returns early
   on an upload error with nothing inserted — no pending payment can exist
   without a receipt that actually made it to storage. Customer sees the
   upload error directly. (An upload that succeeds followed by a dropped
   RPC leaves an orphaned *file*, not an orphaned *payment* — out of scope
   for this acceptance criterion, and not worth a cleanup job for a few
   stray screenshots.)

## Phase 5 Task 2 — Supabase Pro

**Declined, by decision.** Staying on the free tier. Consequences, accepted:
no PITR (a bad migration or bad delete loses everything since the last
manual `pg_dump` — see RUNBOOK.md's mandatory pre-migration snapshot step),
1-day log retention (an incident is uninvestigable by the next morning —
the stuck-order view and the Task 9 failure logging are the only standing
mitigation), and the project auto-pausing after 7 days idle (needs watching
around any closure longer than a week). Revisit if the shop's volume or
risk tolerance changes.

## Phase 5 Task 3 — close the three carried-over items

- **3a idempotency — done, bug found and fixed live.** Client-generated
  UUID token (decision in BUILD-PHASE-5.md: not a time-window heuristic —
  two customers ordering the same drink minutes apart is routine, not an
  anomaly). `orders.idempotency_key`, unique partial index, wired through
  `public_place_order`, `staff_create_order`, and all three callers
  (checkout, kiosk, manual entry — localStorage for the web cart, a
  component ref for kiosk/manual since they're in-memory). First version
  (migration 0043) had a real bug: the pre-insert idempotency lookup
  reused `v_order_id`/`v_short_code`/`v_subtotal`, and a `select ... into`
  with zero matching rows resets *all* its targets to NULL even if already
  initialized — silently corrupting `v_subtotal` to null before the item
  loop ever ran, on every genuinely-new order. Caught by testing the happy
  path live (not just the "duplicate submit" case), root-caused, fixed in
  0047 with dedicated variables for the pre-check. Also hit, same session:
  `create or replace function` with an added parameter creates a second
  overload instead of replacing the original — PostgREST couldn't pick
  between the 5-arg and 6-arg `public_place_order`/`staff_create_order`
  until the old signatures were dropped explicitly (0046). Verified live:
  same key twice → one order, same short code both times.
- **3b typed RPC returns — blocked, not done.** Generated real Supabase
  types (`database.types.ts`, via `generate_typescript_types`). Wiring
  `<Database>` into the client/server/telegram Supabase clients collapsed
  nearly every `.from()` call across the app to `never` — the installed
  `@supabase/ssr@0.5.2` / `@supabase/supabase-js@2.45.4` predate the
  generated-types format Supabase now emits (confirmed: stripping the new
  `__InternalSupabase` wrapper didn't fix it either, so it's a real version
  gap, not a cosmetic one). Fixing this needs a dependency upgrade — out of
  scope to do unilaterally. Reverted the client typing; kept the generated
  types file for whenever that upgrade happens. The 24 `tsc` errors from
  Phase 4 are unchanged.
- **3c `orders_door` — done.** Dropped the column (0044) and the function's
  reference to it (0045). There's no second-kiosk-device concept anywhere
  else in the schema to populate it with, and nothing read it.
- `npm test` (8/8), `tsc --noEmit` (same 24 pre-existing errors, none new),
  `next build` all still clean after all of the above.

## Task 9 — observability

- **Telegram/webhook logging — done.** Every non-2xx (or `ok:false`) from
  the Telegram API now logs through `console.error` with the order id
  (`sendMessage`, `editMessageText`), as does a rejected inbound webhook
  call (bad secret, wrong chat) and any action that throws mid-handler.
  Lands in Vercel/Supabase function logs — no new infra.
- **Stuck-order view — done.** `/admin/stuck`: accepted-unpaid > 20 min,
  paid-not-preparing > 5 min (using `paid_at` as the "entered preparing"
  timestamp, since every payment path advances `paid` → `preparing` in the
  same call — sitting at `paid` past the threshold means that second step
  itself failed), preparing > 30 min. Verified live: a forced test order
  showed up, and it also immediately surfaced a real one — BO-1229-006 had
  been sitting in `preparing` for 49 minutes from earlier test sessions.
- **Sentry — deferred, by decision (2026-12-29).** Needs a real account;
  not something to set up with an invented DSN. Revisit before Phase 5.
  Until then: the logging above plus the stuck-order view are the only
  incident signal. The one-day Supabase log retention note from the task
  spec stands — accepted for now, not upgraded.

## Production outage — anon role missing EXECUTE on is_staff_at_least (2026-12-30)

- **Found and fixed.** `anon` lacked `EXECUTE` on `is_staff_at_least`
  (a prior security-lockdown migration revoked it without noticing every
  public-read RLS policy that also carries a manager-write `ALL` policy
  depends on it — Postgres must evaluate both permissive policies' `USING`
  clauses to OR them, so evaluating the write policy for `anon` raised
  `permission denied for function is_staff_at_least` instead of just
  returning false).
- **Blast radius: every public customer page.** `products`, `categories`,
  `location_products`, `opening_hours`, `locations`, `capacity_bands` all
  carry this pattern — any public read touching one of them (the entire
  `/menu` flow) was broken in production, not just locally.
- **Fix:** migration `0048_grant_is_staff_at_least_anon.sql` —
  `grant execute on function is_staff_at_least(staff_role) to anon;`.
  Safe: the function is `SECURITY DEFINER`, reads only the caller's own
  `staff` row keyed off `auth.uid()`, returns `false` for anon (no session).
  No data exposure, just lets RLS evaluate past it.
- **Verified** via direct REST calls with the anon key against every
  affected table, then live in the browser after a dev-server restart.
- **Caught by:** testing the actual customer-facing page live, not just
  the DB layer — the exact discipline this whole project has leaned on.
  Worth an `get_advisors` sweep or a scripted anon-role smoke test across
  all public tables before each future RLS migration, to catch this class
  of bug before it ships.
