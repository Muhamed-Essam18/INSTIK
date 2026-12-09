# Tasks: Stripe Revenue for Creator Earnings

**Input**: Design documents in `specs/016-stripe-revenue/` (plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md)

**Prerequisites**: plan.md, spec.md. Before writing any Next.js code (actions, page changes) read the relevant guide in `node_modules/next/dist/docs/` (`AGENTS.md`).

**Tests**: Requested for this feature (recorded Stripe fixtures for every scenario). Test tasks come before the code they cover in each story.

**Format**: `- [ ] T### [P?] [US?] Description with file path`. `[P]` = different files, no dependency on an unfinished task.

**Money rules for every task**: integer cents only, currency stored with every amount, Warsaw month boundaries from `src/lib/time/warsaw.ts`, owner role checked inside `service.ts` before any store or Stripe call, closed months never written.

## Phase 1: Setup

- [X] T001 Write `scripts/record-stripe-fixtures.ts` (run with `tsx`, test-mode key only; refuse a `sk_live_`/`rk_live_` key). It creates or reads test subscription payments and writes raw JSON pages of balance transactions (expanded `data.source` and `data.source.charge`), invoices and invoice payments to `tests/fixtures/stripe/`, stripping customer names, emails and card details. Add an npm script `record:stripe-fixtures` in `package.json`.
- [X] T002 Run T001 against the Stripe test account and commit the recorded files in `tests/fixtures/stripe/` (normal-month, refunds, partial-refund, late-refund, pages-1..3, warsaw-boundary, plus one hand-edited `livemode: true` copy named `live-mode-mismatch`). Record in `specs/016-stripe-revenue/research.md` R2 the real invoice field names for tax, subscription link and the charge-to-invoice link, and fix any difference from the plan. **Done differently:** the test account holds only one real charge, so `recorded-*.json` hold that real charge, invoice and invoice payment; the refund, partial refund, late refund, pagination, Warsaw-boundary and mode scenarios are built from those real shapes in `tests/helpers/stripe-scenarios.ts`. Field names are settled in research.md "Implementation findings".
- [X] T003 [P] Create `tests/helpers/fake-stripe.ts`: a fake Stripe client that serves recorded fixture pages by `starting_after` cursor, honours `created[gte]`/`created[lt]`, counts calls, and can throw typed errors (network, 429, 401).

## Phase 2: Foundational (blocks all user stories)

- [X] T004 Edit `prisma/schema.prisma` per `data-model.md`: enums `StripeMode` (`LIVE`, `TEST`) and `RevenueLineKind` (`PAYMENT`, `REFUND`, `DISPUTE`, `FEE`); `MonthlyRevenue` gains `mode StripeMode?`, `fetchedAt DateTime?`, `lastRefreshAttemptAt DateTime?`, `skippedCount Int @default(0)`, `leftOutCount Int @default(0)`; `RevenueAdjustment` gains `relatesToMonth String?`, `stripeRef String?`, `mode StripeMode?`; `EarningsMonth` gains nullable `source`, `mode`, `fetchedAt`; new models `RevenueLine` (unique `(mode, stripeId)`, index `(month, occurredAt)`, status `COUNTED`/`SKIPPED`/`LEFT_OUT`/`LATE`) and `RevenueSourceSwitch` (never `fromSource = toSource`; nullable `discardedCurrency`, `discardedGrossCents`, `discardedVatCents`, `discardedFeesCents`, `discardedRefundsCents`, `discardedMode`, `discardedFetchedAt` as in `data-model.md`).
- [X] T005 Create migration `prisma/migrations/<timestamp>_stripe_revenue/migration.sql` via `npm run db:migrate`, then hand-add: partial unique index on `RevenueAdjustment(mode, stripeRef)` where `stripeRef IS NOT NULL`; check constraint that `source = 'GATEWAY'` rows have `mode` and `fetchedAt` and `MANUAL` rows have neither; trigger making `RevenueSourceSwitch` append-only; trigger refusing insert/update/delete of `RevenueLine` rows whose month is CLOSED in `EarningsMonth`. Follow the style of the existing `creator_earnings_triggers` migration. Existing rows stay valid (no back-fill).
- [X] T006 [P] Create `src/lib/earnings/stripe-mode.ts` with `stripeModeFromKey(key)`: `sk_live_`/`rk_live_` gives `LIVE`, anything else `TEST`. Pure, no `server-only`.
- [X] T007 [P] Create `src/lib/earnings/stripe-schemas.ts`: strict zod schemas for the list envelope (`object: "list"`, `data`, `has_more`), balance transaction (`id`, `amount`, `fee`, `net`, `currency`, `created`, `reporting_category`, `type`, `source`), expanded charge and refund sources (with `livemode`, `created`, payment intent / charge links), invoice (`id`, `total`, `currency`, tax array, subscription link) and invoice payment, using the exact field names recorded in T002. Money fields are `z.number().int()` safe integers; a missing money field rejects. Export `StripeFetchError` with kinds `unreachable | rate-limited | auth | unexpected-shape | wrong-mode | too-large`.
- [X] T008 Extend `src/lib/earnings/revenue-source.ts`: add optional `mode?: "LIVE" | "TEST" | null` and `fetchedAt?: Date | null` to `MonthRevenue` (interface `RevenueSource` unchanged) and add `createStripeRevenueSource({ read, mode })` returning the stored row only when `source === "GATEWAY"` and `row.mode === mode`, else null; no network, no SDK import.
- [X] T009 [P] Write `tests/unit/earnings/stripe-schemas.test.ts` and `tests/unit/earnings/stripe-source-mode.test.ts`: zod rejects a missing `amount`, a float amount, a non-list envelope; `stripeModeFromKey` cases; `createStripeRevenueSource` returns null for a `TEST` row when the site is `LIVE` and for a `MANUAL` row, returns the row otherwise, and never touches the fake Stripe client.
- [X] T010 Extend `src/lib/earnings/store.ts` and the in-memory `tests/helpers/earnings-memory.ts` with the shared persistence both need: `getRevenue` returns `mode`/`fetchedAt`; `claimRefresh(month, cooldownSeconds, now)` (one atomic update that sets `lastRefreshAttemptAt` only if null or older than the cooldown, returns whether it claimed and the seconds left otherwise); transactional `replaceGatewaySnapshot(tx, { month, mode, figures, lines, skippedCount, leftOutCount, fetchedAt })` that upserts the `MonthlyRevenue` row (`source: GATEWAY`, `version: 0`) and replaces that month's `RevenueLine` set; `insertLateAdjustment` that inserts a `RevenueAdjustment` with `(mode, stripeRef)` and does nothing if it already exists; `listLines(month, page)` (50 a page); `appendSourceSwitch`; `deleteRevenue(tx, month)`; `closedMonthsBefore(month)`. Store stays the only file that queries Prisma (constitution XI). **Done differently:** the cooldown claim lives on `EarningsMonth` (it exists before any revenue row); `closedMonthsBefore` was not needed (`knownMonths` already reports closed months).

**Checkpoint**: schema, migration, schemas, mode and shared store are in place.

## Phase 3: User Story 1 - Owner sees a month's figures filled from Stripe (P1) MVP

**Goal**: Refreshing an open month fills gross, VAT, fees and refunds from Stripe in EUR cents using Warsaw boundaries; the statement shows them labelled "From Stripe".

**Independent Test**: With the normal-month fixture, a refresh gives figures equal to the fixture's payments to the cent, net/pool/shares follow, and opening the page again calls Stripe zero times.

### Tests for US1 (write first, expect failure)

- [X] T011 [P] [US1] `tests/unit/earnings/stripe-month.test.ts`: `bucketMonth` on normal-month, refunds, partial-refund, pagination (3 pages, duplicate ids across pages counted once, page order irrelevant) and warsaw-boundary fixtures. Assert: COUNTED lines sum exactly to the four figures; gross = sum of subscription charge `amount`; VAT = invoice tax minus refunded VAT (a full refund returns the whole tax, a partial refund is proportional rounded to the cent, never above tax not yet refunded); fees = charge fees plus account-level fee lines; a payment at 23:30 and one at 00:30 Warsaw on a month end (and across the March and October clock changes) land in the right months; a non-EUR transaction is `SKIPPED` and never summed; a non-subscription charge is `LEFT_OUT`; same input twice gives identical output.
- [X] T012 [P] [US1] `tests/unit/earnings/stripe-refresh.test.ts`: `refreshRevenue` with the fake client and in-memory store: fills the row with `source GATEWAY`, mode and `fetchedAt`; lines equal counted figures; a second `getStatement` makes no Stripe call; net, pool and each creator's earnings equal what `computeStatement` gives for the same numbers entered by hand (SC-010).

### Implementation for US1

- [X] T013 [US1] Create `src/lib/earnings/stripe-month.ts` (pure, no SDK, no Prisma): `bucketMonth(parsed, { month, currency, closedMonths, alreadyAdjusted })` per `contracts/stripe-revenue-source.md`, with the VAT-on-refund rule from research R4 and the status rules from R3. Make T011 pass (late-refund cases are covered in US4).
- [X] T014 [US1] Create `src/lib/earnings/stripe-fetch.ts` (`import "server-only"`): `createStripeMonthFetcher(client, mode)` implementing `fetchMonth`: list balance transactions for `monthRange(month)` with `limit: 100`, `starting_after` until `has_more` is false, expand `data.source` and `data.source.charge`, stop with `too-large` after 50 pages, look up each charge's invoice/invoice payment with concurrency 5, skip invoices already stored, parse every page with the T007 schemas, map every SDK error to `StripeFetchError` before it leaves this file, with a message that never contains the key, headers or request details; never log the Stripe client, request headers or raw SDK errors; return nothing partial. The client comes from `stripe()` in `src/lib/billing/stripe.ts`, with `maxNetworkRetries` set.
- [X] T015 [US1] Extend `src/lib/earnings/service.ts`: `Deps` gains `gateway?: StripeMonthFetcher`, `mode?: StripeMode`; add `refreshRevenue(actor, month)` per `contracts/server-actions.md` (owner check, month valid and not future, closed check, refuse a manual-sourced month, call the fetcher outside any database transaction, then one transaction that locks the month, re-checks it is open, and calls `replaceGatewaySnapshot`). Cooldown and late-refund handling are added in US2 and US4; leave the call points.
- [X] T016 [US1] Wire `src/lib/earnings/instance.ts`: build the fetcher from `stripe()` and `stripeModeFromKey(env().STRIPE_SECRET_KEY)`, compose the manual and Stripe sources over the same stored row (manual row returned as is, gateway row through `createStripeRevenueSource`), pass `gateway` and `mode` to `createEarningsService`. Nothing read at import time.
- [X] T017 [US1] Extend `getStatement` in `src/lib/earnings/service.ts` and `StatementView` with `revenue.mode`, `revenue.fetchedAt`, `skippedCount`, `leftOutCount`, `stripeConfigured`, `siteMode`; for a gateway row the revenue is the stored snapshot. Update `src/components/screens/OwnerEarningsScreen.tsx` and `src/app/(panel)/owner/earnings/page.tsx` to show the "From Stripe" label next to the four figures, from existing owner components and tokens.
- [X] T018 [US1] Add the `refreshRevenue` server action to `src/lib/earnings/actions.ts` (`requireOwner`, zod `{ month }`, calls `service.refreshRevenue`, `updateTag("creator-earnings")` on success) and a "Refresh from Stripe" button on `OwnerEarningsScreen.tsx` (44px target, working state that keeps the old figures visible). Add plain-language refusals for `unreachable`, `rate-limited`, `auth`, `unexpected-shape`, `wrong-mode`, `too-large`, `manual` to `src/lib/earnings/messages.ts`.

**Checkpoint**: US1 works on its own: an owner refreshes and sees Stripe figures; T011 and T012 pass.

## Phase 4: User Story 2 - Freshness, refresh limit, payment list (P1)

**Goal**: The owner sees when figures were fetched, refresh is rate limited and safe, and every figure can be checked against its payments.

**Independent Test**: Refresh, note the time, add a payment to the fixture, refresh after the cooldown: figures, time and list all change; refreshing twice at once fetches once; the lines add up to the figures.

### Tests for US2

- [X] T019 [P] [US2] `tests/unit/earnings/stripe-refresh-limit.test.ts`: second refresh inside 30 s returns `cooldown` with seconds left and makes no Stripe call; after 30 s it fetches; two simultaneous refreshes (parallel promises) fetch once; a failing fetch (network, 429, 401, bad shape, `too-large`) leaves row, lines and `fetchedAt` unchanged and returns the matching reason; a failed attempt still counts for the cooldown; a timing test with a generated fixture of about 2,000 balance transactions (20 pages) through the fake client completes a refresh well under SC-004's one minute (assert under 10 s with the fake client); an error thrown by the fake client with a secret-looking key in its message surfaces as a `StripeFetchError` whose message does not contain that key.
- [X] T020 [P] [US2] `tests/unit/earnings/stripe-roles.test.ts`: creator, learner and signed-out actors get `ForbiddenError` from `refreshRevenue`, `listRevenueLines`, `switchSource` and `getStatement` before the store or fake Stripe is touched, and no data is returned (constitution XI).
- [X] T021 [P] [US2] `tests/unit/earnings/revenue-lines.test.ts`: `listRevenueLines` returns 50 a page with `total`, `pageCount` and the skipped and left-out counts; COUNTED lines of a month sum exactly to the stored four figures; lines carry no customer name or email.

### Implementation for US2

- [X] T022 [US2] In `refreshRevenue` (`src/lib/earnings/service.ts`) claim the cooldown via `claimRefresh(month, 30, now)` before fetching; return `{ ok: false, reason: "cooldown", secondsLeft }` when not claimed. Constants `REFRESH_COOLDOWN_SECONDS = 30` in `src/lib/earnings/rules.ts`.
- [X] T023 [US2] Add `listRevenueLines(actor, month, page)` to `src/lib/earnings/service.ts` per `contracts/server-actions.md` (owner only, stored lines only, 50 a page) and a server action `listRevenueLines` in `src/lib/earnings/actions.ts` with zod `{ month, page: int >= 1 }`. **Done differently:** no server action; the page reads the list itself (`?lines=N`) and renders it on the server.
- [X] T024 [US2] In `src/components/screens/OwnerEarningsScreen.tsx` show "Last fetched <date, time> (Warsaw time)" for non-closed gateway months, a cooldown message with seconds left, and a "See the payments" list (date, kind, gross, VAT, fee, status, Stripe reference) with paging and a visible end, no infinite scroll. Add `StatementView.canRefresh`, `refreshWaitSeconds`. Labelled controls, keyboard access, tokens only.

**Checkpoint**: US1 and US2 both pass independently.

## Phase 5: User Story 3 - Manual fallback, one source per month (P2)

**Goal**: Manual entry stays, clearly marked; a month is never both sources; Stripe being unreachable never blocks the owner.

**Independent Test**: Enter figures by hand for a month, see "Entered by hand"; switch to Stripe and back with confirmation; no figure from the other source ever shows.

### Tests for US3

- [X] T025 [P] [US3] `tests/unit/earnings/source-switch.test.ts`: `switchSource` deletes the current row and its lines, appends one `RevenueSourceSwitch` (who, when, from, to), refuses a closed month, a future month and `same-source`; after switching to manual the month is "not entered"; `saveRevenue` on a gateway row returns `read-only`; a month never shows both sources; a closed manual month still reports "Entered by hand" (frozen `source`, null treated as manual).
- [X] T026 [P] [US3] `tests/unit/earnings/stripe-fallback.test.ts`: when the fetcher rejects with `unreachable`, the last good snapshot and its `fetchedAt` stay visible, the result message offers hand entry, and the month can be switched to manual and closed with hand-entered figures; a month before the first Stripe transaction (`firstTransactionAt` after the month's end) reports `hasStripeData: false`.

### Implementation for US3

- [X] T027 [US3] Add `switchSource(actor, { month, to })` to `src/lib/earnings/service.ts` (lock month, refuse closed/future/same-source, read the current row, `deleteRevenue`, then `appendSourceSwitch` storing the discarded `discardedCurrency`, gross, VAT, fees, refunds, `discardedMode` and `discardedFetchedAt` from that row, all null when no row existed; also extend the T025 test to assert these fields) and the `switchRevenueSource` server action in `src/lib/earnings/actions.ts` with zod `{ month, to: "GATEWAY" | "MANUAL", confirm: z.literal(true) }`.
- [X] T028 [US3] Add `firstTransactionAt()` to `src/lib/earnings/stripe-fetch.ts` (one ascending list call, cached in module memory) and `hasStripeData` to `StatementView`. **Done differently:** `hasStripeData` became `noStripeSubscriptionsYet`, derived from our own earliest subscription record (Stripe cannot list its oldest transaction, and viewing must not call Stripe).
- [X] T029 [US3] In `OwnerEarningsScreen.tsx` add the source label ("From Stripe" / "Entered by hand") on every figure, the "Enter by hand instead" and "Use Stripe instead" actions with a calm confirmation that says the other source's figures will no longer be used, the "Stripe has no data for this month" note, and the unreachable message that keeps the last figures visible. Add copy to `src/lib/earnings/messages.ts`.

**Checkpoint**: US1 to US3 pass independently.

## Phase 6: User Story 4 - Closed months never change; late refunds become an adjustment (P2)

**Goal**: Closing freezes figures with source, mode and fetch time; later refunds appear once in the next open month as an adjustment.

**Independent Test**: Close a month, add a refund for one of its payments to the fixture, refresh the open month: closed month unchanged, one labelled adjustment in the open month, none duplicated on a second refresh.

### Tests for US4

- [X] T030 [P] [US4] `tests/unit/earnings/late-refund.test.ts` with the late-refund fixture: month M closed, refund created in open month X for a payment in M gives one `RevenueAdjustment` in X (amount = minus (refund minus its VAT part), `relatesToMonth` = M, `stripeRef` = refund id, note names M and the refund id), the refund is not in X's refunds figure, nor in M's frozen figures; refunding twice (two refreshes) still gives one adjustment; a refund created in a month that is closed but fetched after close lands in the earliest open month; a refund of an open month's payment inside an open month counts in that month's refunds (open/open rule); the late scan covers the run of closed months before X.
- [X] T031 [P] [US4] `tests/unit/earnings/close-gateway.test.ts`: `closeMonth` on a gateway month stores `source`, `mode` and `fetchedAt` in the frozen month and the adjustments included; refused with `no-revenue` when never fetched, with a new reason `skipped-lines` when `skippedCount > 0`, with `wrong-mode` when the row's mode differs from the site's; `refreshRevenue`, `switchSource` and `saveRevenue` on the closed month return `closed` and the fetcher is never called; closing a gateway month that has not yet ended in Europe/Warsaw time is refused with `not-ended` even when it has fetched figures; the existing trigger test pattern in `tests/unit/earnings/migration-triggers.test.ts` is extended so a write to a closed month's `RevenueLine` is refused.

### Implementation for US4

- [X] T032 [US4] Extend `bucketMonth` in `src/lib/earnings/stripe-month.ts` with the late rule from research R5 (`closedMonths`, `alreadyAdjusted`, returns `lateAdjustments`, marks those lines `LATE`) and extend `fetchMonth` in `src/lib/earnings/stripe-fetch.ts` with `lateScanFrom` (refunds and disputes only, from the start of that month up to the start of the target month).
- [X] T033 [US4] In `refreshRevenue` (`src/lib/earnings/service.ts`) compute `lateScanFrom` and `closedMonths` from `closedMonthsBefore`, pass `alreadyAdjusted` from the store, and insert `lateAdjustments` with `insertLateAdjustment` in the same transaction as the snapshot.
- [X] T034 [US4] Extend `closeMonth` in `src/lib/earnings/service.ts` and `closeMonth` in the store: copy `source`, `mode`, `fetchedAt` into `EarningsMonth`, add refusals `skipped-lines` and `wrong-mode` (messages in `src/lib/earnings/messages.ts`), and make `canClose` in `getStatement` follow them. Frozen statements show "From Stripe" or "Entered by hand" (null source = by hand).
- [X] T035 [US4] Show late-refund adjustments in `OwnerEarningsScreen.tsx` as their own labelled lines ("Refund for 2026-10, <reference>") using the existing adjustment list.

**Checkpoint**: US1 to US4 pass independently.

## Phase 7: User Story 5 - Test and live mode never mixed (P2)

**Goal**: Figures only come from the mode the site runs in, and the page always says which.

**Independent Test**: Stored test snapshot is not shown when the site runs live; a fetch whose objects disagree with the site's mode fails; a month closed in test mode keeps a "Test mode" marker.

### Tests for US5

- [X] T036 [P] [US5] `tests/unit/earnings/stripe-modes.test.ts`: live-mode-mismatch fixture rejected with `wrong-mode` and nothing stored; a `TEST` snapshot read by a `LIVE` site gives null (and the page asks for a refresh); a refresh in `LIVE` replaces nothing from `TEST`; lines and adjustments store the mode; `(mode, stripeId)` allows the same id in both modes; a month closed in test mode reports `mode TEST` on the frozen statement.

### Implementation for US5

- [X] T037 [US5] In `stripe-fetch.ts` fail with `wrong-mode` when any parsed object's `livemode` disagrees with the site's mode; make sure `service.ts` passes `mode` into every write and read of snapshot, lines and adjustments.
- [X] T038 [US5] In `OwnerEarningsScreen.tsx` always show the mode ("Live" or "Test mode, not real money" as a visible notice), the "needs a refresh" state for a stored snapshot from the other mode, and a permanent "Test mode" marker on months closed in test mode.

**Checkpoint**: all five stories pass.

## Phase 8: Polish and cross-cutting

- [X] T039 [P] Add a line to `docs/product.md` (Creator earnings) that monthly figures come from Stripe with manual entry as a marked fallback, and record the new owner controls (source label, refresh, payment list, switch, mode notice) in `docs/design/README.md` (screen, route `/owner/earnings`, spec 016) as required for owner-only screens.
- [X] T040 [P] Brand and privacy checks: extend `tests/unit/earnings/brand-copy.test.ts` for the new messages (plain, calm, say what to do next) and `tests/unit/earnings/privacy.test.ts` to assert no Stripe secret, no customer name or email, and no other-mode data in any page payload or log; add an accessibility pass in `tests/unit/earnings/OwnerEarningsScreen.test.tsx` (labelled controls, 44px targets, text alternatives, visible list end).
- [X] T041 Confirm the remaining open points from `plan.md` with the owner (account-level fees, invoice field names from T002); VAT on refunds is CONFIRMED by the owner: VAT = VAT collected minus VAT refunded and update `research.md` R3/R4 and the tests if any answer changes. **Status:** DONE. VAT on refunds confirmed; invoice field names settled by T002; account-level Stripe fees CONFIRMED by the owner as payment fees (no code change). Note: real refund/dispute/fee transactions have still never been read from Stripe (none exist in the test account); their schemas follow Stripe's documented objects.
- [ ] T042 Run `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`; walk through `quickstart.md` sections 3 to 5 in test mode and fix gaps. **Status:** lint, `tsc`, all 3,274 tests and `npm run build` pass. Not done: `quickstart.md` sections 3 to 5 in a real browser against Stripe test mode, and the migration has not been applied to any database.

## Dependencies and execution order

- Phase 1 then Phase 2. Phase 2 blocks all stories. T002 needs T001 and a Stripe test account; T007 needs the field names from T002.
- US1 (Phase 3) is the MVP and blocks nothing but is the base for US2 to US5 (they extend `refreshRevenue`, the store and the screen).
- US2 depends on US1. US3 depends on US1 (and T010). US4 depends on US1 and uses the store pieces from T010. US5 depends on US1. US3, US4 and US5 are independent of each other after US1 and US2.
- Within a story: tests first (failing), then pure code, then service, then action, then screen.
- Shared files (`service.ts`, `actions.ts`, `OwnerEarningsScreen.tsx`, `messages.ts`) are edited by several stories, so those tasks are not marked `[P]` across stories; run stories sequentially or coordinate merges.

## Parallel opportunities

- Setup: T003 alongside T001/T002.
- Foundational: T006, T007 together; then T009 with T008, T010.
- US1 tests T011 and T012 together; US2 tests T019 to T021 together; US3 tests T025 and T026 together; US4 tests T030 and T031 together.
- Polish: T039 and T040 together.

## Implementation strategy

1. MVP: Phases 1, 2 and 3 (US1). Stop, validate against `quickstart.md` section 3 steps 1 to 3, demo.
2. Add US2 (trust: freshness, limit, payment list), then US4 (late refunds and closing) because they protect real money, then US3 (fallback) and US5 (modes).
3. Do not close a real month on Stripe figures before US4 and US5 are done and the open points in T041 are confirmed.

## Counts

Total 42 tasks: Setup 3, Foundational 7, US1 8, US2 6, US3 5, US4 6, US5 3, Polish 4.
