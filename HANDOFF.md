# Base 0 — build brief

For whoever builds this (Claude Code or otherwise). Read this before the schema,
and read both before writing any code.

Stack: Next.js (App Router) + TypeScript, Tailwind, Supabase (Postgres, Auth,
Storage, Realtime), Vercel, Telegram Bot API via webhook.

Designs: the screen-design canvas has 33 boards covering every screen described
here. Build from those, not from imagination.

---

## What this is

An ordering and operations system for a single coffee shop in Cebu, with a
second popup location that switches itself on and off.

Three ways an order arrives:

| `order_source` | Where | Who taps |
|---|---|---|
| `web` | the customer's own phone | the customer |
| `kiosk` | counter tablet, door tablet | the customer, in the shop |
| `staff` | admin | a barista, by hand |

All three land in the same queue, take a payment row, and reconcile at close.

**Not in scope, at all:** dine-in, table QR codes, payroll, timekeeping,
scheduling, POS hardware integration, BIR/CAS accounting. Tables were designed
and then deliberately removed — if you find a reference to them, it is stale.

---

## Build order

Admin first. The shop can run on the admin alone; it cannot run on the customer
site alone. In order:

1. **Counter kiosk + barista queue + payments + day close.** This is the
   walk-in business, which is most of the revenue. It is the smallest thing
   that earns its keep.
2. **Online ordering + Telegram.**
3. **Inventory.**
4. **Loyalty.**
5. **Delivery.** Smallest slice, most operational pain. Last, and arguably
   never.

---

## The flow, and why

### Accept, then pay

A customer places an order. Staff **accept** it. *Then* the customer is asked to
pay. Not before.

This is the central decision in the system. GCash refunds are manual and
miserable, so the shop must never hold money for a drink it has not confirmed it
can make. `store_settings.pay_window_minutes` (default 30) bounds the wait;
`expire_unpaid_orders()` cleans up.

### Kiosk

Two tablets: one at the counter, one by the door. The customer taps their drinks
and sends the order to the barista. The barista decides per order whether it is
cash or GCash and taps to record it — the kiosk does not take payment itself.

Mobile number on the kiosk is **optional**, presented as a small prompt below
the order, for loyalty only. Never a required field. A customer who does not
want to give a number must be able to finish in the same number of taps.

### Telegram

**Online orders only.** Counter and door orders do not notify — the barista is
standing right there.

The bot carries full control: accept, decline, mark ready, mark collected. Every
tap goes through `advance_order_status(order, from, to, staff)`, which guards on
the current status. A stale tap on an old message updates zero rows and is a
silent no-op. Check the returned row count; do not assume success.

Store `orders.telegram_message_id` so taps can edit the original message rather
than spamming the group. The chat ID is configuration, not a hardcoded constant.

### Void

- Voiding an **unpaid** order: any barista.
- Voiding a **paid** order: requires the owner, recorded in
  `orders.void_approved_by`. The schema enforces this with a CHECK constraint.

Without that split, cash walks out through the void button. This is the single
most important permission rule in the system.

A void never deletes. The order stays in history marked voided, with the reason
and the person, and comes off the day's totals as a negative payment row.

### Day close

Reconciles **both** channels:

- Cash recorded against cash counted in the drawer.
- GCash recorded against what actually landed in the GCash app.

The second matters because a verified receipt is a staff judgement, not proof
the money arrived. A screenshot can be edited; a reference can be reused.

Closing locks the totals, clears sold-out flags, and restarts order numbers at
001. `day_closes` has a unique constraint on (location, date).

### Manual entry

When a tablet is down or someone orders by message, a barista enters the order
by hand. It is tagged `source = 'staff'` with `entered_by` set, and it shows as
staff-entered in the ledger and the day close. Three staff-entered orders during
a window when a tablet was offline is a pattern worth seeing, not noise to hide.

### Loyalty

Counted **per order**, not per drink. Ten orders, next drink free.

**Notify only.** The system never applies a discount by itself. It tells the
barista a free drink is due; the barista hands it over and taps to record it.
The free drink is an order with `total_cents = 0` and `is_loyalty_free = true`,
with a payment row of 0 — so the day still adds up, and the drink still consumes
stock.

Stamps follow the mobile number. No card, no app.

### Inventory

Hybrid, deliberately:

- **Deducted** — cups, lids, powders, syrups, beans. Come off automatically from
  `recipe_lines` when an order is paid, via `deduct_stock_for_order()`.
- **Counted** — milk. Never auto-deducted, because nobody free-pours to the
  gram. Counted instead; the gap shows as variance.
- **Untracked** — ice, water.

The admin must say which is which, in plain words, on screen. A system that
claims precision it does not have gets ignored within a month.

**Anyone on shift** can receive a delivery, run a count and log waste. Every
entry carries the staff member's name. Changing an item's cost per unit or par
level is manager-only — that is the number that quietly moves margin.

A short count is **not corrected quietly**. It saves as a variance with a name
attached and surfaces on the owner's page.

A product with no `recipe_lines` deducts nothing when sold. Flag that in the
admin; do not let stock silently never move.

When an item hits zero, **flag it, do not auto-hide**. Show the owner which
drinks use it and offer a button; the barista decides. Drinks must not vanish
from the customer menu without a person choosing that.

### Payments

Every order produces a payment row, whatever its source or method. Cash, GCash,
rejected, void (negative), free-on-loyalty (zero). That is what makes the day
reconcile and the ledger searchable.

A GCash reference may be approved **once** — enforced by a partial unique index.
A second use is a rejection with `reference_already_used`, not a silent
duplicate.

---

## Non-obvious rules

1. **Copy prices onto `order_items`.** Never join to `products` for a historical
   price. A price change must not rewrite last week's receipts.
2. **Hot and iced are separate products.** There is no size selector. Size is
   fixed per category — 12oz hot, 16oz iced, 22oz frappe.
3. **Money is integer centavos.** Never floats, anywhere.
4. **Do not bypass RLS with the service key.** If a query needs it, the policy
   is wrong. Fix the policy.
5. **Mobile number is optional everywhere.** It is for loyalty, not identity.
6. **Sold-out resets every morning** via `reset_daily_availability()`.
7. **Cash recording is a reconciliation aid, not an accounting record.** Say so
   on screen. Do not let anyone present it to BIR.

---

## Open before you seed anything

**Prices come from the printed menu, December.** `seed.sql` carries all 34
drinks, 6 categories and 4 add-ons exactly as the menu prints them. Two things
on it look like errors and are not: Ube Latte really is ₱110 hot and ₱90 iced,
and Iced Matcha Latte really is marked *12oz only* at ₱130 while the rest of its
category is 16oz. Do not "correct" either.

An earlier version of this brief claimed the social posts contradicted the menu
on about ten drinks. That was overstated and is withdrawn. Still worth one check
before launch: if a posted price differs from the menu, the menu wins, but the
shop should know which posts to take down.

**Only 6 of 34 drinks have recipes.** The other 28 deduct nothing when sold.
This is data entry with the barista, not a build task, but inventory is
misleading until it is done — so either finish it before inventory goes live, or
keep inventory switched off.

**Hardware is a purchase with a lead time, not a build task.** Two tablets need
stands, chargers, guided-access lockdown, and a paper fallback for when the wifi
drops mid-rush.
