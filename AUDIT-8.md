# AUDIT-8 — middleware, public pages, locations

## Finding 1 — no `middleware.ts` existed at all (high, fixed)

`src/lib/supabase/server.ts` has always said, in its own comment: "Called
from a Server Component; the middleware refreshes the session instead."
There was no `middleware.ts` anywhere in the repo. Server Components can't
write cookies back to the browser (that's exactly why that file's `setAll`
is wrapped in a swallowed `try {} catch {}`), so a refreshed access token
never reached the browser. With Supabase's default rotating refresh
tokens, the *next* request reuses an already-spent refresh token and fails
— a staff member gets silently logged out mid-shift instead of staying
signed in, with no error that points at the cause.

**Fixed:** added `src/middleware.ts` using the standard `@supabase/ssr`
pattern — calls `supabase.auth.getUser()` on every request (excluding
static assets/images) and writes any refreshed cookies onto the response.
Verified live: `/admin` 500'd once on the very first compile (stale
`.next` cache from adding middleware fresh, not a code issue — cleared
`.next` and restarted), then loaded normally, still signed in as the test
barista.

## Finding 2 — homepage still says online ordering is "coming soon" (medium, not fixed)

`src/app/page.tsx:56` — "Online ordering is coming soon — pay by GCash at
pickup for now." This is pre-Phase-2 copy. Phase 2 built the actual thing:
cart, checkout, GCash-before-pickup, Telegram notify, all working and
audited. The homepage is telling customers the opposite of what's true —
undersells the feature and may confuse someone who's used it before.
Simple copy fix once you're ready to point customers at it (prices and
GCash details go in `/admin/settings` first).

## Finding 3 — sold-out drinks can still be ordered online (high, not fixed)

Read `public_place_order` in full. It checks `products.archived` on every
line item, but never touches `location_products.available` — the same
table `/menu` reads to grey an item out and show "Sold out today" to a
browsing customer. The sold-out check is purely cosmetic: it stops someone
clicking through from the listing page, but:

- `/menu/[productId]` for a sold-out product has no sold-out awareness at
  all — the add-to-cart form renders normally (no query against
  `location_products` on that page, no disabled state in `DrinkAddForm`).
- Even without visiting that page, nothing stops a cart item already added
  before the drink sold out (or a replayed/forged RPC call) from reaching
  `public_place_order`, which would happily accept it, charge for it, and
  hand it to Telegram/the queue as a normal order.

This directly contradicts the homepage's own pitch — "We confirm your
order first, then ask for payment — so you never pay for something we've
run out of" — and the whole reason the sold-out toggle exists in
`/admin/menu`.

**Not fixed yet** — this needs a migration (`public_place_order` gains a
`location_products.available` check per line, raising the same kind of
`exception` it already does for a fully-booked slot) plus a small
`/menu/[productId]` fix to grey out and disable adding when sold out.
Flagging before touching the money-path function, per CLAUDE.md's "stop
and ask" on anything schema.

## Checked, no bug found

- `src/app/menu/page.tsx` — location query already correct
  (`kind='shop', active=true`), sold-out items correctly greyed with no
  link, availability read from `location_products` as designed.
- `src/app/cart/page.tsx` area not separately re-read this pass (already
  covered by `cart.ts`'s audit in AUDIT-7); nothing new found.
- `src/app/admin/locations/LocationsPanel.tsx` — matches AUDIT-5's
  already-documented timezone-conversion fragility (finding 3, still
  unfixed, still low priority); no new issue. A new pop-up gets no
  `location_products` rows, but pop-ups aren't used by the online
  menu/checkout flow (that's always the `kind='shop'` location), so this
  doesn't currently matter — only relevant if pop-ups are ever wired into
  online ordering later.
