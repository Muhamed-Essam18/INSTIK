# Quickstart: Validating Stripe Revenue

Prerequisites: dependencies installed, a local database migrated (`npm run db:migrate`), an owner account (`OWNER_EMAILS`), and a Stripe **test** secret key in `STRIPE_SECRET_KEY` with test-mode subscription payments on the account. See `docs/` for the existing Stripe setup (spec 007).

## 1. Automated checks (no network)

```bash
npm test -- tests/unit/earnings        # fixtures replayed through a fake Stripe client
npm run lint && npx tsc --noEmit && npm run build
```

Expected: all earnings tests pass, including the scenarios listed in `research.md` R9: normal month, refunds, partial refund, late refund after close, pagination, Warsaw boundary (and daylight-saving change), test vs live, cooldown, roles, source switch, closed month untouched.

## 2. Record fixtures (once, by hand, test account only)

```bash
npx tsx scripts/record-stripe-fixtures.ts
```

Expected: JSON appears in `tests/fixtures/stripe/` with no customer names or emails. Re-run the unit tests; they must still pass against the recorded shapes.

## 3. Manual end-to-end in test mode

1. In the Stripe test dashboard make three subscription payments dated in the open month, refund one fully and another partly.
2. Sign in as an owner, open the Earnings page, pick the open month.
3. Press **Refresh from Stripe**. Expected: gross, VAT, fees and refunds fill in, labelled "From Stripe", "Test mode, not real money", and "Last fetched" in Warsaw time.
4. Open the payment list. Expected: every payment and refund with date, kind, gross, VAT, fee; lines add up to the four figures.
5. Press Refresh again straight away. Expected: a calm "try again in a few seconds" message, no second Stripe fetch.
6. Make another test payment, wait, refresh. Expected: figures and time update together.
7. Disconnect the network or use a wrong key and refresh. Expected: old figures stay, plain failure message, offer to enter by hand; nothing changed.
8. Switch the month to "Enter by hand", confirm, type figures. Expected: figures labelled "Entered by hand", no Stripe figure mixed in; the switch is recorded.

## 4. Closing and late refunds

1. In a past month with Stripe figures, close it. Expected: statement frozen; no refresh or switch possible.
2. Refund one of that month's payments in Stripe.
3. Refresh the current open month. Expected: one adjustment "Refund for <month>" appears, reduces net before the split; the closed month is unchanged. Refresh again: still one adjustment.

## 5. Modes

Run the site with a live key only when `BILLING_LIVE=true`. Expected: only live payments appear; figures fetched in test mode are not shown when the site runs live (the month asks for a refresh); a month closed in test mode keeps its "Test mode" marker.

## References

Data fields: `data-model.md`. Interfaces and refusals: `contracts/`. Decisions and the open points to confirm: `research.md` and `plan.md`.
