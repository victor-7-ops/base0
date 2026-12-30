# Phase 2 — build order

Online customer ordering, Telegram, delivery, events.

Same rules as Phase 1 — `CLAUDE.md` still governs. Same format: work top to
bottom, run the acceptance check before moving on, bring open decisions back
rather than guessing.

**Phase 2 changes the threat model.** Phase 1 was a staff-only app on URLs only
staff knew. Phase 2 puts a public site on the internet with the anon key in
every visitor's browser. Task 0 exists because of that and blocks everything
else.

---

## 0. Close the public RPC surface — do this first

Four `security definer` functions are callable by `anon` over the REST API.
They bypass RLS by design, and the anon key is public. Today that is contained
because only staff know the URL. The moment a customer site exists, it isn't.

What an unauthenticated caller can currently do:

| Function | What it lets anyone do |
|---|---|
| `advance_order_status` | Move any order to any status, attributed to any `staff_id` they choose |
| `deduct_stock_for_order` | Decrement stock for any order, repeatedly |
| `expire_unpaid_orders` | Expire every accepted order in the shop |
| `reset_daily_availability` | Clear every sold-out flag |

Also: all 11 functions have a mutable `search_path`, which is the standard
escalation route on a `security definer` function.

Write `0010_lock_rpc_surface.sql`:

```sql
-- security definer + anon execute = RLS bypass for anyone with the public key.
revoke execute on function
  advance_order_status(uuid, order_status, order_status, uuid),
  deduct_stock_for_order(uuid),
  expire_unpaid_orders(),
  reset_daily_availability()
from anon;

-- advance_order_status takes p_staff_id as an argument and trusts it. Even a
-- signed-in barista can pass someone else's id. Derive it instead.
-- (Change the signature, or assert inside: p_staff_id must be the caller's row.)

-- Pin search_path on every security definer function.
alter function advance_order_status(uuid, order_status, order_status, uuid)
  set search_path = public, pg_temp;
-- ...and the same for the other ten.
```

Then decide, per function, whether `authenticated` should keep execute.
`deduct_stock_for_order` and `reset_daily_availability` should probably be
internal only — called from a trigger or a scheduled job, not the REST API.

**Done when:** `get_advisors(type: 'security')` returns no
`anon_security_definer_function_executable` findings, no
`function_search_path_mutable` findings, and the kiosk and queue still work
end to end.

**While you are here:** turn on leaked-password protection in Auth settings.
One toggle, and these are staff accounts on a system that handles money.

---

## 1. Public menu

Boards: `Home`, `Menu`, `Drink`, `Landing`.

Read-only, anonymous, no cart yet. Dark palette. The existing RLS policies
(`menu_public_read`, `categories_public_read`, `availability_public_read`)
already allow this — confirm they do rather than adding new ones.

Sold-out drinks are shown greyed, not hidden. Size is fixed per category; there
is no size selector.

**Done when:** the menu loads signed-out, prices match `products`, a drink
marked sold out in the admin greys within a refresh, and the page makes no
authenticated request.

---

## 2. Cart and checkout

Boards: `Cart`, `Checkout`.

Collection slots come from `opening_hours`, `capacity_bands` and
`location_is_open()`. A full slot is shown struck through, not removed — the
customer should see that 4:15 exists and is taken.

Name required. **Mobile optional** — it is for loyalty, not identity, and must
never block checkout.

Prices are copied onto `order_items` at order time. Never join to `products`
for a line total.

**Done when:** a cart survives a page refresh, a full slot cannot be selected,
and an order can be placed start to finish with the mobile field untouched.

---

## 3. Placing an order, and accept-then-pay

Boards: `Payment`, `Status`, `States`.

A web order is created with `status = 'placed'` and `source = 'web'` — unlike
kiosk orders, which skip straight to `accepted`. The `placed` column already
exists in `QueueBoard`.

The customer is **not** asked to pay until staff accept. After acceptance they
get the GCash details, the QR from `store_settings.gcash_qr_url`, and a
receipt upload. The window is `store_settings.pay_window_minutes`.

**Done when:** a placed order shows no payment screen; it appears after a
barista accepts; and an order left unpaid past the window expires with a
zero-amount payment row (migration 0009 already does this — confirm it fires).

---

## 4. Staff side of web orders

Boards: `Verify`, `QueueCash`.

Accept and decline in the queue. Payment verification with the receipt at a
readable size, the expected amount beside what was sent, and a warning if the
reference has been used before.

**Known gap to fix here:** `recordPayment` inserts the payment row and then
calls `advanceOrderStatus` without checking the returned count. If the order
already moved, the payment exists and the order is stuck. Harmless with one
kiosk writing; not harmless with a customer, a barista and a bot all writing.

**Done when:** `recordPayment` handles a `false` return — and you have proved
it by moving the order from a second window mid-flow and showing the result is
sane, not a stuck paid order.

---

## 5. The states everyone forgets

Board: `CustomerGaps`, `States`.

Awaiting confirmation overnight, declined before payment, payment rejected,
order not found, shop closed, empty cart, shared-link preview.

These are where a build feels unfinished. They are cheap now and expensive in
launch week.

**Done when:** every state on both boards is reachable in the running app, and
you can show each one.

---

## 6. Telegram — notify

Board: `Telegram`.

**Online orders only.** Counter and door orders do not notify; the barista is
standing there, and a buzz per walk-in trains people to ignore the group.

One message per order with items, collection time, total and the receipt.
`orders.telegram_message_id` stores which message belongs to which order.
Chat ID is configuration per location, not a constant.

**Done when:** placing a web order posts exactly one message; a kiosk order
posts none.

---

## 7. Telegram — control, in step with the dashboard

Buttons: accept, decline, approve payment, ready, collected. Every tap goes
through `advance_order_status`, same as the dashboard. The message edits itself
as the order moves.

**Done when:** tapping a button on an old message after the order has already
moved changes nothing and says so, and the dashboard and the message never
disagree. Show the stale-tap case working.

---

## 8. Delivery

Board: `AdminDelivery`.

`delivery_zones` and `delivery_details` already exist. Address, landmark and
contact at checkout; zone picked, fee applied, minimum order enforced; rider
board for staff with dispatched and delivered.

Delivery is last for a reason: the average order is around ₱100 and a ₱50 fee
on one drink is half the order again. Do not ship it without a minimum order
or a fee-absorbed threshold agreed.

**Done when:** an under-minimum cart cannot check out for delivery, and the fee
on the order matches the zone's.

---

## 9. Events and pop-up locations

Boards: `AdminLocations`, `CustomerMore`.

`locations.kind = 'popup'` and `live_until` already exist. Turn a pickup point
on for a campus day, then off — by itself, at `live_until`.

**Done when:** a popup past its `live_until` stops accepting orders without
anyone touching a switch.

---

## 10. Expiry on a schedule

`expire_unpaid_orders()` is currently called when someone loads the admin
queue page. That was fine when staff were the only users and someone always
had it open. With customers waiting on a payment window, expiry should not
depend on a staff member opening a page.

Move it to a Supabase scheduled function (pg_cron), every five minutes. Keep
the page call or drop it — but the cron is the one that must exist.

**Done when:** an order expires with nobody signed in anywhere.

---

## 11. Dry run, then launch

Re-run `DRY-RUN-CHECKLIST.md` against the **cloud** project, not local Docker —
it has only ever been run locally. Add the Phase 2 cases:

- a web order placed, accepted, paid, collected
- a web order declined before payment
- a web order left to expire
- a GCash receipt rejected once, then accepted
- a Telegram tap on a stale message
- a delivery order under the minimum
- a popup location past `live_until`

**Note from the Phase 1 audit:** creating staff accounts by hand in the cloud
needed two manual GoTrue fixes (a missing `auth.identities` row, NULL token
columns). Expect the same if you add staff accounts that way again.

---

## Open decisions

Bring these back rather than guessing.

| Needed | Blocks | Notes |
|---|---|---|
| Opening hours for online ordering | Task 2 | And how far ahead someone may order |
| Prep time per drink, drinks per slot | Task 2 | Sets the earliest slot and the capacity bands |
| How late before closing an order may be placed | Task 2 | |
| Telegram group and bot token | Task 6 | Who is in the group |
| Delivery zones, fees, minimum order | Task 8 | Own rider or a service like Lalamove? |
| Domain | Task 11 | Needed before the site is shareable |
| Whether `deduct_stock_for_order` should keep running | Task 0 | It is live today with placeholder costs and 6 of 34 recipes — see the audit |
| Real supplier costs, and the other 28 recipes | Not Phase 2 | Inventory screens are Phase 3; the deduction is already happening |

---

## Carried over from the Phase 1 audit

Two things in `AUDIT.md` are wrong and the second one matters:

1. It lists `deduct_stock_for_order` and `expire_unpaid_orders` as dead code.
   Both are called — `src/lib/payments.ts:85` and `src/app/admin/page.tsx:41`.
2. So stock **is** being deducted on every paid order, using placeholder unit
   costs and recipes for only 6 of 34 drinks. No damage yet because no real
   orders have been taken, but `stock_items.on_hand` will start drifting the
   moment they are. Decide before launch: finish the recipes, or stop calling
   the function until Phase 3.

`void.ts` deliberately sets `status = 'voided'` directly rather than going
through `advance_order_status`, and says why in a comment. That is a documented
exception to rule 5 and worth adding to `CLAUDE.md` so the next session does
not "fix" it.
