# Contract: Stripe RevenueSource (GATEWAY)

Extends `specs/011-creator-earnings/contracts/revenue-source.md`. The interface the earnings logic depends on does not change; nothing in `split.ts` knows about Stripe.

## RevenueSource (unchanged interface, extended record)

```ts
type MonthRevenue = {
  month: string; currency: string;
  grossCents: number; vatCents: number; feesCents: number; refundsCents: number;
  source: "MANUAL" | "GATEWAY";
  version: number;
  // new, optional so spec 011 call sites keep compiling
  mode?: "LIVE" | "TEST" | null;   // GATEWAY only
  fetchedAt?: Date | null;         // GATEWAY only
};

interface RevenueSource {
  getMonthRevenue(month: string): Promise<MonthRevenue | null>;
}
```

`createStripeRevenueSource({ read, mode })`:

- Reads the stored row via `read(month)`; returns it only if `source === "GATEWAY"` and `row.mode === mode`; otherwise null (never throws for "not fetched").
- Makes **no network call**. Never imports the Stripe SDK.
- `instance.ts` composes the manual and Stripe sources over the same stored row: a manual row is returned as is; a gateway row goes through the Stripe source's mode check.

## StripeMonthFetcher (server-only boundary, `stripe-fetch.ts`)

```ts
interface StripeMonthFetcher {
  fetchMonth(input: { month: string; mode: "LIVE" | "TEST"; lateScanFrom: string | null }): Promise<ParsedStripeMonth>;
  firstTransactionAt(): Promise<Date | null>;   // cached; for "Stripe has no data for this month"
}
```

- Calls only: list balance transactions (paged), invoice payments / invoices for tax and subscription check, nothing that writes in Stripe.
- Every page and object is parsed with the zod schemas in `stripe-schemas.ts`; a parse failure, a `livemode` that differs from `mode`, more than 50 pages, or an HTTP error rejects with a typed `StripeFetchError` (`unreachable`, `rate-limited`, `auth`, `unexpected-shape`, `wrong-mode`, `too-large`). No partial result is returned.
- Time window: `created >= monthRange(month).start` and `< monthRange(month).end` (Warsaw), plus, for the late scan, refunds and disputes from the start of `lateScanFrom` up to the start of `month`.

## Pure bucketing (`stripe-month.ts`)

```ts
bucketMonth(parsed: ParsedStripeMonth, ctx: { month: string; currency: "EUR"; closedMonths: Set<string>; alreadyAdjusted: Set<string> }): {
  figures: { grossCents; vatCents; feesCents; refundsCents };
  lines: RevenueLineInput[];                 // counted, skipped, left out, late
  lateAdjustments: { stripeRef; relatesToMonth; amountCents; note }[];
  skippedCount: number; leftOutCount: number;
}
```

Guarantees (each has a test):

1. COUNTED lines sum exactly to `figures`.
2. Same input gives same output; order of pages does not matter; a transaction seen twice counts once.
3. A line is in the month of its `created` in Europe/Warsaw (boundary and daylight-saving cases).
4. A line in a different currency is `SKIPPED`, never summed.
5. A refund's VAT part is computed as in research R4 and never exceeds the tax not yet refunded on that invoice.
6. Late rule from research R5; a refund already in `alreadyAdjusted` produces no second adjustment.

## Zod schemas (`stripe-schemas.ts`)

Strict objects for: balance transaction (`id`, `object`, `amount`, `fee`, `net`, `currency`, `created`, `reporting_category`, `type`, `source`), list envelope (`object: "list"`, `data`, `has_more`), expanded source (charge or refund with `livemode`, `created`, `payment_intent`, `charge`), invoice (`id`, `total`, `currency`, `total_taxes`, subscription link), invoice payment. Integers must be safe integers; unknown extra fields are ignored; missing money fields reject the whole fetch.

## Mode helper (`stripe-mode.ts`)

`stripeModeFromKey(key: string): "LIVE" | "TEST"`: `sk_live_` / `rk_live_` ⇒ LIVE, anything else ⇒ TEST. A live key without `BILLING_LIVE=true` is already refused by `env()`.

## Implementation notes (2026-12-03)

- `StripeMonthFetcher` has only `fetchMonth`; `firstTransactionAt()` was dropped (see research, "Changes from the plan").
- `ParsedStripeMonth` is `{ transactions, invoices }`, where `invoices` maps a payment intent to `{ invoiceId, totalCents, taxCents, currency, isSubscription }`.
- A refund, a lost dispute and a won dispute are one signed amount (positive = returned to the customer). The VAT figure can therefore be negative in a month that returns more VAT than it collected.
- The service depends on a small `RefreshGateway` interface (`fetchMonth`) so nothing in `service.ts` imports Stripe; `instance.ts` passes the real fetcher.
