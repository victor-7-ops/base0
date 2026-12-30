# AUDIT-16 — core SQL functions not yet read in full

## Checked, no bug found

- **`public_place_order`** — re-prices every item/add-on from `products`/`addons`
  server-side (never trusts the cart), rejects closed hours, past slots,
  sold-out items, oversized carts. Correct.
- **`public_consume_notify_token`** — atomic single-use, matches the AUDIT-4
  fix description.
- **`deduct_stock_for_order`** — not client-callable at all (revoked from
  anon/authenticated, migration 0010), fires only from
  `trg_deduct_stock_on_paid`, which guards on `old.status is distinct from
  'paid'` — so even an `advance_order_status` no-op call (`paid` → `paid`)
  can't re-fire it. No double-deduction path.
- **`public_available_slots`** — generates slots from opening hours, counts
  real bookings. No bug.

## Finding — pickup-slot capacity check has a TOCTOU race (low, not fixed)

`public_place_order` checks `booked + requested > drinks_per_slot` and only
*then* inserts the order — two separate statements, no row lock in between.
Two customers placing an order for the same near-full slot at close to the
same moment can both pass the check before either commits, both insert, and
the slot ends up over capacity. No unique constraint or `SELECT ... FOR
UPDATE` closes the window.

Real, but low-probability for this shop's actual traffic (one popup/kiosk-
scale store, not a high-concurrency storefront) — a barista would just see
one extra drink queued for that slot, not a money or security issue. Flagging
rather than fixing uninvited: the fix is a `SELECT ... FOR UPDATE` on
`capacity_bands` (or an advisory lock keyed on `location_id || slot`) around
the check-then-insert, which adds real latency to every web order for a race
that may never actually happen at this volume.

Not fixed — your call on whether it's worth the latency trade for the
traffic you expect.
