# Phase 1 — build order

Counter kiosk, barista queue, payments, day close. Nothing else.

Work top to bottom. Each task says what "done" means — run that check before
moving on. Tasks 1–3 have no open decisions blocking them, so start there even
if the list at the bottom is still unanswered.

---

## 0. Project and database

Next.js App Router + TypeScript + Tailwind. Supabase project. Vercel.

Run `schema.sql`, then `seed.sql`.

**Expect the first migration to fail at least once.** The schema parses as valid
Postgres but has never been run. The likeliest trouble: the `auth.users`
reference in `staff` needs Supabase Auth to exist first, and one or two RLS
policies may be stricter than the app turns out to need. Fix forward, and note
every change you make to the schema in a comment at the top of the file so it
can be reviewed.

**Done when:** both files run clean, and these two queries return what they
should.

```sql
select c.name, count(*) from products p
  join categories c on c.id = p.category_id group by c.name order by 1;
-- 9, 7, 3, 3, 8, 4 — 34 drinks

select count(*) from products p
 where not exists (select 1 from recipe_lines r where r.product_id = p.id);
-- 28 (expected: only 6 drinks have recipes so far)
```

---

## 1. Auth and roles

Supabase Auth, email. A `staff` row per person, linked by `auth_user_id`.

Seed three accounts for testing: one barista, one manager, one owner. Use
placeholder names — `[OWNER]` and `[STAKEHOLDER]` appear in the designs because
the real names are not known yet.

**Done when:** signing in as a barista and hitting a manager-only query returns
nothing (RLS doing its job), not an error handled in the app. Verify by query,
not by hiding a button.

---

## 2. Admin shell and the queue

Board: `AdminDesktop` (queue, counter screen) and `QueueCash`.

The queue is the screen the shop actually runs on. Orders grouped by stage,
realtime, large tap targets — a barista uses this one-handed, mid-rush.

- Columns by status
- Accept / decline where the order came from the web (none yet in Phase 1, but
  build the transition properly)
- Mark ready, mark collected
- Every transition through `advance_order_status`

**Done when:** two browser windows open on the queue; moving an order in one
moves it in the other within a second, and tapping the same button twice does
not advance it twice.

---

## 3. Kiosk

Boards: `Kiosk`, `KioskDone`.

Dark palette. Category rail, drink grid with photos, running order, send to
barista. Sold-out drinks shown greyed, not hidden.

The loyalty mobile prompt sits below the order as a small optional strip. It is
never a required field and never blocks sending.

Order is created with `source = 'kiosk'`, status goes straight to the queue —
no acceptance step.

**Done when:** a drink can be tapped, added, quantity changed, removed, and
sent; the order appears in the queue on another screen with a number; and an
order can be completed start to finish without touching the mobile field.

Also: the tablet needs kiosk mode and a way back for staff. Decide a gesture
(long-press the logo, say) rather than leaving a visible exit a customer can
tap.

---

## 4. Taking payment

Board: `QueueCash`.

The barista picks cash or GCash per order and taps to record it. This writes a
`payments` row and moves the order on.

- Cash: one tap, no reference
- GCash: reference required; `reference_already_used()` is checked before
  approving, and a duplicate is a rejection with the reason recorded
- A rejected payment keeps the order alive and increments `attempt`

**Done when:** the same GCash reference approved twice is refused by the
database, not only by the UI — test it by trying the insert directly.

---

## 5. Payments ledger

Board: `AdminPayments`.

Searchable by order code, reference, mobile or amount. Filterable by method,
source and staff. CSV export. Every outcome is a row: cash, GCash, rejected,
void as a negative, free as zero.

**Done when:** the footer totals equal the sum of the rows shown, including the
negative void rows — and still do with a filter applied.

---

## 6. Void

Board: `AdminOps`.

Reason chips: customer left, tapped by mistake, spilled or remade, other.

- Unpaid order: any barista
- Paid order: requires an owner, recorded in `void_approved_by`

**Done when:** a barista attempting to void a paid order is refused by the
CHECK constraint. Test by attempting the update directly, not just by hiding
the button. A hidden button is not a permission.

---

## 7. Day close

Board: `AdminOps`.

Two channels, both reconciled:

- Cash: recorded vs counted in the drawer
- GCash: recorded vs received in the GCash app

Plus the breakdown — orders by source, staff-entered count, voids, free drinks,
day total. A short drawer takes a note, never a silent correction.

Closing locks totals, clears sold-out flags, restarts order numbers at 001.

**Done when:** closing twice for the same day is refused by the unique
constraint, and the next order created after a close is numbered `-001`.

---

## 8. Manual entry

Board: `AdminOps`.

A barista enters an order by hand when a tablet is down. Tagged
`source = 'staff'` with `entered_by`, and shown as staff-entered in the ledger
and the close.

**Done when:** a staff-entered order is visibly marked as such in both places.

---

## 9. Menu admin

Board: `MenuAdmin`, `AdminCatalogue`.

Prices, availability, sold-out toggles. Price changes logged against the person
who made them. Sold-out clears each morning via `reset_daily_availability()`.

**Done when:** a price change is in `audit_log` with a name against it, and
yesterday's sold-out flag is gone this morning.

---

## 10. Dry run before anyone relies on it

With the actual staff, on a quiet afternoon. Ten orders end to end, and they
must include:

- a cash order at the counter
- a GCash order with a rejected first receipt and an approved second
- a duplicate GCash reference
- a void of an unpaid order
- a void of a paid order, needing the owner
- an order entered by hand with the tablet "offline"
- a day close with the drawer deliberately ₱20 short

There will be at least one thing that is obvious to whoever built this and
baffling to the staff. Finding it on a quiet afternoon is the whole point.

---

## 11. Loyalty, as staff see it

Board: `AdminOps` ("Loyalty, as staff see it" panel). Surfaced during the
task 10 dry run, not before — `loyalty_standing()` already counts correctly,
but no screen ever showed a barista that a mobile number hit 10.

Show each incoming order's loyalty standing (stamp count, FREE DUE flag) next
to it. "Gave it free" records a redemption against the order and produces a
payment row of 0 (rule 6) — there's already a `loyalty_redemptions` table and
an `redemptions_staff_all` RLS policy (barista+) for this. "Not today" does
nothing; the stamp carries over, no error.

**Done when:** a mobile number's 10th order shows FREE DUE, tapping "Gave it
free" leaves a payment row of 0 against that order, and the stamp count does
not reset until the redemption is actually recorded.

---

## Open decisions

Blocking at the point noted. Bring these back to the planning session rather
than guessing.

| Needed | Blocks | Notes |
|---|---|---|
| GCash account name and number | Task 4 | Shown to the customer on the payment screen |
| Who may approve a paid void | Task 6 | One or two named people, not everyone |
| Owner and stakeholder real names | Task 1 | `[OWNER]` / `[STAKEHOLDER]` are placeholders |
| Opening hours, prep time, slot size | Phase 2 | Not needed for Phase 1 |
| Which add-ons go with which drinks | Task 3 | `seed.sql` has an assumption, marked in the file |
| Real supplier costs per stock item | Phase 3 | Seeded figures are estimates; every margin depends on them |
| Recipes for the other 28 drinks | Phase 3 | Data entry with the barista; inventory is misleading until done |

## Two things in the seed that look wrong and are not

Confirmed against the printed menu, December:

- **Ube Latte is ₱110 hot and ₱90 iced.** The hot one is dearer.
- **Iced Matcha Latte is 12oz at ₱130**, while the rest of Iced Non-Coffee is
  16oz.

Do not "fix" either without asking.
