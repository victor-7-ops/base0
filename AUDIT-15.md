# AUDIT-15 — locations admin, cart page

## Checked, no bug found

- **`LocationsPanel.tsx` / `locations/page.tsx`** — manager+ gated at the page (redirects
  barista) and backed by real RLS (`locations_manager`, manager+) for both the insert and the
  active toggle, same pattern confirmed clean in AUDIT-13. The Manila-timezone fix from
  AUDIT-10 is still correct.
- **`cart/page.tsx`** — pure localStorage display, no writes, no trust boundary. Prices shown
  are display-only; `public_place_order` already re-prices everything server-side (fixed
  pre-AUDIT-11), so nothing here can be tampered to change what's actually charged.

## Note, not a bug

`addPopup` doesn't check for an already-live pop-up before creating another — a manager could
end up with two active pop-ups plus the shop at once. Nothing in the codebase currently
queries "the one active pop-up" assuming there's only one (every location-scoped query filters
`kind='shop'` specifically, confirmed across kiosk/queue/close/manual in earlier audits), so
this has no actual failure mode today. Worth a UI nudge if multiple pop-ups ever becomes a real
scenario, not worth a fix on its own.

Nothing to build this round.
