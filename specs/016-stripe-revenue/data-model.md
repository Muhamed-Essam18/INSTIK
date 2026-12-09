# Data Model: Stripe Revenue for Creator Earnings

Money is integer cents with a currency on every row. Months are `"YYYY-MM"` in Europe/Warsaw. Mode is `LIVE` or `TEST`.

## Enums (new)

- `StripeMode`: `LIVE`, `TEST`.
- `RevenueLineKind`: `PAYMENT`, `REFUND`, `DISPUTE`, `FEE`.

`RevenueSourceKind` (`MANUAL`, `GATEWAY`) already exists.

## MonthlyRevenue (extended)

The one revenue row per month, as today. New fields:

| Field | Type | Notes |
|-------|------|-------|
| `mode` | `StripeMode?` | Set for `GATEWAY` rows, null for `MANUAL`. |
| `fetchedAt` | `DateTime?` | When the Stripe figures were last fetched successfully. Null for `MANUAL`. |
| `lastRefreshAttemptAt` | `DateTime?` | Cooldown claim (R6); updated before each fetch, successful or not. |
| `skippedCount` | `Int` default 0 | Lines left out for a reason that blocks closing (other currency, unreadable). |
| `leftOutCount` | `Int` default 0 | Items not counted for a harmless reason (non-subscription), shown as information. |

Rules: `source = GATEWAY` ⇒ `mode` and `fetchedAt` set; `source = MANUAL` ⇒ both null (checked in code and by a constraint). `version` keeps its meaning for manual saves; a gateway row uses 0. The row is read by `getMonthRevenue` only when `mode` equals the site's mode.

## RevenueLine (new)

One Stripe item that contributes to a Gateway month's figures. Replaced as a set on each refresh while the month is open; frozen once closed.

| Field | Type | Notes |
|-------|------|-------|
| `id` | cuid | |
| `month` | string | Month the line counts in (Warsaw). |
| `mode` | `StripeMode` | |
| `stripeId` | string | Balance transaction id (`txn_…`). |
| `chargeRef` | string? | Charge or refund object id, for checking in Stripe. |
| `invoiceRef` | string? | Invoice id when known. |
| `kind` | `RevenueLineKind` | |
| `occurredAt` | DateTime | Stripe `created`. |
| `grossCents` | Int | Signed as Stripe reports it, shown positive for payments and refunds. |
| `vatCents` | Int | Tax part: collected for payments, refunded for refunds. |
| `feeCents` | Int | Stripe fee on this item. |
| `currency` | string | |
| `status` | `COUNTED`, `SKIPPED`, `LEFT_OUT`, `LATE` | `LATE` = became an adjustment (R5), not counted in the month's refunds. |
| `reason` | string? | Plain-language reason for `SKIPPED`, `LEFT_OUT`, `LATE`. |

Unique: `(mode, stripeId)`. Index: `(month, occurredAt)`. No customer name, email or card data is stored (FR-026).

Invariant (tested): the `COUNTED` lines of a month add up exactly to the four figures on its `MonthlyRevenue` row.

## RevenueAdjustment (extended)

Today's append-only table, plus fields for late refunds:

| Field | Type | Notes |
|-------|------|-------|
| `relatesToMonth` | string? | The earlier month a late refund belongs to. |
| `stripeRef` | string? | Balance transaction id of the refund. |
| `mode` | `StripeMode?` | |

Unique: `(mode, stripeRef)` where `stripeRef` is not null, so one refund is one adjustment however often it is fetched. Manual adjustments leave these null. Still append-only (existing trigger).

## RevenueSourceSwitch (new, append-only)

| Field | Type | Notes |
|-------|------|-------|
| `id` | cuid | |
| `month` | string | |
| `fromSource`, `toSource` | `RevenueSourceKind` | Never equal. |
| `byId` | string? | Owner. |
| `at` | DateTime | |
| `discardedCurrency` | string? | Currency of the discarded figures; null when no row existed. |
| `discardedGrossCents`, `discardedVatCents`, `discardedFeesCents`, `discardedRefundsCents` | Int? | Whole cents of the row that was removed; null when no row existed. |
| `discardedMode` | `StripeMode?` | Mode of the discarded Stripe figures; null for hand-entered. |
| `discardedFetchedAt` | DateTime? | When the discarded Stripe figures were fetched; null for hand-entered. |

A trigger refuses UPDATE and DELETE, like `RevenueChange`.

## EarningsMonth (extended)

New nullable fields frozen at close: `source` (`RevenueSourceKind`), `mode` (`StripeMode?`), `fetchedAt` (`DateTime?`). The existing trigger that refuses changes to a closed month covers them. Months closed before this feature have `source` null and are shown as "Entered by hand" (spec 011 only allowed manual entry).

## State and transitions

```text
Month open, no row ──switch/refresh──► GATEWAY row (mode, fetchedAt) ──refresh──► GATEWAY row (new fetchedAt, lines replaced)
Month open, no row ──save──► MANUAL row ──save──► MANUAL row (version+1)
Open row (either) ──switchSource (confirmed)──► no row + RevenueSourceSwitch (with the discarded totals) ──► other source
Open row ──closeMonth──► EarningsMonth CLOSED (figures, source, mode, fetchedAt, adjustments frozen); lines and row become read-only
Closed month: no fetch, no refresh, no switch, no save (refused; trigger also refuses writes)
Late refund: found by a refresh of open month X ─► one RevenueAdjustment in X (relatesToMonth = closed month)
```

## Migration notes

- One migration `stripe_revenue`: enums, new columns (nullable or with defaults, so existing rows stay valid), the two new tables, the partial unique index for `(mode, stripeRef)`, and triggers: `RevenueSourceSwitch` append-only; `RevenueLine` writes refused when its month's `EarningsMonth` is closed.
- Existing `MonthlyRevenue` rows keep `source = MANUAL`; nothing is back-filled from Stripe.
