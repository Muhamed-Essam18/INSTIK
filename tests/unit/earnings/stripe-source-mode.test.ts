import { describe, expect, it } from "vitest";
import { createStripeRevenueSource, type MonthRevenue } from "@/lib/earnings/revenue-source";
import { createStripeMonthFetcher } from "@/lib/earnings/stripe-fetch";
import { fakeStripe, Scenario } from "../../helpers/stripe-scenarios";

// Test mode and live mode are never mixed (spec 016 US5, FR-022 to FR-024).

const row = (over: Partial<MonthRevenue> = {}): MonthRevenue => ({
  month: "2026-10",
  currency: "EUR",
  grossCents: 400,
  vatCents: 75,
  feesCents: 38,
  refundsCents: 0,
  source: "GATEWAY",
  version: 0,
  mode: "TEST",
  fetchedAt: new Date("2026-10-31T10:00:00Z"),
  ...over,
});

describe("the Stripe revenue source", () => {
  it("returns the stored Stripe figures when they were fetched in the mode the site runs in", async () => {
    const source = createStripeRevenueSource({ read: async () => row(), mode: "TEST" });
    expect(await source.getMonthRevenue("2026-10")).toMatchObject({ grossCents: 400, mode: "TEST" });
  });

  it("returns nothing for figures fetched in the other mode (a live site never sees test figures, and the reverse)", async () => {
    expect(await createStripeRevenueSource({ read: async () => row({ mode: "TEST" }), mode: "LIVE" }).getMonthRevenue("2026-10")).toBeNull();
    expect(await createStripeRevenueSource({ read: async () => row({ mode: "LIVE" }), mode: "TEST" }).getMonthRevenue("2026-10")).toBeNull();
  });

  it("returns nothing for hand-entered figures, and for a month with no row", async () => {
    expect(await createStripeRevenueSource({ read: async () => row({ source: "MANUAL", mode: null, fetchedAt: null }), mode: "TEST" }).getMonthRevenue("2026-10")).toBeNull();
    expect(await createStripeRevenueSource({ read: async () => null, mode: "TEST" }).getMonthRevenue("2026-10")).toBeNull();
  });

  it("makes no Stripe call at all: reading is only reading what was stored", async () => {
    const { calls } = fakeStripe(new Scenario());
    await createStripeRevenueSource({ read: async () => row(), mode: "TEST" }).getMonthRevenue("2026-10");
    expect(calls.balanceTransactions + calls.invoicePayments).toBe(0);
  });
});

describe("fetching refuses objects from the other mode", () => {
  const live = { id: "l", at: "2026-10-05T10:00:00Z", amount: 400, fee: 38, tax: 75, livemode: true };
  const test = { ...live, id: "t", livemode: false };

  it("a test-mode site that is shown a live payment fails with wrong-mode and returns nothing", async () => {
    const { client } = fakeStripe(new Scenario().payment(test).payment(live));
    await expect(createStripeMonthFetcher(client).fetchMonth({ month: "2026-10", mode: "TEST", lateScanFrom: null })).rejects.toMatchObject({ kind: "wrong-mode" });
  });

  it("a live-mode site that is shown a test payment fails the same way", async () => {
    const { client } = fakeStripe(new Scenario().payment(test));
    await expect(createStripeMonthFetcher(client).fetchMonth({ month: "2026-10", mode: "LIVE", lateScanFrom: null })).rejects.toMatchObject({ kind: "wrong-mode" });
  });

  it("each mode reads its own payments cleanly", async () => {
    const t = await createStripeMonthFetcher(fakeStripe(new Scenario().payment(test)).client).fetchMonth({ month: "2026-10", mode: "TEST", lateScanFrom: null });
    const l = await createStripeMonthFetcher(fakeStripe(new Scenario().payment(live)).client).fetchMonth({ month: "2026-10", mode: "LIVE", lateScanFrom: null });
    expect(t.transactions).toHaveLength(1);
    expect(l.transactions).toHaveLength(1);
  });
});
