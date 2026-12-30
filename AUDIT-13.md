# AUDIT-13 — payments ledger, menu admin, settings

## Checked, no bug found

- **`PaymentsLedger.tsx`** — pure read/filter/export over server-fetched rows, no writes. Clean.
- **`SettingsForm.tsx`** / **`MenuTable.tsx`'s price edit** — the `isOwner`/`canEditPrice` client flags
  looked like the same spoofable-UI-gate pattern as AUDIT-12, but checked: every write they
  gate (`staff` rename, `store_settings`, `locations`, `opening_hours`, `capacity_bands`,
  `products` price) has a real server-side RLS policy requiring owner or manager+. The client
  flags are cosmetic on top of a real guard, not the guard itself. No bypass.
- **`audit_log` insert** in `MenuTable.savePrice` — also looked spoofable (client-supplied
  `staff_id`), but `audit_manager_insert`'s RLS `with_check` already requires
  `staff_id = (select id from staff where auth_user_id = auth.uid())` — forging someone else's
  name on a price-change log entry already fails today, independent of AUDIT-12's RPC work.

## Finding — `location_products.sold_out_by` is unguarded (low, not fixed)

`MenuTable.toggleAvailable` writes `sold_out_by: staffId` straight from the client, same
pattern as AUDIT-12's five fields — but `availability_staff_write` RLS has no `with_check` at
all, so any barista+ could, in principle, mark a drink sold out and attribute it to a
different staff id. Unlike the AUDIT-12 fields, this isn't a money or approval gate — it's a
"who toggled this" label purely for the admin's own reference, with no reconciliation or
fraud angle riding on it. Flagging for completeness rather than treating it as the same
severity; probably not worth an RPC on its own.

## Finding — `/admin/payments` skips the staff gate every other admin page has (low, not fixed)

Every other admin page does the standard `auth.getUser()` → look up the `staff` row → redirect
to `/admin/login` if none exists. `payments/page.tsx` only checks `auth.getUser()` and renders
straight through. Harmless in practice — RLS (`payments_staff_select`, barista+) returns zero
rows to a signed-in non-staff account, so nothing leaks — but it's the one page that would show
a blank ledger instead of bouncing a non-staff account to login, unlike every sibling page.
Cosmetic inconsistency, not a data exposure.

Both findings are low severity and neither touches money, so flagging rather than building —
your call on whether either is worth a fix.
