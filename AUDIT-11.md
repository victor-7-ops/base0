# AUDIT-11 — realtime config, early migrations, kiosk/manual order

## Finding 1 — `payments` was never added to the realtime publication (high, fixed)

`QueueBoard.tsx` has always subscribed to `postgres_changes` on `payments`
(channel `payments-queue`) so a submitted GCash receipt shows up live,
exactly like a new order does. `0003_realtime.sql` only ever added
`orders` to `supabase_realtime` — `payments` was never added. Supabase
Realtime does this silently: a `postgres_changes` subscription on a table
outside the publication just never fires, no error, nothing in the console.

So since this feature was built, a customer's GCash receipt has never
once pushed live to an open `/admin` screen — only a manual page reload
ever revealed it. This directly undercuts Phase 1 task 2's own acceptance
criterion ("two windows sync <1s"): orders synced, receipts silently
didn't.

**Fixed:** `alter publication supabase_realtime add table payments;`
(`0026_payments_realtime.sql`). Verified live: inserted a `pending` GCash
payment row via SQL into an already-open, already-loaded `/admin` tab
with no reload — the receipt card appeared immediately with Approve/Reject
buttons.

## Finding 2 — `gcash-qr` storage bucket had no size/mime limit (low, fixed)

Same class of gap as AUDIT-5 finding 2 (the `receipts` bucket), found
while reading `0007_gcash_qr.sql`. Lower severity here since the write
policy is already manager+ only, not anon, but same fix for the same
reason. `0027_gcash_qr_bucket_limits.sql`: 5MB, image mime types only.

## Finding 3 — kiosk and manual orders trust client-held prices entirely (medium-high, not fixed)

`KioskApp.tsx`'s `sendOrder()` and `ManualOrderForm.tsx` both insert
`order_items` directly from the browser (`unit_price_cents: l.product.price_cents`,
`line_total_cents`, and the order's own `total_cents`) — not through a
`SECURITY DEFINER` RPC that re-reads the real price server-side, the way
`public_place_order` does for the public site.

Checked the RLS: `order_items_staff_all` and `orders_staff_all` are
`FOR ALL ... USING (is_staff_at_least('barista'))` with **`with_check: null`**
on `order_items` (and no price check in the `orders` one either) — any
signed-in barista can `INSERT` an `order_items` row with literally any
price via a direct REST call, not just whatever the kiosk UI happens to
have loaded.

Two distinct problems here, different severities:

- **Staleness (low):** the kiosk/manual screens hold `products` in memory
  from page load. A price changed in `/admin/menu` mid-shift won't reach
  an already-open kiosk until it's reloaded — the order gets the old
  price, not a security issue but a real correctness gap against the
  spirit of rule 2.
- **No server-side price floor (medium-high):** nothing stops a barista
  account (compromised, or simply dishonest) from inserting an order at,
  say, ₱1 for a ₱150 drink via a raw API call bypassing the kiosk UI
  entirely, taking the real cash from the customer, and pocketing the
  difference. The day still reconciles cleanly — `recordPayment` just
  records whatever the order's own `total_cents` says, so the fabricated
  low price and the fabricated low payment match each other perfectly.
  Nothing in the current system would catch this short of physically
  comparing receipts to the printed menu. This is exactly the kind of
  internal-fraud vector CLAUDE.md's owner-only paid-void rule already
  takes seriously for a different step of the same order lifecycle — this
  is the same risk one step earlier, at order creation, with no guard at
  all.

**Not fixed** — this is a real schema/RPC change (either a `SECURITY
DEFINER` staff-order-creation function mirroring `public_place_order`'s
price re-lookup, or a trigger that validates every `order_items` row's
price against the live `products`/`addons` tables at insert time), not a
one-line patch, and it touches the two highest-traffic order-creation
paths in the app. Flagging per CLAUDE.md rather than guessing the
approach — worth your call on whether this is worth the engineering
given barista accounts are presumably trusted employees, or whether it's
worth closing regardless.

## Checked, no bug found

- **`0004_staff_self_read.sql`, `0005_void_approval_role.sql`,
  `0006_audit_log_insert.sql`, `0008_addons_universal.sql`** — all correct,
  no gaps. `products_manager_write` RLS independently confirms the
  menu-admin `canEditPrice` UI flag is backed by a real server-side
  manager+ guard, not just cosmetic.
- Void actions don't write to `audit_log` (only status-change transitions
  through `advance_order_status` do) — not flagged as a bug, since the
  order's own `void_reason`/`void_approved_by`/`voided_at` columns already
  serve as that record; just noting the asymmetry.
