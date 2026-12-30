# AUDIT-7 — full re-sweep

Advisors re-checked (security + performance): no new findings, same known
set from AUDIT-4/5/6 (SECURITY DEFINER functions intentionally public —
`public_*` RPCs and `is_staff_at_least`/`loyalty_standing` for staff —
and the leaked-password toggle, still needs your hand in the dashboard).

Migration files on disk match cloud's applied list, except one gap:
`0022_receipts_bucket_limits.sql` was applied directly via SQL (a
`storage.buckets` UPDATE, not DDL) rather than through `apply_migration`, so
it's not in `supabase_migrations.schema_migrations`. The file is correct and
on disk — a fresh clone replays it fine — it just isn't tracked as "already
run" the way the others are. Cosmetic, not a bug; noting it so nobody goes
looking for why 0022 isn't in the cloud history list later.

Repo-wide grep for the usual red flags (`any`, empty `catch {}`,
`parseFloat`/`toFixed` near money, stray `console.log`, service-role key
outside `.env.example`) — all clean except one.

## Finding — `cart.ts`'s `catch {}` is a literal rule violation (low)

`src/lib/cart.ts:21` — `readCart()` wraps `JSON.parse` in a bare
`catch { return []; }`. CLAUDE.md rule: "No silent `catch {}`." This is
exactly that pattern. In practice it's low-stakes — corrupted
`localStorage` just drops back to an empty cart, no money or security path
— but it's worth at least a one-line `console.warn` so a genuinely corrupted
cart isn't invisible. Not fixed; flagging since the rule is explicit.

## Checked, no bug found

- **`src/lib/cart.ts`** — client-only display cache; prices are never
  trusted from it (`public_place_order` revalidates server-side), so a
  tampered cart can't under-pay.
- **`src/lib/money.ts`** — centavos-only throughout, `assertCentavos` at
  every boundary, `parsePeso` rejects malformed input rather than
  defaulting to 0.
- **`src/lib/orders.ts`** (`advanceOrderStatus`) — thin, correct wrapper;
  matches rule 5 (checks the returned row count, treats 0 as a normal
  no-op).
- **`src/lib/supabase/client.ts`** — anon key only, matches `server.ts`;
  no service-role client anywhere in the repo.
- **`src/app/checkout/page.tsx`** — location query already has the
  `kind='shop'` filter (this file was fine all along; it just wasn't the
  copy-pasted pattern the four buggy files shared). Client-side slot
  capacity is cosmetic only — `public_place_order` re-checks capacity
  server-side (Phase 3 task 5), so a stale client view can't overbook.
- **`src/app/order/[orderId]/page.tsx`** — trivial params wrapper.
- **`src/app/order/[orderId]/OrderStatus.tsx`** — every order status has a
  matching UI branch (placed/declined/expired/accepted+pending/accepted+
  rejected/paid/preparing/ready/collected); 10s poll via `public_get_order`
  (anon-callable by design, keyed on an unguessable UUID — same reasoning
  AUDIT-4 already signed off on).
