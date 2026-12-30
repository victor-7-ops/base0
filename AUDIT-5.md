# AUDIT-5 — screens AUDIT-4 skipped

**Scope:** `OrderStatus.tsx`, pop-up locations (`LocationsPanel.tsx`), delivery, events — flagged in BUILD-PHASE-3.md as not covered by the prior audit.

## Finding 1 — Receipt images are unviewable by staff (functional bug, high)

`receipts` storage bucket is **private** (`public: false`, confirmed via
`storage.buckets`). Both the upload (`OrderStatus.tsx`) and the staff viewer
(`QueueBoard.tsx:362-364`) call `getPublicUrl()` and render that URL directly
as `<img src=...>` / a link.

Confirmed live: fetching that public URL pattern returns `400`. The entire
point of the receipt-approval screen — staff looking at the GCash screenshot
before approving — currently shows a broken image. Staff can still approve
blind (reference number only), which defeats the feature.

**Fix:** keep the bucket private (it should stay that way — these are
customer payment screenshots), and have the staff-side fetch a **signed URL**
(`createSignedUrl`, short expiry) when rendering `receipt_url` instead of
`getPublicUrl`. The `receipts_staff_read` RLS policy already exists and is
correctly scoped (`is_staff_at_least('barista')`) — only the client code is
wrong.

## Finding 2 — `receipts` bucket has no size or mime-type limit (medium)

`file_size_limit: null`, `allowed_mime_types: null`. The insert policy
(`receipts_anon_insert`) has no auth requirement at all beyond
`bucket_id = 'receipts'` — any anonymous caller, with or without a real
order, can upload arbitrarily large or arbitrarily typed files, unbounded,
forever. This is a storage-cost/DoS vector independent of whether the order
exists — nothing ties the upload to `public_submit_receipt`'s own checks.

**Fix:** set `file_size_limit` (a GCash screenshot is a few hundred KB — 5MB
is generous) and `allowed_mime_types` (`image/*`) on the bucket itself, not
just the client's `accept="image/*"`, which is cosmetic only.

## Finding 3 — Pop-up close time uses a fragile timezone conversion (low-medium)

`LocationsPanel.tsx:32-36` computes `live_until` with
`new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Manila' }))` — a
common but incorrect pattern: it produces a `Date` whose wall-clock fields
are Manila's, but `.setHours()`/`.toISOString()` on it apply the **browser's
own** timezone offset, not +8. If the manager's device isn't itself set to
Philippine time, the stored `live_until` (and the `opening_hours` row
alongside it) will be off by whatever that offset difference is. Currently
works only because staff devices happen to be in-country.

**Fix:** compute Manila time without relying on the browser's local offset —
either send only `closeTime` (a time string) to a small RPC that does the
date math in Postgres (`timezone('Asia/Manila', ...)`, which rule 4 of
CLAUDE.md already says is the source of truth for this), or use a
timezone-aware library. CLAUDE.md's own rule — "match it rather than
converting in the app" — already names the fix.

## Finding 4 — Stale pop-ups stay listed as "On" after they close (low, cosmetic)

A pop-up's `live_until` passing already stops it taking orders
(`location_is_open` checks this, Phase 3 AUDIT-4 L-1/H-fix held). But
`LocationsPanel` never reflects that — the toggle still shows "On" and the
"live until HH:MM" label still shows yesterday's time, with no indication the
pop-up is actually closed. Not a correctness bug (orders are genuinely
blocked), just a confusing admin screen the day after a pop-up ran.

**Fix:** compute and show an "expired" state client-side when
`live_until < now`, or auto-set `active = false` via the same cron that
expires unpaid orders.

## Delivery and events: no UI exists

`delivery_zones` and `delivery_details` tables exist in the schema; no route,
component, or RPC references them anywhere in `src/`. Same for events — no
table, no UI. Both are schema/plan only, explicitly out of scope until Phase
2's Task 8 (delivery) and a future events phase are picked up. Nothing to
audit yet because nothing was built — confirmed, not assumed.

## Not checked this pass

RLS policies on `delivery_zones`/`delivery_details` themselves — low
priority since nothing reads or writes them yet; worth a look once delivery
is actually built, not before.
