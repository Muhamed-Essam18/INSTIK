# Research: Stripe Revenue for Creator Earnings

Each item: Decision, Rationale, Alternatives considered. Stripe field names below come from the installed `stripe` 23.1.0 types and must be confirmed against recorded fixtures in task 1 (R2).

## R1. Where figures live: stored snapshot, refreshed on demand

- **Decision**: `getMonthRevenue(month)` reads the stored `MonthlyRevenue` row (source `GATEWAY`, with `mode`, `fetchedAt`). Only an owner refresh calls Stripe, and it replaces the row, its lines and its fetched time in one transaction.
- **Rationale**: The page is opened often; Stripe lists are paginated and rate limited. The spec requires "last fetched" and refresh anyway. A snapshot also makes closing deterministic: what the owner saw is what gets frozen.
- **Alternatives**: Live call on every view (slow, rate limits, figures shift under the owner's eyes). Background sync job (not required; adds scheduling; can be added later behind the same refresh function).

## R2. Reading Stripe: balance transactions plus invoices for tax and the subscription filter

- **Decision**:
  - List `GET /v1/balance_transactions` with `created[gte]` / `created[lt]` set to the month's Warsaw start and end (from `monthRange`), `limit=100`, paged with `starting_after` until `has_more` is false, expanding `data.source` (and `data.source.charge` for refunds so the original payment date is known).
  - Money comes from `amount`, `fee`, `net`, `currency`, `created` and `reporting_category` (`charge`, `refund`, `dispute`, `dispute_reversal`, `fee`). `reporting_category` is used instead of `type` because Stripe recommends it for accounting.
  - For each charge, find its invoice to get the tax and to decide whether it is a subscription payment. The installed types expose `Invoice.total_taxes` (the older `total_tax_amounts` is not used). Newer API versions no longer put the invoice on the charge, so the link is found through the invoice payment for the charge's payment intent. Subscription = the invoice belongs to a subscription (its parent/`subscription_details` is present).
  - Invoice lookups run with bounded concurrency (5 at a time). Invoices already stored as lines (same Stripe id and mode) are not fetched again on later refreshes.
- **Rationale**: Balance transactions are what Stripe itself reconciles to payouts, include fees, and have exact timestamps. Tax is not on balance transactions, so invoices are needed.
- **Alternatives**: Invoices only (misses fees and refunds timing). Stripe Reports API / Sigma (asynchronous, plan-dependent, harder to test). Charges API only (no fees without extra expansion per charge).
- **Verification step**: task 1 runs `scripts/record-stripe-fixtures.ts` against the test account and commits the JSON; the zod schemas in `stripe-schemas.ts` are written to those exact shapes. If the account's pinned API version differs, only the schemas and the invoice lookup change.

## R3. What counts in each figure (all integer cents, month currency EUR)

| Figure | Source |
|--------|--------|
| Gross | Sum of `amount` for subscription charges created in the month (amount includes VAT). |
| VAT | Sum of invoice tax for those charges, **minus** the VAT on refunds in the month (R4). |
| Fees | Sum of `fee` on those charges, plus `stripe_fee`-category transactions created in the month (account-level fees), plus dispute fees. |
| Refunds | Sum of refund amounts created in the month for payments whose month is still open, plus lost disputes net of reversals. |

- Only successful payments appear in balance transactions, so failed, pending and uncaptured payments are excluded by construction (FR-003). Non-subscription charges, if the account ever has any, are listed as "left out" with the count.
- A balance transaction whose `currency` is not the month's currency is not summed; it becomes a skipped line with a reason, which blocks closing on Stripe figures (FR-006). The amount `amount` is already in the balance currency, so no float conversion exists anywhere.
- Partial refunds: the refund transaction's own `amount` is used (not the charge's), so a partial refund counts exactly what was refunded.
- **Decision on account-level fees**: included, because the product defines net revenue as minus "payment fees" and those fees are real Stripe costs of running payments. Listed as their own lines so the owner can see them. **CONFIRMED by the owner (T041):** account-level Stripe fees count as payment fees.

## R4. VAT and refunds: avoid subtracting the VAT of a refund twice

- **Problem**: Spec 011 defines net = gross − VAT − fees − refunds. A refund returns the customer's whole payment, including its VAT. If VAT is "VAT collected" and refunds are "gross refunded", the VAT portion of a refund is subtracted twice.
- **Decision**: The VAT figure is VAT collected minus VAT refunded. VAT refunded on a refund = the refund amount × the invoice's tax ÷ the invoice's total, rounded to the cent, never more than the tax not yet refunded on that invoice (so a full refund returns exactly the whole tax, and several partial refunds never exceed it). The refund line in the payment list shows its gross amount and its VAT part, so the owner can see the arithmetic. `split.ts` and the spec 011 formula are unchanged.
- **Rationale**: Keeps the existing formula correct without changing spec 011.
- **Alternatives**: Report refunds net of VAT (hides the refund's real size). Leave as is (understates creators' pool on refund months). Both rejected.
- **Confirmed** by the owner: VAT figure = VAT collected minus VAT refunded.

## R5. Late refunds and the one adjustment rule

- **Decision**: For every refund (and lost dispute) found by a refresh:
  1. Month of the refund = Warsaw month of its `created`. Month of the payment = Warsaw month of the charge's `created`.
  2. If both months are open: it counts in the refund's own month's refunds figure (this settles the open/open case left open in the spec).
  3. If the refund's month or the payment's month is closed: it is **late**. It becomes one `RevenueAdjustment`, amount = −(refund amount − its VAT part), in the earliest open month at or after the refund's month, with a note naming the payment's month and the Stripe refund id.
  4. Idempotency: adjustments carry a `(mode, stripeRef)` unique key; inserting the same refund again does nothing. A refund once recorded as an adjustment is excluded from that month's refunds figure on every later refresh.
- **Scan window**: a refresh of open month X reads balance transactions for X and also for the run of closed months immediately before X, restricted to refunds/disputes, so refunds that arrived after those months closed are found.
- **Adjustment currency** is the month's own, as in spec 011; adjustments are signed and added to net before the 80/20 split (spec 011 clarification).
- **Alternatives**: Reopen the closed month (forbidden). Adjust the closed figures in place (forbidden). Put the whole refund in the refund's month without an adjustment (loses the link to the closed month and breaks FR-019/FR-020).

## R6. Refresh: owner action, rate limit, failure behaviour

- **Decision**: Refresh is a server action calling `service.refreshRevenue(actor, month)`:
  1. Owner role check, month must be valid, not in the future, not closed.
  2. **Cooldown claim**: one atomic database update sets `lastRefreshAttemptAt = now()` only if it is older than 30 seconds (or null); if no row is claimed the owner gets "Refreshed a moment ago. Try again in a few seconds." This also stops two owners from running one refresh twice at once.
  3. Fetch from Stripe (outside any database transaction), then **replace** row, lines and late-refund adjustments in one transaction that re-locks the month and re-checks it is still open.
  4. On any Stripe error (network, 429, auth, parse failure) nothing is written; the old snapshot stays and the result carries a plain message. The SDK's built-in retry (`maxNetworkRetries`) handles transient errors and 429s.
- **Rate limit rationale**: A per-month 30 s cooldown is enough for one account and a few owners, needs no new infrastructure (no Redis), and bounds Stripe calls (each refresh is about `ceil(transactions/100)` list calls plus invoice lookups). No per-owner counter is added.
- **Size guard**: a refresh stops with a clear message if it exceeds a page cap (50 pages, 5,000 transactions) so a runaway month cannot exhaust the function; the old snapshot is kept.
- **Alternatives**: In-memory limiter (not shared between serverless instances). Redis/Upstash (new dependency for one button). Unlimited refresh (burns Stripe rate limit).

## R7. Test mode versus live mode

- **Decision**: `stripe-mode.ts` returns `"live"` when the secret key starts with `sk_live_` / `rk_live_` (which `env()` already allows only with `BILLING_LIVE=true`), otherwise `"test"`. Each Stripe object is parsed with `livemode: z.boolean()` and the fetch fails if any object's `livemode` disagrees with the site's mode. The snapshot, every line and every adjustment store `mode`; `getMonthRevenue` returns null for a snapshot whose mode is not the site's mode (so the owner sees "needs a refresh", never stale other-mode figures). Closing stores the mode; a month closed in test mode shows a permanent "Test mode" marker.
- **Rationale**: The key already decides which Stripe account mode is read, so reading both is impossible by construction; the checks make a mix-up loud instead of silent.
- **Alternatives**: A separate environment flag for mode (can disagree with the key; rejected).

## R8. One source per month and the manual fallback

- **Decision**: `MonthlyRevenue.source` is the single source. `saveRevenue` already refuses when `source !== "MANUAL"` (`read-only`). Switching an open month to manual or to Stripe goes through `service.switchSource`, which in one transaction locks the month, refuses if closed, deletes the current revenue row and its lines, appends a `RevenueSourceSwitch` (who, when, from, to, plus the discarded gross, VAT, fees, refunds, mode and fetchedAt), and leaves history (`RevenueChange`, past switches) intact. After switching to Stripe the owner refreshes to fill the figures; after switching to manual the month shows "not entered" until the owner types them.
- **Months without data**: a month with no row offers both actions. If Stripe has no transactions at or before the month's end (one cached "first transaction" lookup), the page says so and recommends manual entry.
- **Stripe unreachable**: the last good snapshot stays visible; the page also offers "Enter by hand instead".
- **Closing** requires a row; for `GATEWAY` rows it also requires zero skipped lines and `mode` equal to the site's mode. The frozen `EarningsMonth` stores source, mode and fetchedAt.
- **Alternatives**: Keep both sets of figures and pick one at close (invites silent mixing). Auto-fallback to manual on error (silent source change, forbidden by spec).

## R9. Tests and fixtures

- **Decision**: `scripts/record-stripe-fixtures.ts` (run by hand against the Stripe test account) writes JSON pages to `tests/fixtures/stripe/` after stripping any customer details. Tests replay them through a fake client that serves pages by cursor. Scenarios: normal month; refunds; partial refund; late refund after close; pagination (3 pages, `has_more` chain, id duplicates across pages ignored); Warsaw boundary (23:30 and 00:30 across month ends, and the daylight-saving change in March and October); test vs live (mismatched `livemode` rejected, stored snapshot not reused across modes). Additional pure tests: zod rejects missing/odd fields; non-EUR line skipped; idempotent refresh; cooldown; roles; source switch; closed month untouched.
- **Rationale**: Recorded fixtures catch real Stripe shapes; no network in CI.

## R10. Unknowns resolved

All "NEEDS CLARIFICATION" items from the plan's Technical Context are resolved above; the only items awaiting a human are the three Open Points in `plan.md`.

## Implementation findings (recorded during /speckit-implement, 2026-12-03)

These replace or refine the decisions above where building them showed something the plan could not know.

### R2 settled: the real Stripe shapes (test account, API version 2026-10-28.endive)

`scripts/record-stripe-fixtures.ts` (read-only, test key only) recorded one real charge, its invoice and its invoice payment into `tests/fixtures/stripe/recorded-*.json`. What they showed:

- A balance transaction expands `source` to the **charge** (`object: "charge"`, with `livemode`, `created`, `payment_intent`). The charge has **no `invoice` field**; the link to the invoice is the **invoice payment** (`payment.payment_intent`), listed with `payment[type]=payment_intent` and `expand[]=data.invoice`. That is one call per payment (not two).
- A subscription payment is one whose invoice has `parent.type === "subscription_details"`. The invoice tax is `total_taxes[].amount` (the real payment had a tax rate with `taxability_reason: "not_collecting"` and amount 0).
- A **refund** object has no `livemode`; the mode is read from its expanded `charge`. A balance transaction itself has no `livemode`.
- Only one real charge exists in the account, so refunds, partial refunds, month-end payments and late refunds cannot be recorded without creating test payments and refunds in the Stripe account. The tests therefore build those scenarios from the recorded shapes (`tests/helpers/stripe-scenarios.ts`), changing only amounts, dates, ids and mode. Replacing them with recordings of real refunds is possible later by creating test refunds and re-running the script.

### Refunds use one signed amount

A refund, a lost dispute and a won dispute are the same case: money returned is positive, a won dispute (reversal) is negative. Late and VAT rules apply to the signed amount, so a reversal needs no special case. A consequence of the owner-confirmed rule "VAT = collected minus refunded": in a month whose refunds return more VAT than the month collected, the **VAT figure is negative** and the refunds figure still shows the gross amount returned. The arithmetic of net revenue is unchanged and correct; the figures are stored as signed integers.

### Changes from the plan

| Plan | Built | Why |
|------|-------|-----|
| Invoice lookups skip invoices already stored | Not built; every refresh looks each payment's invoice up again | Skipping needs the invoice total and tax stored per line; one call per payment with concurrency 10 is simple and fast enough |
| Concurrency 5, "about 20 s" for ~2,000 payments | Concurrency 10; at most **1,500 distinct payments** per refresh (`too-large` beyond); page `maxDuration = 60` | Real Stripe latency is not measured yet; the cap keeps one refresh within one function run |
| "Stripe has no data" from a first-transaction lookup | From our own subscription records (`Subscription.stripeCreatedAt`, earliest) | Stripe's list API cannot return the oldest transaction, and view time must not call Stripe |
| `lastRefreshAttemptAt` on `MonthlyRevenue` | On `EarningsMonth` | The cooldown is claimed before the first row exists |
| `listRevenueLines` as a server action | Read by the page itself (`?lines=N`), server-rendered with Previous/Next links | No client state needed; links are keyboard friendly and the list has a visible end |
| Unique `(mode, stripeRef)` as a partial index | Plain `@@unique([mode, stripeRef])` | Postgres treats NULLs as distinct, so hand-entered adjustments never clash, and Prisma can track a plain index |
| Lines already stored for a frozen month | `createMany` with `skipDuplicates` | A late refund can appear in several months' scan windows; the frozen line keeps its place |
| Dispute fee, dispute reversals | Dispute fee counted in fees; dispute and reversal amounts as signed refunds | One rule for all refund-like items |

### Not verified against real Stripe yet

- Refunds, disputes and account-level fee transactions have not been read from a real Stripe response (none exist in the test account). The schemas for `refund` and `dispute` sources follow Stripe's documented objects and the installed SDK types.
- Real latency and rate-limit behaviour of a large month.
- The migration has been written and diffed offline but **not applied** to any database.
