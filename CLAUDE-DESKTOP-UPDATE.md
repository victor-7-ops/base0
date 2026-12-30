# Base 0 — status update for Claude Desktop

Paste this whole file into Claude Desktop as the prompt.

---

I'm building Base 0, a coffee shop ordering/ops system, in a local Claude Code
session. Phases 1–3 are built and live on Supabase cloud project `bcshegvplnemjzcejwxt`:
counter kiosk, barista queue, payments, day close, loyalty, menu admin,
locations, settings, public web ordering (home/menu/cart/checkout/order
status), and Telegram staff notifications with accept/decline/approve buttons.

Since then I've had Claude Code run 15 rounds of "audit everything again" —
read every source file and every RLS policy against CLAUDE.md's own rules
(money as integer centavos, server-side pricing, RLS never bypassed, every
status change through `advance_order_status`, every order gets a payment row,
void approval rules, mobile number optional). Real bugs found and fixed, in
order:

- **AUDIT-11**: `payments` table was missing from the realtime publication
  (GCash receipts never pushed live to the queue screen since the feature was
  built) — fixed. `gcash-qr` storage bucket had no size/mime limit — fixed.
  Kiosk and manual-order creation trusted client-held prices with no
  server-side floor — fixed by moving order creation into a `SECURITY DEFINER`
  RPC (`staff_create_order`) that re-prices everything server-side, with
  direct INSERT revoked on `orders`/`order_items`/`order_item_addons`.
- **AUDIT-12**: every "who did this" field (void approver, payment taker,
  receipt approver, loyalty redeemer, day-close closer) was client-supplied,
  not server-verified — a barista who knew an owner's staff id could forge an
  owner's void approval. Fixed by moving all six actions into
  `SECURITY DEFINER` RPCs that derive the real staff id from `auth.uid()`
  server-side; day close also now recomputes its entire totals from
  `orders`/`payments` instead of trusting the client's summary object.
- **AUDIT-13**: `location_products.sold_out_by` had no RLS `with_check`
  (same identity-forgery class, lower stakes — cosmetic field) — fixed.
  `/admin/payments` skipped the staff-row redirect every other admin page has
  — fixed (harmless in practice, RLS already blocked it).
- **AUDIT-14**: customer's free-text name on checkout gets interpolated into
  a Telegram message with no Markdown escaping — a name with `_`, `*`,
  `` ` ``, or `[` silently breaks that order's notification, forever, with
  nothing logged anywhere. Fixed by escaping Telegram's legacy-Markdown
  special characters in `buildOrderMessage`.
- **AUDIT-2, 3, 5–10, 15**: schema/migration consistency, security advisors,
  every admin screen, kiosk, public customer pages, lib helpers, Telegram
  webhook, locations admin, cart — all read and checked clean, a handful of
  smaller things fixed along the way (timezone bug in pop-up close time,
  stock deduction wiring, order expiry, multi-location query gaps).

Every source file in the app has now been read at least once. Current state:
no known bugs, no open AUDIT findings.

**Still outstanding, not yet done:**
- Real GCash account name/number + QR code (currently placeholder test data)
- Real Telegram bot token + `setWebhook` call (no public URL yet)
- Vercel project + environment variables + domain — nothing deployed
- Delivery and events features — zero UI, scope never decided
- Supabase Auth leaked-password-protection toggle — needs manual dashboard
  action, no API for it

**What I want from you:** given everything above, what should the next phase
be? Specifically: is it time to deploy to Vercel and go live with real GCash/
Telegram credentials, or is there more to build first? If there's more to
build, what's the highest-value next piece — delivery, events, something in
the existing screens, or something I haven't thought to ask about?
