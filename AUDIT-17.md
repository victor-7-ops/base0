# AUDIT-17 — 2026-12-30

Scope: full pass (security advisors, test suite, tsc, `next build`, new-session code review of Sentry/privacy/RLS-fix work).

## Findings, most consequential first

### 1. `next build` had never actually passed — fixed (commit cc21f8d)

Six files had real TypeScript errors (mostly untyped Supabase `.rpc().single()`
results defaulting to `{}`, one implicit-`any` in middleware's cookie
callback). `tsc --noEmit` surfaced them (28-line baseline, tracked since
Phase 4), but nobody had actually run `next build` end-to-end since — it
fails on the **first** type error it hits and stops, so this had to be
fixed one file at a time, six rebuilds in a row:

- `src/middleware.ts` — cookie `setAll` callback annotated with `CookieOptions`.
- `src/app/admin/loyalty/page.tsx` — `loyalty_standing` RPC result typed.
- `src/app/api/telegram/notify-order/route.ts` — `public_get_order` RPC result typed as `TelegramOrder`.
- `src/app/api/telegram/webhook/route.ts` — same.
- `src/app/menu/[productId]/page.tsx` — `product.categories` join cast via `unknown` (postgrest's default array shape vs. the actual single-object runtime shape, no generated types wired).
- `src/app/stakeholder/page.tsx` — `stakeholder_sales_summary` and `stakeholder_day_closes` RPC results typed.

**This would have failed outright on the first Vercel deploy (Task 7).**
`tsc --noEmit` passing was never a stand-in for `next build` passing — they
checked different things and nobody had run the second one since these
files existed. Confirmed now: 9/9 tests pass, `tsc --noEmit` is 0 errors,
`next build` compiles and type-checks clean.

### 2. Real bug found and fixed while fixing the above: kiosk quantity badge never worked

`src/app/kiosk/KioskApp.tsx`: `const qty = lines[p.id] ?? 0` returned the
whole `{ quantity, addons }` line object, not the quantity. At runtime this
silently coerced to `NaN` in the `qty > 0` comparisons, so the gold border
and "N added" aria-label on a tapped product tile never lit up correctly —
since Phase 2/3, whenever this screen shipped. Fixed to `lines[p.id]?.quantity ?? 0`.

### 3. Security advisors — clean, nothing new

`get_advisors(security)`: 8 `anon_security_definer_function_executable`,
22 `authenticated_security_definer_function_executable`, 1
`auth_leaked_password_protection`. Same categories as every prior audit —
every listed function has its own internal `is_staff_at_least` check;
leaked-password protection is the known dashboard-only toggle. No new
findings.

### 4. Sentry PII scrubbing — one real gap, not fixed (flagging only)

`sentry.server.config.ts`'s `scrubPII()` walks object keys and redacts
anything matching `/mobile|receipt_url|receipt_path/i`. It does **not**
scrub a phone number or receipt path if it's interpolated directly into a
log/breadcrumb **message string** (e.g. `console.error('order for 0917...')`)
rather than passed as a structured field. A grep of current `console.error`/
`console.log` call sites in this codebase found none that do this today —
so there's no live leak — but the scrubber itself doesn't defend against it
if one gets added later. Worth a one-line regex scrub of `event.message` and
breadcrumb `.message` text too, next time Sentry config is touched. Not
urgent enough to block anything.

### 5. Privacy page / RLS fix — reviewed, no issues found

`/privacy` page and checkout link: correct, matches what's actually
collected. The `is_staff_at_least` anon-grant migration (0048) and its
regression test (`tests/anon-rls.test.js`): correct, verified end-to-end
again this pass (anon-rls test is the first one in the 9/9 suite above).

## Net result of this audit

- 2 real bugs fixed (never-passing build, kiosk badge) — commit `cc21f8d`, pushed.
- 1 minor gap flagged for later (Sentry message-string scrubbing) — not fixed, not urgent.
- Everything else already documented in GAP-REGISTER.md / RUNBOOK.md confirmed still accurate.
