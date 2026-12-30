# BUILD-PHASE-8 — UI/UX pass

**Revised from the Claude Code draft, 2026-12-30.** Structure and milestone order
kept; five problems fixed — see "Changes from the draft" at the end.

Phase 7 closed the boundary: no component under `src/app` calls `.from(`/`.rpc(`
directly, every mutation goes through `lib/actions`, every read through
`lib/queries` or a hook. That was the gate for this phase. This phase is the
opposite kind of change: **visual and interaction only — zero logic, zero schema,
zero data-flow changes.** The boundary is what makes that safe: restyling a
component cannot touch an RPC, because the component doesn't hold one.

Build from the 33 screen-design boards (link in `CLAUDE.md`), not from
imagination — but see Milestone 0, because several screens have no board.

---

## Binding rules

1. **No behaviour change.** Every `lib/queries`, `lib/actions`, `lib/hooks` call
   stays exactly as Milestone 10 left it — same function, same arguments, same
   return shape. If a redesign seems to need a different shape of data, the
   milestone is scoped wrong; stop and ask.
2. **No schema changes, no migrations.** Zero this phase.
3. **Design tokens from `CLAUDE.md`, not invented ones.** Two palettes, and note
   which surfaces use which:
   - **Dark** — the customer web *and* the kiosk. Home, menu, drink detail, cart,
     checkout, order status, kiosk. Page `#14100D`, card `#1F1814`, green
     `#1B3A3C`, gold `#C8A04A`, ink `#F4EDE1`, muted `#A89A88`, line `#2E2822`,
     on-gold `#14110D`.
   - **Light** — staff/admin only. Page `#EFEDE7`, card `#FFFFFF`, nav `#16403F`,
     ink `#1A1A18`, muted `#6B6B63`, good `#2E7D4F`, danger `#B23B2C`, gcash
     `#1F6FA8`.
   - Cormorant Garamond for display, Inter for UI.
   A screen needing a token not in that list is a reason to stop and ask, not to
   pick a hex that looks close.
4. **Match the board exactly where one exists.** Spacing, type scale, component
   shapes, copy. Where a board is ambiguous or missing a state (loading, error,
   empty), say so and propose the minimum consistent with the rest of the system —
   don't guess silently.
5. **Accessibility is part of "done", not cleanup.** Per milestone, against the
   screens it touched: touch targets ≥44px, visible focus ring on every
   interactive element, text contrast ≥4.5:1 (≥3:1 for text ≥24px or ≥19px bold),
   no meaning carried by colour alone, loading and error states present and
   announced. Don't trade a board's look for a WCAG regression — flag the
   conflict.
6. **One milestone, one area.** Small enough to verify and revert cleanly.
7. **A failed walkthrough stops the phase, it doesn't get patched forward.** If a
   milestone's walkthrough shows a behaviour difference, revert that milestone's
   commits and re-scope. Don't fix forward on top of an unverified screen.

### Known contrast limits in the existing tokens

Computed from the palette above, so these don't get rediscovered one milestone at
a time:

| Pair | Ratio | Usable for |
|---|---|---|
| dark `muted` on `green` | **4.45** | large text only — not body copy |
| light `good` on `page` | **4.31** | large text only — not body copy |

Everything else passes 4.5:1, most of it comfortably (dark ink on page 16.3, light
ink on card 17.4, white on nav 11.4). The two above are the only places where rule
4 and rule 5 can collide. Decide in Milestone 1: darken those two tokens slightly,
or restrict them to large text and never body. Don't leave it to be discovered on
a screen.

---

## Verification, after every milestone

**A. `npm test` at 21/21 — and know what this does and does not prove.**
`tests/money.test.js` and `tests/anon-rls.test.js` talk to Postgres through
`@supabase/supabase-js`. They render no components. So they prove the database
logic and RLS are untouched, which matters — but **they would stay green if a
redesigned component dropped a prop, stopped calling an action, or broke a hook
contract.** Treat A as a guard against accidental `lib/` edits, not as a redesign
gate. The draft claimed a failure "has no other explanation available"; that
overstates it, and a plan that trusts A too much will under-invest in B, which is
where the real coverage is.

**B. Manual walkthrough of every screen the milestone touched**, side by side with
its board *and* with its pre-capture (below): same data rendered, same states,
same copy, same interactive behaviour. Record in the commit message what you
compared.

**C. `tsc --noEmit` clean and `next build` clean.** Build included — it has
already caught errors `tsc` alone did not surface.

**D. Accessibility pass** per rule 5, against the touched screens only.

**E. Content inventory diff.** Before touching a screen, write down what it
renders and offers: every field, every button and the action it calls, every state
it can display. After the redesign, diff against that list. This is the mechanism
the draft was missing — it names the risk ("a redesigned form that silently drops
a field") in Milestone 6 but gives nothing that would catch it, and A cannot. The
inventory lives in the milestone's commit.

A milestone with A and C green but no walkthrough and no inventory diff is not
done.

---

## Milestones

Ordered by how early a customer sees it, then by layout risk. Money paths last,
same reasoning as Phase 7: once the pattern is settled elsewhere, the
highest-stakes screens are touched with it already proven.

### Milestone 0 — Board inventory

**New, and it has to be first.** The 33 boards were drawn before several screens
existed. `admin/stuck`, `privacy`, `admin/inventory`, `admin/recipes` and
`stakeholder` were all built in Phases 4–6, after the design work. Rule 4 says
match the board; rule "stop if it isn't on a board" would halt Milestone 5 on its
first screen.

1. List all 22 routes against the 33 boards. Three buckets: **board exists**,
   **no board**, **board exists for a screen that no longer matches** (the
   AdminRecipes board was rebuilt once already).
2. For each boardless screen, Victor decides: design it now as part of this phase
   (and from what — nearest sibling board's system), or leave it functional and
   unstyled until a later pass.
3. Output: `BOARD-INVENTORY.md`, committed.

**Acceptance:** every route has a bucket and, if boardless, a decision. No
milestone below starts before this is done — otherwise it stalls mid-flight.

### Milestone 1 — Design system setup

Confirm every token in rule 3 exists as a Tailwind value rather than a one-off hex
per component. Confirm both font families load for their correct surfaces. Resolve
the two contrast limits above. Build the shared primitives the rest of the phase
reuses — button, input, card, empty state, loading state, error state — in both
palettes.

**Draft contradiction fixed:** the draft said "establish shared primitives used
everywhere" *and* "no screen visually changes yet." Those can't both hold —
primitives nothing uses prove nothing. Resolution: build the primitives plus a
temporary `/dev/primitives` route that renders every one in both palettes; screens
stay untouched; adoption happens per-milestone from 2 onward.

**Acceptance:** A, C green. No screen under a real route changes. `/dev/primitives`
renders every primitive in both palettes, checked against rule 5. The two contrast
decisions are recorded in `CLAUDE.md`. **Note for Milestone 10: `/dev/primitives`
must be removed or gated before go-live** — it is a route, and routes ship.

### Milestone 2 — Staff login

**New.** `admin/login/page.tsx` is in no milestone in the draft, and it is the
first thing every staff member sees. Small, isolated, zero money risk — a good
second step.

**Acceptance:** A, B, C, D, E green. Sign in succeeds, a wrong password shows the
same error as before, and the post-login redirect per role is unchanged.

### Milestone 3 — Customer: home, menu, drink detail
`page.tsx`, `menu/page.tsx`, `menu/[productId]/page.tsx`. Dark palette.

**Acceptance:** A, B, C, D, E green. Matches board. The "closed" state seen on the
current build has a design, not a placeholder.

### Milestone 4 — Customer: cart, privacy
`cart/page.tsx`, `privacy/page.tsx`. Privacy is boardless — Milestone 0 decides
its treatment.

**Acceptance:** A, B, C, D, E green.

### Milestone 5 — Customer: order status
`order/[orderId]/OrderStatus.tsx`. Every state it can show needs a design, not
just the happy path: placed, accepted/awaiting payment, GCash QR + reference
entry, receipt submitted, receipt rejected, preparing, ready, collected, declined,
expired.

**Acceptance:** A, B, C, D, E green. Every state above walked, not one.

### Milestone 6 — Admin: read-only screens
`admin/stuck`, `admin/payments`, `admin/void` (read side), `admin/menu`,
`admin/recipes`, `admin/locations`, `stakeholder`. Light palette.

**Acceptance:** A, B, C, D, E green per screen. For `stakeholder`, confirm the
redesign exposes no field the role could not see before — it is the one read-only
screen with a privilege boundary attached.

### Milestone 7 — Admin: forms and panels
`admin/manual`, `admin/loyalty`, `admin/inventory`, `admin/settings`,
`admin/void` (the action), LocationsPanel's add-popup flow.

`SettingsForm` is the most field-dense file in the app — eight distinct reads
before Phase 7 moved them. The inventory diff (E) matters more here than anywhere.

**Acceptance:** A, B, C, D, E green. Every form round-trips every field it does
today, confirmed field by field against the pre-capture.

### Milestone 8 — Admin: end of day
`admin/close`. Include the closed and already-closed states, both live on the
current build.

**Acceptance:** A, B, C, D, E green, plus a day close re-verified against hand
arithmetic — this screen displays money even though it mutates nothing new.

### Milestone 9 — Money paths

**Split from the draft's single milestone.** The draft bundled five files
including the two largest in the codebase (`KioskApp` 505 lines, `QueueBoard` 515).
Phase 7 Milestone 8 required one commit per file for exactly these three; Phase 8
should hold the same line.

- **9a —** `checkout/page.tsx`
- **9b —** `kiosk/KioskApp.tsx`
- **9c —** `admin/QueueBoard.tsx`, then `admin/page.tsx` + `admin/layout.tsx`

**Acceptance, per sub-milestone:** A, B, C, D, E green. Then, after 9c, the full
set of flows Phase 7 Milestone 8 walked, walked again: place a web order end to
end; place a kiosk order end to end; accept, pay, prepare, ready, collect from the
queue with two browsers open to confirm the double-tap guard still holds; submit
and approve a receipt; void paid and unpaid.

### Milestone 10 — Final pass

Cross-screen consistency: spacing rhythm, type scale, colour tokens, icon set,
loading/error/empty states consistent *across* Milestones 2–9, not just within
each. Remove or gate `/dev/primitives`. Run the full pre-delivery checklist
against the whole app.

**Acceptance:** A, C, D green app-wide. No screen contradicts another in a way the
boards don't call for. `/dev/primitives` is gone or gated. Every route's content
inventory diff is clean.

---

## Out of scope — explicitly

- Any data-flow change: new fields, new queries, new actions, different function
  signatures.
- Schema changes and migrations. Zero.
- New features, new screens, new order states.
- Performance work beyond what the redesign naturally touches — including the
  unindexed-FK advisor notes, which are pre-existing and would confound "no
  behaviour change."
- Test additions beyond keeping 21/21 green.
- Deployment. Still parked until Victor says otherwise.

---

## When to stop and ask

- A board contradicts `HANDOFF.md` or a `CLAUDE.md` rule.
- A screen needs a state no board shows.
- A redesign seems to need a different prop, query or action shape than Phase 7
  left it with — that's Phase 7's territory, not a Phase 8 decision.
- A board's visual choice loses to accessibility with no way to satisfy both.
- A content inventory diff shows a field or action missing and the board appears
  to call for its removal — removing a field is a behaviour change, whatever the
  board says.

---

## Changes from the draft

1. **Added Milestone 0 (board inventory).** Five screens built in Phases 4–6 have
   no board; the draft's "stop if it isn't on a board" rule would have halted
   Milestone 5 immediately.
2. **Added `admin/login` as Milestone 2.** It was in none of the draft's
   milestones — 21 of 22 routes were covered.
3. **Corrected what the test suite proves.** The tests are database-level and
   render no components; they cannot detect a dropped prop or a removed action
   call, which is the main risk of this phase.
4. **Added verification E, the content inventory diff** — the mechanism for the
   risk the draft named in its Milestone 6 but had no way to catch.
5. **Clarified that the customer web is dark, not light.** The draft's rule 3 said
   "Staff light, Kiosk dark," which reads as putting the customer menu on the
   staff palette.
6. Fixed Milestone 1's internal contradiction, split the money-path milestone into
   three, added the two measured contrast limits, and added a stop-and-revert rule
   for a failed walkthrough.
