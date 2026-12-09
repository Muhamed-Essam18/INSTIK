# Contract: Owner actions and service functions

Added to `src/lib/earnings/actions.ts` and `service.ts`. Same rules as spec 011: each action calls `requireOwner` first, validates input with zod, never accepts an actor, role, currency, mode, amount or source from input, and returns `{ ok: true, … } | { ok: false, message }` with plain, calm messages. After a change creators can see, it calls `updateTag("creator-earnings")`.

## refreshRevenue

- **Input**: `{ month: "YYYY-MM" }`
- **Service**: `refreshRevenue(actor, month)` → `{ ok: true, fetchedAt, changed: boolean } | { ok: false, reason }`
- **Reasons**: `month` (invalid), `future`, `closed`, `manual` (this month uses hand entry; switch first), `cooldown` (with seconds left), `unreachable`, `rate-limited`, `auth`, `unexpected-shape`, `wrong-mode`, `too-large`.
- **Behaviour**: owner check → validate → claim cooldown atomically → fetch (no open database transaction) → one transaction that locks the month, re-checks it is open and still Stripe-sourced, replaces row, lines, counts and inserts late-refund adjustments (idempotent) → return. On any error nothing changes and the old snapshot stays.
- **Never**: runs for a closed month, returns Stripe secrets or raw Stripe objects.

## switchRevenueSource

- **Input**: `{ month, to: "GATEWAY" | "MANUAL", confirm: true }` (`confirm` must be literally true: the UI shows the confirmation text first).
- **Service**: `switchSource(actor, { month, to })` → `{ ok: true } | { ok: false, reason: "month" | "future" | "closed" | "same-source" }`.
- **Behaviour**: lock month, refuse if closed, delete the current revenue row and its lines, append a `RevenueSourceSwitch` that stores the discarded gross, VAT, fees, refunds, currency, mode and fetchedAt (all null when no row existed). Switching to Stripe does not fetch; the owner then refreshes.

## listRevenueLines

- **Input**: `{ month, page }` (page ≥ 1, 50 lines a page, visible end).
- **Service**: `listRevenueLines(actor, month, page)` → `{ lines, total, page, pageCount, skipped, leftOut }`.
- Owner only; reads stored lines (no Stripe call). Lines show date, kind, gross, VAT, fee, status, reason and a Stripe reference; no customer details.

## getStatement (extended result)

`StatementView.revenue` already carries `source`; it now also carries `mode`, `fetchedAt`, and the view gains `skippedCount`, `leftOutCount`, `stripeConfigured`, `siteMode`, `canRefresh`, `refreshWaitSeconds`, `hasStripeData` (from the cached first-transaction lookup), and for closed months the frozen `source`, `mode`, `fetchedAt`. `canClose` additionally requires, for a Stripe row: `skippedCount === 0` and `mode === siteMode`.

## saveRevenue / closeMonth / addAdjustment

Unchanged in behaviour. `saveRevenue` still refuses a month whose row is `GATEWAY` (`read-only`; the page points to "Enter by hand instead" which is `switchRevenueSource`). `closeMonth` additionally copies source, mode and fetchedAt into `EarningsMonth`.

## Role tests (constitution XI)

Creator, learner and signed-out callers get `ForbiddenError` from `refreshRevenue`, `switchSource`, `listRevenueLines` and the extended `getStatement` with no data returned, before the store or Stripe is touched.

## Implementation notes (2026-12-03)

- **listRevenueLines** is not a server action. The Earnings page reads it itself (`service.listRevenueLines(actor, month, page)`) and renders the list on the server, with page links `?month=YYYY-MM&lines=N`. The service function and its owner check are as described above.
- **switchSource** reasons are `month`, `future`, `closed`, `same-source`, `no-figures` (a month with nothing to switch) and `unavailable` (Stripe is not set up). The switch record stores `discardedCurrency`, `discardedGrossCents`, `discardedVatCents`, `discardedFeesCents`, `discardedRefundsCents`, `discardedMode`, `discardedFetchedAt`.
- **refreshRevenue** reasons: `month`, `future`, `closed`, `unavailable`, `manual`, `cooldown` (with `secondsLeft`), and the fetch kinds `unreachable`, `rate-limited`, `auth`, `unexpected-shape`, `wrong-mode`, `too-large`.
- **StatementView** carries `stripeConfigured`, `siteMode`, `canRefresh`, `noStripeSubscriptionsYet`, `switchTo` (`"MANUAL"`, `"GATEWAY"` or null) and `otherModeFigures`; its `revenue` carries `mode`, `fetchedAt`, `skippedCount`, `leftOutCount`. A closed month's `revenue.source`, `mode` and `fetchedAt` are the frozen ones (null source on older months reads as hand-entered).
- **closeMonth** also refuses `skipped-lines` and `wrong-mode`.
