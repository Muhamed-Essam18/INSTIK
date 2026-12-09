import { createStripeMonthFetcher } from "@/lib/earnings/stripe-fetch";
import { fakeStripe, type FakeStripeOptions, type Scenario } from "./stripe-scenarios";

/** The real Stripe fetcher over a fake Stripe client that replays a scenario. Returns the gateway and the call counters. */
export function gatewayFor(scenario: Scenario, options: FakeStripeOptions = {}) {
  const { client, calls } = fakeStripe(scenario, options);
  return { gateway: createStripeMonthFetcher(client), calls };
}

/** Everything in the statement that does not depend on where the figures came from. */
export const moneyOf = (s: NonNullable<Awaited<ReturnType<ReturnType<typeof import("@/lib/earnings/service").createEarningsService>["getStatement"]>>>) => ({
  netCents: s.netCents,
  poolCents: s.poolCents,
  instikCents: s.instikCents,
  totalViews: s.totalViews,
  lines: s.lines.map((l) => ({ creatorId: l.creatorId, views: l.views, earningsCents: l.earningsCents, shareBasisPoints: l.shareBasisPoints })),
});
