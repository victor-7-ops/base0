# BUILD-PHASE-4 — completeness, correctness, hardening

**Goal:** every designed feature either works or is deliberately switched off; every
path has been run with real data at least once; every known security gap closed.
**Not in scope:** deployment, real credentials, domain. Those become Phase 5, and
Phase 5 does not start until Task 11's exit criteria are met.

**Verified state at plan time (2026-12-29, live DB + source tree):**

| | |
|---|---|
| Routes in app | 19 (`page.tsx` / `route.ts`) |
| TODO / FIXME / stub markers | none |
| Orders ever placed | 1 (`BO-1229-001`, ₱70 cash, paid then voided — nets to zero) |
| Day closes ever run | **0** |
| Loyalty stamps ever issued | **0** |
| `stock_items` / `recipe_lines` / `stock_movements` | 10 / 20 / **18 movements** |
| UI references to stock, inventory, recipe, cogs, ingredient | **0** |
| `staff_role` enum includes `stakeholder` | yes, 1 RLS policy |
| Code references to "stakeholder" | **0** |
| Supabase plan | free |

Phase 3's guards are all confirmed present (unique indexes on approved and
pending payments, loyalty trigger, `gcash_receipt` on receipts, capacity check in
`public_place_order`, `anon` revoked from `public_set_telegram_message_id`,
`payments` in the realtime publication).

**The core problem this phase solves:** the database was built to the full design;
the app was built to roughly two-thirds of it. Fifteen audit rounds checked the
code that exists against CLAUDE.md's rules and never compared the app against the
design. Correctness was audited. Completeness never was.

---

## Task 1 — Completeness pass

Produce a gap register before writing any code. Nothing else in this phase can be
sequenced properly without it.

1. Open the design canvas (33 boards,
   `https://claude.ai/artifact/Q4Eg3uLEzGjYBrWyEDrW9j`) and the feature list in
   HANDOFF.md.
2. For every board and every listed feature, record: **built / partially built /
   database-only / absent**.
3. For every database object with no UI, record which screen was supposed to own
   it. Start from the known ones — `stock_items`, `recipe_lines`,
   `stock_movements`, the `stakeholder` role — and check for others the same way:
   list tables, enums and functions, and grep `src/` for each name.
4. For each gap, Victor decides: **build now**, **defer to a later phase**, or
   **switch off**. Record the decision next to the gap. Do not guess any of these.
5. Output: `GAP-REGISTER.md`, committed.

**Acceptance criteria**
- Every board and feature has a status.
- Every table, enum value and function has either a UI reference or an explicit
  "database-only, decision: X" line.
- No gap is left undecided.

---

## Task 2 — Inventory: build it or switch it off

**This is the most urgent item in the phase.** Three tables are populated, the
`orders_deduct_stock_on_paid` trigger is live, 18 stock movements have already
been recorded, and no screen in the application can read or write any of it. Stock
numbers are drifting from reality right now with nobody able to see them.

Two acceptable outcomes. Pick one in Task 1; do not ship the current state.

**Option A — build the screens.** Minimum viable set:
- `/admin/inventory` — list `stock_items` with current quantity, unit, and
  tracking mode (`deducted` / `counted` / `untracked`).
- Adjust stock: record a delivery, record wastage, correct a count. Every
  adjustment writes a `stock_movements` row with a reason and the acting staff
  id from `auth.uid()` (not client-supplied — see Task 4).
- `/admin/recipes` — view and edit `recipe_lines` per product, showing which
  products deduct and which do not.
- A low-stock indicator wherever the barista will actually see it.

**Option B — switch it off.** Drop the trigger, leave the tables and data in
place, and record in CLAUDE.md that inventory is deliberately dormant until a
later phase. Honest and quick. Choose this if inventory is not needed at launch —
a dormant feature is fine, a silently wrong one is not.

**Acceptance criteria — Option A**
- Stock for a tracked item can be set, and a paid order deducts it by the recipe
  amount, verified by hand against `stock_movements`.
- A voided paid order returns the stock (decide this explicitly — it mirrors the
  loyalty decision in Phase 3).
- An `untracked` product deducts nothing.
- An item that would go negative is handled by a stated rule, not a crash.

**Acceptance criteria — Option B**
- `orders_deduct_stock_on_paid` no longer exists.
- A paid order writes no `stock_movements` row.
- CLAUDE.md records the decision and the date.

---

## Task 3 — Stakeholder view: build it or remove the role

You asked for this directly: a stakeholder signs in separately and sees status
without admin rights. The role exists in the enum with one RLS policy; no code
references it. A stakeholder account today signs in to nothing.

**Option A — build it.** A read-only `/stakeholder` route: today's and this
week's sales, order counts, day-close history. No prices editable, no voids, no
customer mobile numbers, no staff management. Gate it on the role and verify the
RLS policy actually restricts what the page can read.

**Option B — remove it.** Drop the enum value and the policy. Fewer moving parts
than a role nobody can use.

**Acceptance criteria — Option A**
- A stakeholder account signs in and lands on `/stakeholder`, not `/admin`.
- That account can read exactly the intended figures and nothing else — verified
  by querying as that role, not by trusting the UI to hide things.
- A barista or owner account cannot reach `/stakeholder` unless intended.

**Acceptance criteria — Option B**
- The enum value and policy are gone, no code or migration references them.

---

## Task 4 — Close the three security leftovers

From the live security advisors. The other `SECURITY DEFINER` warnings are the
AUDIT-11/12 architecture and are correct — ignore those.

1. **`is_staff_at_least(min_role)` is callable by `anon`.** Internal authorization
   helper; it has no place in the public API surface. Revoke from `anon`.
2. **`expire_unpaid_orders()` is callable by `authenticated`.** It is a cron
   function. Any signed-in barista can trigger a mass expiry sweep. Harm is low,
   surface is unnecessary — revoke from `authenticated`, leave it to the cron.
3. **`advance_order_status` still takes a client-supplied `p_staff_id`.** This is
   the AUDIT-12 class — client-supplied identity — still present in the single
   function that handles every status change in the system. AUDIT-12 moved six
   actions to `auth.uid()`-derived RPCs and declared the class closed; this one
   kept its parameter, so a barista can attribute a status change to another
   staff member. Derive the staff id from `auth.uid()` inside the function, drop
   the parameter, update every caller.

Item 3 ripples through every screen that moves an order. Give it its own commit
and re-run the full queue flow afterwards; do not bundle it with 1 and 2.

**Acceptance criteria**
- `anon` cannot execute `is_staff_at_least`.
- `authenticated` cannot execute `expire_unpaid_orders`; the cron still expires
  orders on schedule.
- `advance_order_status` has no `p_staff_id` parameter.
- Signed in as a barista, a status change records *that barista's* id, confirmed
  in the database rather than in the UI.
- Accept → paid → preparing → ready → collected still works end to end for
  barista, manager and owner.

---

## Task 5 — Automated tests for the money paths

**Replace the audit loop with something that keeps working.** Fifteen manual
rounds found real bugs in rounds 11–14 and nothing after. Each round costs a full
re-read of the codebase and catches a regression only if someone happens to look
at the right file. A test catches it on every change, forever, for a fraction of
the effort. This is cheaper than round sixteen.

Scope deliberately narrow — the paths where a regression is silent and costs
money:

1. **Pricing.** `staff_create_order` and `public_place_order` ignore
   client-supplied prices. Assert a tampered price produces the catalogue price.
2. **Payment uniqueness.** Two concurrent `staff_record_payment` calls on one
   order produce exactly one approved row and a handled error, not a 500.
3. **Void arithmetic.** A paid order voided nets its payment rows to zero and
   removes the loyalty stamp.
4. **Void authority.** A barista cannot approve a void on a paid order; an owner
   can. Attempt it by calling the RPC as each role, not through the UI.
5. **Day-close arithmetic.** Seed a known set of orders, payments and voids, run
   the close, assert `dayTotalCents` against hand-computed values. Include a day
   with web GCash receipts and a day with a void.
6. **Loyalty accrual.** A stamp on payment, none at creation, none on expiry,
   removed on void, exactly one per order, and web and kiosk paths both produce
   one.
7. **Capacity.** A direct `public_place_order` into a full band is rejected.

Run against a local Supabase (`supabase start`), not the cloud project. Wire into
`npm test` and run before every commit from here on.

**Acceptance criteria**
- All seven groups pass locally.
- Deliberately reintroducing the AUDIT-11 client-price bug makes group 1 fail.
- `npm test` runs clean from a fresh clone and a fresh `supabase db reset`.

---

## Task 6 — Exercise every screen, every role, every state

Nothing in this system has been used. One order exists. Build a test matrix and
work it manually against a local or branch database.

**Roles:** barista, manager, owner, stakeholder (if Task 3 Option A).

**Screens:** `/` · `/menu` · `/menu/[productId]` · `/cart` · `/checkout` ·
`/order/[orderId]` · `/kiosk` · `/admin` · `/admin/login` · `/admin/manual` ·
`/admin/menu` · `/admin/payments` · `/admin/void` · `/admin/loyalty` ·
`/admin/close` · `/admin/locations` · `/admin/settings` · plus `/admin/inventory`
and `/admin/recipes` if built.

For each screen × role, record: loads / correct data / correct actions available /
correct actions refused. A barista seeing an owner's button is a finding; so is an
owner missing one.

**Order states to walk through, each at least once:** placed → accepted →
paid → preparing → ready → collected; placed → declined; accepted → expired by
cron; paid → voided with owner approval; paid → voided attempted by barista
(must fail); receipt submitted → approved; receipt submitted → rejected →
resubmitted.

**Acceptance criteria**
- Every cell in the screen × role matrix is filled, with findings logged.
- Every listed order state has been reached by a real click-through, not by a SQL
  update.
- Findings are either fixed or recorded in the gap register with a decision.

---

## Task 7 — Prove the day close

It has never run. It carries the most arithmetic in the system and it is the one
screen whose output the owner will trust without checking.

1. Seed a day: cash orders, counter GCash orders, web GCash receipts, one void
   before payment, one void after payment, one expired order.
2. Run the close.
3. Compute the expected figures by hand from the `payments` rows and compare
   every field: `cashRecorded`, `gcashRecorded`, `dayTotalCents`, `orders_online`,
   voided total, variance lines.
4. Confirm `staff_close_day` recomputes from `orders` / `payments` and ignores any
   client-supplied summary (AUDIT-12 fixed this — verify it, by calling the RPC
   with a deliberately wrong summary).
5. Confirm `orders_online` is a real count, not the hardcoded `0` that was in
   `DayClosePanel`.
6. Close two consecutive days and confirm the second does not include the first's
   orders.

**Acceptance criteria**
- Hand-computed figures match the stored `day_closes` row exactly, in centavos.
- A tampered client summary changes nothing in the stored row.
- Two consecutive closes partition the orders correctly with no overlap or gap.

---

## Task 8 — Failure-path testing

Everything so far assumes things work. These are the paths that decide whether a
bad day is an inconvenience or a disaster.

1. **Telegram unreachable.** Break the token. An order must still be placed,
   still appear in the queue, and the failure must surface somewhere a human
   looks. Silent loss is the thing to design against.
2. **Webhook replay.** Send the same `approve` callback twice. Exactly one
   payment row.
3. **Two staff, one order.** Two browsers, same order, both tap Accept, then both
   tap Cash. One state change, one payment, the loser gets a handled message.
4. **Customer double-submit.** Submit a receipt twice. Clear error, and the
   Telegram approve button still works afterwards (this was the H-2 break).
5. **Tablet offline mid-order.** Kill the network between cart and submit.
   Nothing half-written, and a retry does not duplicate.
6. **Expiry during payment.** An order expires by cron while staff are recording
   its payment. Decide the correct outcome and make the code produce it.
7. **Storage failure.** Receipt upload fails. The customer is told, and no
   orphaned pending payment is left behind.

**Acceptance criteria**
- Each of the seven produces the stated outcome, verified in the database.
- None produces an unhandled error page or a silently lost order.

---

## Task 9 — Observability

Needed for the testing above as much as for production — right now a failure
during Task 6 or 8 leaves no trace to investigate.

1. Sentry (or equivalent), server and client. Scrub customer name, mobile, and
   receipt URLs from payloads.
2. Log every non-2xx from the Telegram API and every rejected inbound webhook,
   with the order id.
3. **Stuck-order view** in admin: orders in a non-terminal status past a threshold
   (accepted-unpaid > 20 min, paid-not-preparing > 5 min, preparing > 30 min).
   This is the most useful operational screen in the system and it does not exist.
4. Note: the free Supabase tier retains logs for one day, which means an incident
   cannot be investigated the next morning. Either accept that during testing or
   bring the Pro upgrade forward from Phase 5.

**Acceptance criteria**
- A test exception reaches Sentry with no customer PII in the payload.
- A broken bot token produces a visible alert within a minute.
- An order forced into a stuck state appears on the stuck-order view.

---

## Task 10 — Reset production

The cloud project currently holds one test order, 18 stock movements and seeded
test data. Launch must start from a clean, known state.

1. Decide what is reference data (products, add-ons, locations, capacity bands,
   recipes, staff) and what is test residue (orders, payments, stock movements,
   loyalty stamps, day closes).
2. Clear the residue. Keep the reference data.
3. Re-seed stock to real counted quantities if Task 2 Option A was chosen.
4. Confirm the sequence behind `short_code` restarts sensibly, so the first real
   order is not `BO-1229-002`.

**Acceptance criteria**
- `orders`, `payments`, `loyalty_stamps`, `day_closes`, `stock_movements` are
  empty or hold only intended opening balances.
- Products, add-ons, locations and capacity bands are intact and correct.
- A fresh order gets a sensible short code.

---

## Task 11 — Exit criteria for Phase 5

Phase 5 (deploy and go live) does not begin until all of these hold. Write the
evidence into `VERIFY-PHASE-4.md`.

- [ ] Gap register complete, every gap decided.
- [ ] Inventory built or switched off — not drifting.
- [ ] Stakeholder view built or role removed.
- [ ] Three security leftovers closed.
- [ ] `npm test` green, all seven money-path groups.
- [ ] Screen × role matrix complete, findings resolved.
- [ ] Day close proven against hand arithmetic, twice, consecutively.
- [ ] All seven failure paths produce their stated outcome.
- [ ] Sentry live, stuck-order view live, broken-token alert verified.
- [ ] Production reset to a clean known state.
- [ ] `get_advisors(security)` returns nothing unexpected.
- [ ] `tsc --noEmit` clean, `next build` passes.

---

## Rules unchanged from Phases 1–3

1. Money is integer centavos.
2. Prices server-side only; `staff_create_order` and `public_place_order` re-price
   everything.
3. RLS never bypassed with the service key.
4. Status changes through `advance_order_status` (`void.ts` documented exception).
5. Every money movement leaves a `payments` row.
6. Staff identity derived from `auth.uid()`, never accepted from the client —
   Task 4 finishes applying this.
7. **New:** a feature is not done when its database objects exist. It is done when
   a human can see and operate it, or when it is explicitly switched off.
