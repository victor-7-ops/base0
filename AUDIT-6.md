# AUDIT-6 — remaining admin screens

Covers: Payments, Void, Manual order, Loyalty, Menu, End of day, Settings,
Locations (sanity-only — already audited in AUDIT-5).

## Finding 1 — Four screens pick an arbitrary location, not the shop (high, now-latent)

```
src/app/admin/close/page.tsx:24
src/app/admin/manual/page.tsx:27
src/app/admin/menu/page.tsx:25
src/app/kiosk/page.tsx:31
```

All four do:

```ts
await supabase.from('locations').select('id').limit(1).single();
```

No `.eq('kind', 'shop')`, no `.eq('active', true)`, no ordering. Right now
it's harmless — one location exists. But `/admin/locations` (Phase 2 task 9)
exists specifically to let a manager add a pop-up, and the moment a second
`locations` row exists, which of these four is picked is whatever order
Postgres feels like returning — not guaranteed to be the shop. Concretely:
day close could post to the pop-up's `day_closes` row, the kiosk could sell
against the pop-up's stock/menu, manual orders could get attributed to the
wrong location.

`src/app/admin/settings/page.tsx:31-36` does this correctly
(`.eq('kind','shop').eq('active', true)`) — same fix, four places.

## Finding 2 — "Gave it free" never advances the order (high)

`LoyaltyPanel.tsx:34-54` (`gaveItFree`) inserts a `loyalty_redemptions` row
and a `payments` row (method `cash`, state `approved`, 0 cents) directly —
it never calls `advance_order_status`. Every other path that approves a
payment (`recordPayment`, `approveReceipt`, the Telegram webhook) moves the
order `accepted → paid → preparing` in the same action. This one doesn't.

A free 10th drink, redeemed here, leaves its order sitting in "waiting on
payment" in the queue forever — the barista has to notice and there's no
other button that fixes it, because `advance_order_status`'s guarded
`from`/`to` transitions mean nothing else will move it either.

**Fix:** after the payment insert succeeds, call the same two
`advance_order_status` transitions `recordPayment` does (`accepted→paid`,
`paid→preparing`), same as every other approval path.

## Finding 3 — `orders.is_loyalty_free` is never set (medium, silent reporting gap)

Searched the whole repo: nothing writes `true` to this column, ever — not
`LoyaltyPanel`, not a trigger, nothing. It's `default false` from
`0001_schema.sql` and stays that way.

Two places read it expecting it to sometimes be `true`:
- `close/page.tsx:54` — `loyaltyFree = orders.filter(o => o.is_loyalty_free)`,
  feeding `DayClosePanel`'s "Free on loyalty" row. **Always shows 0**, even on
  a day free drinks were actually given — the ₱0 payment row exists, but
  nothing ties it back to the order.
- `PaymentsLedger.tsx:35` (`outcomeOf`) — a redeemed order's payment row
  falls through to `'cash'` (₱0, unlabeled) instead of showing as `'Free'`.

Same class of bug as the `method='online'` one from AUDIT-4/Phase 3: the
money is right, the *label* on it is silently wrong, and nobody would notice
without specifically looking for a free drink that was actually given.

**Fix:** in the same `gaveItFree` action, `update orders set
is_loyalty_free = true where id = o.id` alongside the payment insert.

## Finding 4 — loyalty_standing() blind to its own screen's main user (high, found verifying fix #2)

Discovered while testing the fix above. `loyalty_standing()` is plain SQL
(invoker rights), and reads `store_settings.loyalty_orders_needed` — a table
whose only policy (`settings_manager`) requires manager+ for every command,
SELECT included. A barista calling it got `needed = null`, so
`count % needed` evaluated to `null`, and `free_due` rendered as `false` on
the client (`?? false`). The Loyalty screen's "FREE DUE" trigger, the entire
reason the screen exists, never fired for a barista — confirmed live: with
10 stamps on a test mobile, the screen showed a plain "10th order" pill with
no badge and no action buttons until this was fixed.

Also revoked `anon` execute — nothing customer-facing calls this function,
and it let anyone probe any mobile number's order count.

**Fix applied:** `SECURITY DEFINER` + pinned `search_path` (it only returns
an aggregate count and one settings number, not the settings row), execute
revoked from `anon`/`public`, granted to `authenticated`. Migration
`0023_loyalty_standing_fix.sql`. Verified live: same 10-stamp test mobile
now shows "10th order · FREE DUE" with working buttons.

## Checked, no bug found

- **Payments ledger** (`PaymentsLedger.tsx`, `payments/page.tsx`) — correct
  filters, correct `gcash_receipt` method everywhere (no stale `'online'`
  outside one dead type-union member). No access gating beyond "signed in"
  though — any barista can see the full ledger; not flagged since nothing in
  the build docs restricts it.
- **Void** (`VoidPanel.tsx`, `void/page.tsx`) — owner-gate matches the DB
  trigger, no gaps found.
- **Manual order** (`ManualOrderForm.tsx`) — correct, aside from sharing
  Finding 1's location bug. Doesn't check `location_products.available`
  before letting staff add a sold-out item — likely intentional (staff
  override), not flagged as a bug.
- **Settings** (`SettingsForm.tsx`, `settings/page.tsx`) — location query is
  already correct here. `opening_hours` upsert works correctly: its primary
  key is the composite `(location_id, day_of_week)`, which is exactly what's
  passed, so the default `.upsert()` (no `onConflict` needed) updates in
  place rather than duplicating rows, as first suspected and then ruled out
  by checking the live constraint.
