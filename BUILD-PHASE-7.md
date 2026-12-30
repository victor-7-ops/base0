# BUILD-PHASE-7 — separate data/logic from presentation

**This is a structural refactor. Not a rewrite, not a redesign.**
No new features. No schema changes. No migrations. No visual changes of any kind
until every milestone is complete and verified. A milestone that changes behaviour
has failed its own goal.

---

## What's actually there

Measured on the live tree, 2026-12-30: 39 `.tsx` files under `src/app`, **30 of
them call `.from(...)` or `.rpc(...)` inline.** The existing `src/lib` layer is
`cart.ts`, `money.ts`, `orders.ts`, `payments.ts`, `void.ts`, `telegram.ts`,
`database.types.ts`, `supabase/{client,server}.ts`.

The mixing follows one consistent pattern, which is the thing that makes this
tractable:

- **Server Components** (`page.tsx`, no `'use client'`) do **reads** with
  `.from(...)` and pass data down as props. 17 files.
- **Client Components** do **mutations** with `.rpc(...)`, plus some of their own
  reads and all the realtime subscriptions. 13 files.

So this is not one refactor, it's two, with different shapes. And one component —
`admin/void/VoidPanel.tsx` — already does it right: it takes props and calls
`lib/void.ts`, with no Supabase call of its own. That file is the target pattern;
the rest should end up looking like it.

The heaviest mixed files, by line count: `QueueBoard` 515, `KioskApp` 505,
`SettingsForm` 326, `InventoryTable` 281, `RecipeEditor` 236, `MenuTable` 232,
`DayClosePanel` 220, `ManualOrderForm` 216, `checkout/page` 208,
`OrderStatus` 206.

---

## The boundary

Four directories under `src/lib`. Nothing in `src/app` may import
`supabase/client` or `supabase/server` directly once this is done.

```
src/lib/
  queries/     server-side reads, called from Server Components
  actions/     mutations — one named function per RPC, called from Client Components
  hooks/       client-side state: realtime subscriptions, client reads
  (existing)   money.ts, cart.ts — pure helpers, unchanged
```

`orders.ts`, `payments.ts` and `void.ts` are absorbed into `actions/` — they are
already the right idea, just incompletely applied.

**Rule for components after the refactor:** a component receives data as props or
from a hook, and calls named actions. It never constructs a query, never names a
table, never names an RPC.

### Server Components vs Client Components

These get different treatment, and conflating them is the main way this refactor
goes wrong.

**Server Components → `queries/`.** Each page's reads become one async function
that takes the server Supabase client and returns shaped data:

```ts
// lib/queries/queue.ts
export async function getQueueForLocation(sb: SupabaseClient<Database>, locationId: string) { ... }
```

The page calls it and passes the result down. The function stays server-only —
it's called in the request scope where cookie-based auth and RLS already work.
Nothing about auth moves.

**Client Components → `actions/` + `hooks/`.** Mutations become named functions
that take the browser client:

```ts
// lib/actions/payments.ts
export async function recordPayment(sb: SupabaseClient<Database>, input: RecordPaymentInput): Promise<RecordPaymentResult> { ... }
```

Realtime subscriptions become hooks (`useOrderQueue`, `usePendingReceipts`) that
own the channel lifecycle — subscribe, update, clean up — and return data plus
status. `QueueBoard` currently manages two channels inline; that logic is the
single biggest win in the whole phase.

**Deliberately NOT doing: converting mutations to Server Actions.** It's the
idiomatic App Router answer and it is tempting here. It also moves where
authentication happens, which is a behaviour change in the exact layer this phase
is forbidden from touching, and it would invalidate the "same RLS" guarantee that
makes each milestone verifiable. Keep mutations client-side, calling the same RPCs
through the same browser client with the same cookie auth. Server Actions can be
their own phase later, once the boundary exists and makes that migration a
one-file-at-a-time change instead of a rewrite.

---

## Types: the existing ones are nearly enough

`database.types.ts` is generated from the live schema and gives row and RPC types.
Don't build a parallel type system on top of it — that's a second source of truth
that drifts the first time a migration lands.

Two additions, both small:

1. **Export a named return type per query**, derived rather than hand-written:
   ```ts
   export type QueueOrder = Awaited<ReturnType<typeof getQueueForLocation>>[number];
   ```
   Components import `QueueOrder` instead of re-describing the shape inline. One
   source of truth, and it updates itself when the query changes.

2. **Named input and result types for actions** where a mutation returns more than
   success or failure — `recordPayment` already returns `{ approved, orderMoved }`,
   and that contract should be a type rather than an inline object.

That's it. No DTOs, no mappers, no domain layer. The generated types plus derived
query types cover it.

---

## Enforce the boundary, don't just document it

Add a check that fails when the boundary is violated, or this decays within a
month:

```json
// package.json
"lint:boundary": "! grep -rn '\\.from(\\|\\.rpc(' src/app --include='*.tsx' --include='*.ts'"
```

Plus `no-restricted-imports` in ESLint banning `@/lib/supabase/client` and
`@/lib/supabase/server` from `src/app/**`. Add both at Milestone 1 with an
allowlist of the not-yet-migrated files, and shrink the allowlist as each
milestone lands — so the check is green throughout and the remaining debt is
visible in one file.

API routes (`app/api/telegram/*`) are excluded from the component rule — they are
backend, not presentation. They should still move their logic into `lib/`, but
that's Milestone 9, not a violation of the component boundary.

---

## Verification, after every milestone

Non-negotiable, and it runs per milestone, not at the end.

**A. `npm test` at 21/21.** The refactor touches no SQL, so a failure means the
refactor broke something — there is no other explanation available. That property
is what makes the suite a usable gate here.

**B. Manual walkthrough of that screen's full flow in the browser**, confirming it
behaves exactly as before. Not "it loads" — the whole flow: the reads render the
same data, every button does what it did, errors surface the same way, realtime
still pushes.

**C. `tsc --noEmit` clean and `next build` clean.** Build included, because it has
already caught errors `tsc` alone did not surface.

**D. For money-path milestones only (7 and 8):** re-verify a day close against
hand arithmetic afterwards.

A milestone with A, C and D green but no manual walkthrough is not done. Record
the walkthrough in the commit message — what you clicked, what you saw.

---

## Milestones

Ordered by risk, lowest first. Each is small enough to verify in one sitting and
to revert cleanly if it goes wrong.

### Milestone 1 — Scaffolding, no screen changes
Create `lib/queries/`, `lib/actions/`, `lib/hooks/`. Move `orders.ts`,
`payments.ts`, `void.ts` into `actions/` with no logic changes, updating imports.
Add the boundary lint with the full current allowlist. Add the derived-type
pattern on one existing function as the reference.

**Acceptance:** no component file changed except imports. A, C green. Boundary
lint runs and passes with the allowlist. No walkthrough needed — nothing
user-facing moved.

### Milestone 2 — Read-only server pages
`admin/stuck`, `admin/void/page`, `admin/payments`, `stakeholder`. All reads, the
mutations already live in panels. Smallest possible first step with real screens.

**Acceptance:** A, B, C green per screen. Four files out of the allowlist. Each
screen renders byte-identical data to before — compare against a screenshot taken
first.

### Milestone 3 — Remaining server-page reads
`admin/page`, `admin/close/page`, `admin/locations/page`, `admin/menu/page`,
`admin/recipes/page`, `admin/inventory/page`, `admin/loyalty/page`,
`admin/manual/page`, `admin/settings/page`, `kiosk/page`, `menu/page`,
`menu/[productId]/page`, `page.tsx`.

Thirteen files, all the same mechanical transformation. Split into two or three
commits by area if it gets unwieldy, but it's one milestone because the risk
profile is identical across them.

**Note:** `admin/page.tsx` calls `expire_unpaid_orders` on load. Move the call
into `actions/`, do not remove it, and do not revoke its grant (see Phase 5
corrections).

**Acceptance:** A, B, C green. Every server page's reads live in `queries/`. The
only remaining allowlist entries are client components.

### Milestone 4 — Admin panels, no money
`LocationsPanel`, `MenuTable`, `RecipeEditor`. Mutations on reference data —
wrong behaviour here is visible immediately and costs nothing.

**Acceptance:** A, B, C green. Create, edit and archive each entity type through
the UI and confirm the rows change as before.

### Milestone 5 — Inventory and settings
`InventoryTable` (3 RPCs), `SettingsForm` (8 `.from` calls — the most
table-coupled file in the app).

**Acceptance:** A, B, C green. A stock adjustment writes the same
`stock_movements` row as before. Every settings field round-trips.

### Milestone 6 — Loyalty
`LoyaltyPanel`, and the loyalty read in `admin/loyalty/page`. Separated from
Milestone 4 because Phase 6 changed this flow's semantics — refactor it only once
those fixes are verified and settled.

**Acceptance:** A, B, C green. Standing, redemption and the post-redemption state
all behave as they do now.

### Milestone 7 — Money paths, part one
`ManualOrderForm`, `DayClosePanel`, `OrderStatus`.

**Acceptance:** A, B, C, **D** green. A manual order priced server-side as before.
A day close matching hand arithmetic. Order status polling and realtime unchanged.

### Milestone 8 — Money paths, part two
`checkout/page`, `KioskApp`, `QueueBoard`. The three highest-risk files, last, and
one commit each — do not batch these.

`QueueBoard`'s two realtime channels become hooks; this is where the structural
payoff is largest and the chance of a subtle break highest. Pay particular
attention to the `pending` set that guards double-taps — that logic is correctness,
not presentation, and must move intact.

**Acceptance:** A, B, C, **D** green per file. Full walkthroughs: place a web
order end to end; place a kiosk order end to end; accept, pay, prepare, ready,
collect from the queue with two browsers open to confirm the race guard still
holds; submit and approve a receipt; void paid and unpaid.

### Milestone 9 — API routes
Move the logic in `app/api/telegram/webhook` and `notify-order` into `lib/`,
leaving the routes as thin handlers (auth check, parse, call, respond).

**Acceptance:** A, C green. Webhook secret check still rejects unsigned requests.
A real button tap still moves an order.

### Milestone 10 — Close the boundary
Empty the allowlist. The boundary lint now passes against all of `src/app` with no
exceptions.

**Acceptance:** `npm run lint:boundary` passes with no allowlist. `grep -rn
'\.from(\|\.rpc(' src/app` returns nothing. A, C green. Full matrix re-walk: every
screen × role, every order state.

**This is the gate to UI/UX work.** Not before.

---

## Out of scope — explicitly

- Any visual change: colour, type, spacing, layout, copy. None, until Milestone 10
  is verified.
- New features, new screens, new fields.
- Schema changes and migrations. Zero this phase.
- Server Actions migration (see the boundary section for why).
- Performance work, including the unindexed-FK advisor notes. They're pre-existing
  and not regressions; fixing them here would confound "no behaviour change."
- Test additions beyond keeping 21/21 green. The suite's job this phase is to be a
  constant, not to grow.

---

## Rules — unchanged, and the point of the phase

1. Money is integer centavos.
2. Prices server-side only; price snapshots on `order_items`.
3. RLS never bypassed with the service key.
4. Status changes through `advance_order_status`.
5. Every money movement leaves a `payments` row for what was actually collected.
6. Staff identity from `auth.uid()`, never from the client.
7. A feature is not done when its database objects exist.
8. Migrations only after close, never without a `pg_dump`.
9. Never revoke a grant because an advisor flagged it.
10. A table written and never read is a bug.
11. **New:** no component names a table or an RPC. Data comes from props or a
    hook; changes go through a named action.
