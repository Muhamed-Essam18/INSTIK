# Implementation Plan: Stripe Revenue for Creator Earnings

**Branch**: `016-stripe-revenue` | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/016-stripe-revenue/spec.md`

## Summary

Fill each open month's revenue figures from Stripe instead of typing them. A new Stripe implementation of the existing `RevenueSource` (kind `GATEWAY`) lives in `src/lib/earnings` and is wired in `instance.ts`. An owner **refresh** reads the month from Stripe balance transactions (charges, refunds, disputes, Stripe fees) plus invoice tax amounts, paginated, keeps only subscription payments, converts everything to integer cents in the month's currency (EUR), and parses every Stripe field with zod. The result is **stored** (figures, the lines they come from, `fetchedAt`, Stripe mode) so viewing the page never calls Stripe. Refresh is owner-only and rate limited. A refund that belongs to a closed month becomes a `RevenueAdjustment` in the next open month, once. Net revenue, the 80/20 split, rounding and closing in `split.ts` / `service.ts` are not touched. Manual entry stays, marked, one source per month.

## Technical Context

**Language/Version**: TypeScript (strict), Next.js 16.4.5 App Router, React (read `node_modules/next/dist/docs/` before writing actions or routes, per `AGENTS.md`)

**Primary Dependencies**: `stripe` ^23.1.0 and `zod` ^4.6.7 (both already installed; no new runtime dependency), Prisma 7 with `@prisma/adapter-pg`

**Storage**: PostgreSQL via Prisma. Extends `MonthlyRevenue`, `RevenueAdjustment`, `EarningsMonth`; adds `RevenueLine`, `RevenueSourceSwitch`. One new migration, with triggers in the style of `creator_earnings_triggers`.

**Testing**: Vitest (`npm test`). Stripe fixtures are recorded JSON files replayed through a fake Stripe client; no test calls the network. Existing helper `tests/helpers/earnings-memory.ts` is extended.

**Target Platform**: Vercel serverless (Node runtime). Refresh must finish within a function's time limit (see research R6).

**Project Type**: Web application (single Next.js app, no separate backend)

**Performance Goals**: Viewing a month makes zero Stripe calls. A refresh reads up to 1,500 distinct payments (about 1,500 invoice lookups at concurrency 10) within one function run (page `maxDuration` 60 s); larger months stop with a clear message and keep the old figures. Real Stripe latency is not yet measured.

**Constraints**: Integer cents only; Warsaw month boundaries; a closed month is never read from or written by the fetcher; secrets stay server-side; owner role checked on the server for every read and write; Stripe request volume kept under rate limits by a cooldown and bounded concurrency.

**Scale/Scope**: One Stripe account, one currency (EUR), hundreds to low thousands of subscription payments a month, a handful of owners.

## Constitution Check

*GATE: passed before Phase 0; re-checked after Phase 1 (still passes).*

| Principle | Result |
|-----------|--------|
| I. Product source of truth | Pass. Traces to `docs/product.md` Creator earnings and spec 011's gateway slot. Add one line to `docs/product.md` ("monthly figures come from Stripe, manual entry is the fallback") so the doc stays the source of truth. |
| II. Brand behaviours | Pass. Owner-only screens; no learner copy changes. Lists have visible ends (paged payment list). |
| III. Honest Hours / counted views | Not touched. |
| IV, V. Language, Arabic | Not applicable. |
| VI. Design fidelity | Pass via the owner-only exception: the new controls (source label, refresh, payment list, switch, test-mode notice) are built from existing owner components and tokens, then recorded in `docs/design/README.md`. 44px targets, contrast and keyboard access apply. |
| VII. Stack discipline | Pass. Stripe and zod already in use; no new dependency; no separate server. |
| VIII. Content in DB | Not applicable. |
| IX. Quality | Pass. Pure parsing/aggregation modules with fixture tests; lint, type-check, build before merge. |
| X. Privacy and security | Pass. Secret key never leaves the server or logs; every Stripe field parsed with zod; payment list shows Stripe ids and dates, not names or emails; refresh action validates input. |
| XI. Roles | Pass. Refresh, lines and switch go through the service's `owner()` check and are covered by role tests (creator, learner, signed-out refused with no data). |
| XII. Money rules | Pass. Integer cents with currency on every row; closed months immutable (database trigger extended to the new columns); late refunds become adjustments; calculation module unchanged and still pure. |
| XIII. Direct upload | Not applicable. |

No violations; Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/016-stripe-revenue/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── stripe-revenue-source.md   # RevenueSource GATEWAY + the Stripe fetcher boundary
│   └── server-actions.md          # owner actions and the service functions behind them
└── tasks.md                       # created by /speckit-tasks
```

### Source Code (repository root)

```text
src/lib/earnings/
├── revenue-source.ts          # extended: MonthRevenue gains mode, fetchedAt; interface unchanged
├── stripe-schemas.ts          # NEW zod schemas for every Stripe object read (pure)
├── stripe-month.ts            # NEW pure: balance-transaction lines -> figures, lines, skipped, late refunds
├── stripe-fetch.ts            # NEW server-only: paginated Stripe reads, bounded concurrency, returns parsed pages
├── stripe-revenue-source.ts   # NEW createStripeRevenueSource (reads the stored snapshot, mode-checked)
├── stripe-refresh.ts          # NEW refresh orchestration: claim cooldown, fetch, bucket, persist atomically
├── stripe-mode.ts             # NEW pure: "live" | "test" from the key and BILLING_LIVE
├── service.ts                 # extended: refreshRevenue, switchSource, listRevenueLines; close freezes source/mode/fetchedAt
├── store.ts                   # extended: snapshot, lines, switch record, cooldown claim, late-refund adjustment insert
├── instance.ts                # wired: manual + Stripe source, fetcher, mode
├── actions.ts                 # extended: refreshRevenue, switchRevenueSource actions
└── messages.ts                # extended: plain-language refusals for the new cases

src/app/(owner)/.../earnings/  # existing owner Earnings route: source label, mode notice, last fetched, refresh,
                               # payment list (paged), switch-source confirmation (exact paths: see spec 011 routes-and-screens)

prisma/
├── schema.prisma              # extended (see data-model.md)
└── migrations/<ts>_stripe_revenue/   # NEW migration + triggers

scripts/record-stripe-fixtures.ts    # NEW: records fixtures from a Stripe test account (run by hand, never in CI)

tests/
├── fixtures/stripe/           # NEW recorded JSON: normal, refunds, partial-refund, late-refund, pages, warsaw-boundary, test/live
├── helpers/earnings-memory.ts # extended: in-memory snapshot/lines/cooldown
└── unit/earnings/             # NEW stripe-month, stripe-schemas, stripe-refresh, stripe-source-mode, late-refund, source-switch, stripe-roles
```

**Structure Decision**: Keep the existing single-app layout. Parsing and bucketing are pure files with no Stripe SDK or database import (like `split.ts`), so they are tested from fixtures alone. Only `stripe-fetch.ts` touches the SDK and only `store.ts` touches Prisma, matching how spec 011 isolated them.

## Key Design Decisions (details in research.md)

1. **Snapshot, not live reads.** `getMonthRevenue` reads the stored row. Stripe is called only by an owner refresh (R1).
2. **Balance transactions are the money truth** for gross, fees and refunds; invoices supply VAT and the subscription filter (R2, R3).
3. **VAT figure is net of refunded VAT**, so a refund does not remove its VAT twice from `gross − VAT − fees − refunds` (R4). Confirmed by the owner.
4. **Late refund rule resolved**: a refund is "late" when its own month or its payment's month is closed; it becomes one adjustment in the earliest open month at or after the refund's month; otherwise it counts in the refund's own month (R5).
5. **Rate limit**: an atomic per-month cooldown (30 s) claimed in the database, plus SDK retry on Stripe 429 (R6).
6. **Mode**: derived from the key and `BILLING_LIVE`; every stored row and every Stripe object's `livemode` is checked (R7).
7. **One source per month**: the row has exactly one `source`; switching deletes the other source's current row, keeps history, and appends a switch record that stores the discarded totals, mode and fetch time (R8).

**Glossary**: "Stripe" in the UI = `GATEWAY` in code; "Entered by hand" = `MANUAL`.

## Open Points to Confirm With the Owner

- **VAT treatment on refunds** (R4): CONFIRMED by the owner: VAT figure = VAT collected minus VAT refunded. Spec 011's formula is unchanged.
- **Account-level Stripe fees** (Billing/Tax fees not tied to a charge) are included in "payment fees" for the month they are charged (R3). CONFIRMED by the owner.
- **Invoice field names depend on the account's pinned Stripe API version**; the first task records fixtures to settle them (R2).

## Complexity Tracking

*Empty: no constitution violations.*
