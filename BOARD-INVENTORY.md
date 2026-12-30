# BOARD-INVENTORY.md — Phase 8 Milestone 0

22 routes against the 33 boards in the screen-design canvas. Three buckets:
**board** (exists, title matches), **no board** (route has nothing), **stale**
(board exists but the route changed shape after Phase 4-6 work landed).

## Customer

| Route | Bucket | Board |
|---|---|---|
| `/` (home) | board | Home.dc.html |
| `/menu` | board | Menu.dc.html |
| `/menu/[productId]` | board | Drink.dc.html |
| `/cart` | board | Cart.dc.html |
| `/checkout` | board | Checkout.dc.html |
| `/order/[orderId]` | board | Status.dc.html (OrderDetail.dc.html may be a variant — check both when building Milestone 5) |
| `/privacy` | **no board** | — |

## Kiosk

| Route | Bucket | Board |
|---|---|---|
| `/kiosk` | board | Kiosk.dc.html, KioskDone.dc.html (completed-order state) |

## Admin

| Route | Bucket | Board |
|---|---|---|
| `/admin/login` | **no board** | — |
| `/admin` (queue) | board | Queue.dc.html, QueueCash.dc.html (cash-payment variant) |
| `/admin/stuck` | **no board** | built Phase 4, after the design pass |
| `/admin/payments` | board | AdminPayments.dc.html, Payment.dc.html, Verify.dc.html (receipt verify) |
| `/admin/void` | **stale** | likely under AdminOps.dc.html — confirm when building Milestone 7 |
| `/admin/manual` | **stale** | likely under AdminOps.dc.html — confirm when building Milestone 7 |
| `/admin/loyalty` | board | AdminLoyalty.dc.html |
| `/admin/menu` | board | MenuAdmin.dc.html (AdminCatalogue.dc.html may be a related/earlier board — check both) |
| `/admin/inventory` | **no board** | built Phase 6, after the design pass — AdminStockMove.dc.html exists but covers receive/count/waste motion, not the inventory list screen itself; confirm scope when building |
| `/admin/recipes` | **no board** | built Phase 6, after the design pass |
| `/admin/close` | **stale** | no direct title match — likely under AdminOps.dc.html or States.dc.html; confirm when building Milestone 8 |
| `/admin/locations` | board | AdminLocations.dc.html |
| `/admin/settings` | board | AdminSettings.dc.html |

## Stakeholder

| Route | Bucket | Board |
|---|---|---|
| `/stakeholder` | **no board** | built Phase 6, after the design pass |

## Out of scope this phase (deferred per BUILD-PHASE-8.md)

- AdminDelivery.dc.html — delivery is deferred (HANDOFF.md: "last, and arguably never").
- Telegram.dc.html — not a web route; staff-facing Telegram message mockup, not built by this phase.
- Landing.dc.html, Main.dc.html, MarketingCards.dc.html, CustomerGaps.dc.html, CustomerMore.dc.html, States.dc.html — reference/system boards, not 1:1 route boards. Consult States.dc.html when a screen needs a state (loading/error/empty) not shown elsewhere.
- AdminDesktop.dc.html — likely a shell/layout reference (nav, chrome) rather than one screen; consult it for Milestone 1's shared primitives.

## Boardless screens — decision needed

Five screens have no board: `/privacy`, `/admin/login`, `/admin/stuck`,
`/admin/inventory`, `/admin/recipes`, plus `/stakeholder` (six total). Three
more are marked stale and need a quick look at their likely board before their
milestone starts, not a decision now.

Per BUILD-PHASE-8.md Milestone 0 step 2, for each boardless screen: design it
now from the nearest sibling board's system, or leave it functional and
unstyled until a later pass.

**Decision (Victor, 2026-12-30): design all six now.** Each is built from its
nearest sibling board's system when its milestone comes up:

| Screen | Nearest sibling | Milestone |
|---|---|---|
| `/privacy` | Cart.dc.html / Home.dc.html (dark, customer) | 4 |
| `/admin/login` | AdminDesktop.dc.html shell (light, staff) | 2 |
| `/admin/stuck` | Queue.dc.html (light, staff) | 6 |
| `/admin/inventory` | AdminStockMove.dc.html (light, staff) | 7 |
| `/admin/recipes` | AdminRecipes.dc.html, if it still matches, else MenuAdmin.dc.html | 7 |
| `/stakeholder` | AdminPayments.dc.html read-only table style (light, staff) | 6 |
