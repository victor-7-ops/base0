# AUDIT-14 — checkout, Telegram messaging, lib/orders.ts

## Checked, no bug found

- **`src/lib/orders.ts`** — `advanceOrderStatus` is a thin, correct wrapper; `p_staff_id` is
  accepted but genuinely unused server-side (confirmed in AUDIT-9), harmless.
- **`checkout/page.tsx`** — slot/location lookups correct, cart cleared only after a real
  order id comes back, Telegram notify is deliberately fire-and-forget so a Telegram hiccup
  never blocks the customer's own confirmation. That design choice is exactly what surfaces
  the finding below.
- **`notify-order/route.ts`**'s notify-token logic (AUDIT-4 M-2) — correctly single-use,
  correctly checks Telegram's own `result.ok` and returns the real error. The only gap is
  that nothing downstream ever reads that error (see finding).

## Finding — unescaped customer input breaks Telegram Markdown, silently (medium, not fixed)

`buildOrderMessage` (`src/lib/telegram.ts`) interpolates `order.customer_name` straight into
a string sent with `parse_mode: 'Markdown'`. `customer_name` is a fully free-text field on
the public checkout form (`checkout/page.tsx`'s `name` input, no character restriction). A
customer typing a name containing `_`, `*`, `` ` ``, or `[` — not unusual (`Jo_Ann`, `Cafe*Boy`,
a name with brackets) — breaks Telegram's Markdown parser for that message.

The failure is invisible at every layer:
- `notify-order/route.ts` does check `result.ok` and returns the real error... but
  `checkout/page.tsx` calls it with `.catch(() => {})` and never reads the response body on
  success either — the one place that detects the failure throws the information away.
- The webhook route's `editTelegramMessage`/`answerCallback` (`src/lib/telegram.ts`) don't
  check Telegram's response at all — every later status update for that same order (accepted,
  paid, ready...) re-sends the same broken name and fails the same way, forever, with nothing
  logged anywhere.

Net effect: an order placed under a name with one of those four characters never shows up in
the staff Telegram group at all — not on creation, not on any later status change — and no one
is ever told why. The only sign is a barista eventually checking the dashboard and noticing an
order they never got pinged about.

**Not fixed** — straightforward fix is escaping Telegram's Markdown special characters
(`_*[]()~\`>#+-=|{}.!`) in `customer_name` and item names before interpolating, in
`buildOrderMessage` itself (one place, covers both the webhook and notify-order paths). Low
risk, no schema change — flagging rather than guessing you want it built without asking,
consistent with how every other finding this session has gone, but this one's cheap enough to
just say yes to.
