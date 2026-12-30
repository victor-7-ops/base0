# AUDIT-10 — LocationsPanel fix + remaining triggers

## Fixed — LocationsPanel timezone bug (AUDIT-5 finding 3)

`addPopup()` built `live_until` and the new `opening_hours` row from
`new Date(now.toLocaleString('en-US', {timeZone:'Asia/Manila'}))` — this
parses the Manila-formatted string back using the *browser's own*
timezone, so it was only ever correct on a device already set to
Philippine time. Manila has no DST, so a fixed `+08:00` offset is exact.

**Fixed:** now reads Manila's actual year/month/day/hour/minute/weekday via
`Intl.DateTimeFormat(..., {timeZone: 'Asia/Manila'})` and builds the
instant directly as `${date}T${closeTime}:00+08:00` — no dependency on the
device's own clock/timezone setting at all. Verified via the exact
computation in the live app: typing `14:30` for a popup's close time
produces a UTC timestamp that converts back to exactly 2:30 PM Manila,
regardless of the browser's own timezone.

## Checked, no bug found

- **`deduct_stock_for_order()`** — correct recipe-based deduction and
  `stock_movements` ledger insert, scoped to `tracking = 'deducted'` items
  only.
- **`trg_reset_availability_on_close` → `reset_daily_availability()`** —
  correctly wired as an `AFTER INSERT` trigger on `day_closes`. One minor
  note: it resets `location_products.available` globally across every
  location, not scoped to the location that just closed. Harmless today
  (day close only has meaningful support for one location — the same
  known gap as the four-file `.limit(1).single()` issue from AUDIT-6) but
  would reset a pop-up's sold-out flags the moment the shop closes its own
  day, or vice versa, once day close is ever made location-aware. Not
  fixing now — same root cause as the already-known multi-location gap,
  no separate action needed until that's addressed.
- **`src/app/admin/login/page.tsx`** — the `next` redirect target is
  constrained to exactly `/admin` or `/kiosk` before it ever reaches the
  hidden form field, so there's no open-redirect path through it. Standard
  Supabase password auth, no issues.
