# Feature Specification: Stripe Revenue for Creator Earnings

**Feature Branch**: `016-stripe-revenue`

**Created**: 2026-12-02

**Status**: Draft

**Input**: User description: "Stripe revenue for creator earnings. The owner earnings page fills each month's figures from Stripe automatically: gross subscription revenue, VAT, payment fees and refunds, in the month's currency, using Europe/Warsaw month boundaries as in spec 011. The 80/20 split, counted views, rounding and month closing stay exactly as in spec 011; only the source of the figures changes. Before a month is closed, the owner sees the Stripe figures with when they were last fetched, can refresh them, and can see which payments they come from. Manual entry stays available as a fallback, clearly marked, for months before Stripe or if Stripe can't be reached. A month never mixes both sources silently. A closed month never changes, even if Stripe reports a later refund; late refunds are shown as an adjustment for the next open month. Test mode and live mode are never mixed: figures only come from the mode the site is running in. Out of scope: automatic payouts to creators (Stripe Connect)."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Owner sees a month's figures filled from Stripe (Priority: P1)

An owner opens the Earnings page and picks an open month. Instead of typing four numbers, they see gross subscription revenue, VAT, payment fees and refunds already filled in from Stripe, in the month's currency, with a clear label saying the source is Stripe. Net revenue, the 80/20 split and each creator's share work exactly as before.

**Why this priority**: This is the whole point of the feature: the owner stops copying numbers by hand and the statement reflects real payments.

**Independent Test**: With a month that has known test payments (for example three subscriptions with VAT and fees, and one refund), open the month and check the four figures match the payments, and that net, pool and creator shares follow from them.

**Acceptance Scenarios**:

1. **Given** an open month with payments in Stripe, **When** the owner opens that month, **Then** gross, VAT, fees and refunds are shown from Stripe, labelled "From Stripe", in the month's currency, and the statement below them is computed as in spec 011.
2. **Given** payments made at 23:30 on the last day of a month and 00:30 on the first day of the next, in Europe/Warsaw time, **Then** each belongs to the month of its Warsaw local time, not UTC.
3. **Given** a month with no payments in Stripe, **Then** the page shows zero figures labelled as coming from Stripe, with a calm note that no payments were found, and it does not silently fall back to manual entry.
4. **Given** the same Stripe payments, **When** the page is opened again, **Then** the same figures and the same statement result.

---

### User Story 2 - Owner checks freshness, refreshes and inspects the payments (Priority: P1)

For a month that is not closed, the owner sees when the Stripe figures were last fetched. They can refresh at any time to pull the latest from Stripe, and they can open a list of the payments the figures are made of, so they can check any number against Stripe.

**Why this priority**: Money figures that cannot be checked will not be trusted; the owner is about to lock them.

**Independent Test**: Note the figures and "last fetched" time, make a new test payment in Stripe, refresh, and check the figures, the time and the payment list all update.

**Acceptance Scenarios**:

1. **Given** an open month showing Stripe figures, **Then** the page shows when they were last fetched, in Europe/Warsaw time.
2. **Given** the owner refreshes, **Then** the figures, the payment list and the "last fetched" time update together; during the refresh the old figures stay visible and the owner is told it is working.
3. **Given** the owner opens the payment list, **Then** each line shows the date, the kind (payment or refund), the gross amount, VAT, fee and net contribution, and the lines add up to exactly the four figures shown.
4. **Given** the user is not an owner (a creator, a learner, a signed-out visitor), **Then** the figures, the payment list and the refresh action are refused on the server with no data returned.
5. **Given** two owners refresh at the same moment, **Then** the figures stay consistent and nothing is counted twice.

---

### User Story 3 - Manual entry stays as a clearly marked fallback (Priority: P2)

For months before Stripe was in use, or when Stripe cannot be reached, the owner can still type the four figures. Manually entered figures are clearly marked as "Entered by hand". A month is always entirely one source or the other; the owner chooses which, knowingly, and the page always says which is in use.

**Why this priority**: Older months have no Stripe data, and an outage must not stop the owner closing a month; but it is secondary to the automatic path.

**Independent Test**: For a month before Stripe, enter figures by hand and check the "Entered by hand" label; switch an open month from Stripe to manual and back, and check the other source's figures are never blended in.

**Acceptance Scenarios**:

1. **Given** a month before the first Stripe payment, **Then** the page offers manual entry and says that no Stripe data exists for that month.
2. **Given** Stripe cannot be reached, **Then** the last fetched Stripe figures (if any) stay visible, marked with their fetch time and a plain message that the refresh failed, and the owner may switch the month to manual entry.
3. **Given** a month using manual figures, **Then** every figure carries the "Entered by hand" label and none of the figures is taken from Stripe; the same holds in reverse.
4. **Given** the owner switches an open month's source, **Then** they confirm it first, the page says that the other source's figures will no longer be used, and the change is recorded with who and when.
5. **Given** a month closed with manual figures, **Then** the closed statement still says "Entered by hand".

---

### User Story 4 - Closed months never change; late refunds become an adjustment (Priority: P2)

When the owner closes a month, the figures at that moment are locked, whatever their source. If Stripe later reports a refund that belongs to a closed month, the closed month stays exactly as it was, and the refund appears in the next open month as a labelled adjustment, handled like any adjustment in spec 011.

**Why this priority**: It protects money that has already been promised to creators and keeps every past statement trustworthy.

**Independent Test**: Close a month, create a refund in Stripe for a payment from that month, refresh the next open month, and check the closed month is unchanged and the open month shows the refund as an adjustment naming the month it relates to.

**Acceptance Scenarios**:

1. **Given** a closed month, **When** Stripe reports a refund for one of its payments, **Then** the closed month's figures, shares and earnings do not change, and no fetch or refresh can be run for it.
2. **Given** a refund made after the month of its payment was closed, **Then** it appears as an adjustment in the next open month, labelled with the month it relates to and the payment it comes from, and it reduces that month's net revenue before the 80/20 split.
3. **Given** the same late refund is fetched repeatedly, **Then** it appears as one adjustment only, and it is not also counted in that open month's own refunds figure.
4. **Given** an adjustment already shown in an open month, **When** that month is closed, **Then** the adjustment is locked in with it.

---

### User Story 5 - Test mode and live mode are never mixed (Priority: P2)

The site runs either in Stripe test mode or in live mode. Figures only ever come from the mode the site is running in. Owners can see which mode the figures come from, and test-mode figures cannot end up in a live statement, or the other way round.

**Why this priority**: Mixing fake payments into real payout calculations would be a costly mistake.

**Independent Test**: Create payments in both modes, run the site in one mode and check only that mode's payments appear; switch the site's mode and check the stored figures are not reused across modes.

**Acceptance Scenarios**:

1. **Given** the site runs in live mode, **Then** only live payments are counted and the page says "Live".
2. **Given** the site runs in test mode, **Then** only test payments are counted and the page shows a visible "Test mode, not real money" notice.
3. **Given** figures fetched in one mode and the site later runs in the other, **Then** the earlier figures are not shown as if they belonged to the current mode, and open months must be fetched again.
4. **Given** a month closed while the site ran in test mode, **Then** the closed statement carries a "Test mode" marker permanently.

---

### Edge Cases

- A payment in a currency other than the month's currency: it is not silently converted; the page lists it as skipped with the reason, and the month cannot be closed on Stripe figures until it is resolved or the month is switched to manual.
- A month's payments change between two fetches (a refund, a dispute): the owner sees the new figures after refreshing; nothing changes by itself while the page is open.
- Disputes or chargebacks lost: counted as refunds in the month they are recorded, and shown in the payment list as such.
- Failed, pending or uncaptured payments are not revenue and are not counted; the payment list says how many were left out.
- Non-subscription charges (if the Stripe account ever has any) are left out of the figures and shown on the page as a count, for information only.
- Free trials, zero-amount invoices and fully discounted invoices produce no revenue and may appear as zero lines or not at all.
- Refunds exceeding gross, or VAT plus fees plus refunds exceeding gross: net is shown as €0.00 as in spec 011.
- A very large number of payments in a month: the figures are still complete and exact; the payment list has a visible end with paging, never infinite scroll.
- Attempting to close a month whose Stripe figures have never been fetched, or whose last fetch failed with no usable figures: closing is refused with a plain message saying what to do.
- The month in progress: Stripe figures are labelled as estimates, as in spec 011.
- Amounts are always whole cents; no fractional cents appear.

## Requirements *(mandatory)*

### Functional Requirements

**Stripe as the source of a month's figures**

- **FR-001**: For an open month using Stripe, the system MUST fill gross subscription revenue, VAT, payment fees and refunds from Stripe, as whole cents with the month's currency, in the same monthly revenue record that spec 011 uses.
- **FR-002**: A payment or refund MUST belong to the month of its own date and time in Europe/Warsaw, with the first instant of the month at 00:00 Warsaw time (daylight saving included).
- **FR-003**: Only successfully paid subscription payments MUST count as revenue; failed, pending, uncaptured and zero-amount items MUST NOT.
- **FR-004**: Gross MUST be the amount customers paid including VAT; VAT MUST be the VAT collected on those payments minus the VAT returned on refunds (so a refund never removes its VAT twice from net revenue); payment fees MUST be the fees Stripe charged on those payments; refunds MUST be the amounts refunded (including lost disputes) in that month. All four MUST be whole cents.
- **FR-005**: Net revenue, the 80/20 pool, counted views, shares, rounding and closing MUST work exactly as in spec 011, and MUST depend only on the four figures and adjustments, never on where they came from.
- **FR-006**: Payments in a currency other than the month's currency MUST NOT be silently converted or summed; they MUST be listed as skipped with a reason, and the month MUST NOT be closable on Stripe figures while any exist.

**Visibility, refresh and drill-down**

- **FR-007**: For a month that is not closed, the page MUST show the source (Stripe or by hand), the mode (Live or Test) and, for Stripe, when the figures were last fetched in Europe/Warsaw time.
- **FR-008**: An owner MUST be able to refresh an open month's Stripe figures at any time; a refresh MUST replace the figures, payment list and fetched time together, or change nothing at all if it fails.
- **FR-009**: The owner MUST be able to see the payments and refunds each figure is made of, each line showing date, kind, gross, VAT, fee and net contribution, and the lines MUST add up exactly to the four figures.
- **FR-010**: Repeating a fetch for unchanged Stripe data MUST give identical figures; the same payment MUST never be counted twice, including under simultaneous refreshes.
- **FR-011**: If Stripe cannot be reached or refuses a fetch, the page MUST keep the last good figures with their fetched time, say plainly that the refresh failed and what the owner can do next, and MUST NOT show zeros or partial figures in their place.

**Manual fallback and one source per month**

- **FR-012**: Manual entry of the four figures MUST remain available for open months, and every manually entered figure MUST be labelled "Entered by hand" wherever it is shown, including on closed statements.
- **FR-013**: Each month MUST use exactly one source at a time (Stripe or by hand); the system MUST NEVER add, merge or average the two, and the page MUST always say which one is in use.
- **FR-014**: Switching an open month between sources MUST require an owner's explicit confirmation stating that the other source's figures will no longer be used, and MUST be recorded with who, when, and from which source to which, together with the totals being discarded (gross, VAT, fees, refunds, and for Stripe figures the mode and when they were fetched), so what was set aside can always be seen.
- **FR-015**: Months before the first Stripe payment MUST default to manual entry, with a note that Stripe has no data for them.
- **FR-016**: Manual figures MUST keep the rules from spec 011: whole cents, no negatives, who and when recorded, refused for a closed month.

**Closed months and late refunds**

- **FR-017**: Closing a month MUST store its final figures, their source, the mode and the time they were fetched (if from Stripe), and lock them exactly as in spec 011.
- **FR-018**: A closed month MUST NEVER change because of anything in Stripe; no fetch, refresh or switch of source MUST be possible for it.
- **FR-019**: A refund or dispute that belongs to a payment from a closed month and happens after that month closed MUST appear as a labelled adjustment in the next open month, naming the month and payment it relates to, and following the adjustment rules of spec 011 (applied to net revenue before the 80/20 split).
- **FR-020**: A late refund MUST become one adjustment only, however many times it is fetched, and MUST NOT also be counted in the closed month's figures or in the open month's own refunds.
- **FR-021**: A month MUST NOT be closable when it has not ended in Europe/Warsaw time, when it has no figures (neither fetched nor entered), or when its Stripe figures have unresolved skipped items.

**Test and live mode**

- **FR-022**: Figures MUST only be fetched from the Stripe mode the site is running in; the other mode's payments MUST never be read into the figures.
- **FR-023**: Every stored Stripe figure and payment line MUST remember its mode; figures stored in one mode MUST NOT be shown or used when the site runs in the other.
- **FR-024**: The page MUST always show the current mode, with a visible "Test mode, not real money" notice in test mode, and a month closed in test mode MUST carry a permanent "Test mode" marker.

**Access, safety and presentation**

- **FR-025**: Fetching, refreshing, viewing the payment list and switching source MUST be available to owners only and refused on the server for everyone else, with no data returned; creators MUST NOT see Stripe figures, payments or customer details.
- **FR-026**: The payment list MUST NOT show more about customers than is needed to check a figure (for example a payment reference and date, not names or email addresses), consistent with the project's privacy rules.
- **FR-027**: Stripe secrets MUST never be sent to the browser, shown in the page or written to logs.
- **FR-028**: Every action MUST give plain, calm messages in the project's voice that say what happened and what to do next, with accessible labels, 44px targets, text alternatives and visible ends on lists.
- **FR-029**: The product MUST NOT send money or pay creators; payouts stay manual and recorded as in spec 011.

### Key Entities *(include if feature involves data)*

- **Monthly revenue (extended)**: The four figures for one month with currency, as in spec 011, now also recording the source (Stripe or by hand), the mode (Live or Test) and, for Stripe, when it was last fetched.
- **Revenue line**: One payment or refund that contributes to a Stripe-sourced month: date, kind, gross, VAT, fee, net contribution, mode, a payment reference, and whether it was left out and why.
- **Source switch record**: Who changed an open month's source, when, and from which to which.
- **Adjustment (from a late refund)**: As in spec 011, here created from a refund of a payment from a closed month, with the month and payment it relates to, appearing once in the next open month.
- **Monthly statement / Month close**: As in spec 011, now also carrying the source, mode and fetched time at the moment of closing.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An owner can open any open month with Stripe payments and see all four figures filled in without typing any number.
- **SC-002**: For a test month with known payments, the four figures equal the payment records exactly, to the cent, in every check.
- **SC-003**: An owner can verify any one of the four figures against its payments in under 2 minutes using only the page.
- **SC-004**: After pressing refresh, new Stripe activity shows in the figures within one minute.
- **SC-005**: 100% of Stripe-sourced months show their source, mode and last fetched time; 0 months ever contain figures from both sources.
- **SC-006**: 0 closed months change after closing, across every test that adds later refunds, refreshes or source switches.
- **SC-007**: Every late refund for a closed month appears exactly once, in the next open month, in 100% of test scenarios.
- **SC-008**: 0 test-mode figures appear in live statements and 0 live figures in test statements across every test.
- **SC-009**: When Stripe cannot be reached, the owner still sees the last good figures or the manual fallback within one screen, and can close a month using manual entry.
- **SC-010**: The 80/20 split, shares and rounding give the same results as spec 011 for identical figures, whatever the source.

## Assumptions

- The month's currency is EUR for now, as decided for the product; revenue in other currencies is not expected and is reported rather than converted.
- Subscriptions are already sold through Stripe (spec 007), so the payments to read are the ones those subscriptions created.
- VAT, fees and refunds are available from Stripe for each payment; where Stripe reports them later (for example fees that settle after the payment), a refresh picks them up while the month is open.
- A refund counts in the month it happened; it is "late" when the month of its original payment is already closed. A refund in an open month for a payment from another still-open month simply counts in the month it happened; the plan documents this rule.
- Manual figures already stored for earlier months stay as they are and keep the "Entered by hand" label.
- Refreshing is done by the owner on demand; no automatic background fetching is required.
- Out of scope: automatic payouts to creators and Stripe Connect; changes to the 80/20 rule, counted views, rounding or closing; currency conversion; any change to how learners pay.
