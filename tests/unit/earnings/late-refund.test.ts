import { describe, expect, it } from "vitest";
import { creatorViews, owner, setupEarnings } from "../../helpers/earnings-memory";
import { gatewayFor } from "../../helpers/stripe-gateway";
import { Scenario, type PaymentOptions } from "../../helpers/stripe-scenarios";

// A closed month never changes. A refund that belongs to one becomes ONE adjustment in the open month (spec 016 US4, FR-018 to FR-020).
// October is closed, November is open (and has ended by the default clock, 3 December).

const month = "2026-11";
const octPayment: PaymentOptions = { id: "o1", at: "2026-10-10T10:00:00Z", amount: 400, fee: 38, tax: 75 };
const novPayment: PaymentOptions = { id: "n1", at: "2026-11-04T10:00:00Z", amount: 400, fee: 38, tax: 75 };
const views = { [month]: [creatorViews("ann", 1)] };
const closedOctober = { "2026-10": { grossCents: 400, vatCents: 75, feesCents: 38, refundsCents: 0, netCents: 287, poolCents: 230, instikCents: 57, totalViews: 1 } };
const later = (clock: { now: Date }) => {
  clock.now = new Date(clock.now.getTime() + 60_000);
};

describe("a refund in November for a payment from closed October", () => {
  const scenario = () => new Scenario().payment(octPayment).payment(novPayment).refund({ id: "r1", at: "2026-11-08T10:00:00Z", amount: 400, of: octPayment });

  it("becomes one adjustment in November, naming October and the refund, and is not in November's refunds", async () => {
    const { gateway } = gatewayFor(scenario());
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views, closedMonths: closedOctober });
    expect((await service.refreshRevenue(owner, month)).ok).toBe(true);

    expect(state.adjustments).toHaveLength(1);
    expect(state.adjustments[0]).toMatchObject({
      month,
      amountCents: -(400 - 75), // the refund less its VAT part, so it reduces net revenue before the 80/20 split
      currency: "EUR",
      relatesToMonth: "2026-10",
      stripeRef: "txn_r1",
      mode: "TEST",
    });
    expect(state.adjustments[0].note).toContain("2026-10");
    expect(state.adjustments[0].note).toContain("txn_r1");
    expect(state.revenue.get(month)).toMatchObject({ refundsCents: 0, grossCents: 400, vatCents: 75 });
    expect(state.lines.get(month)?.find((l) => l.stripeId === "txn_r1")).toMatchObject({ status: "LATE" });
  });

  it("the adjustment reduces November's net before the split, like any adjustment", async () => {
    const { gateway } = gatewayFor(scenario());
    const { service } = setupEarnings({ gateway, mode: "TEST", views, closedMonths: closedOctober });
    await service.refreshRevenue(owner, month);
    const s = (await service.getStatement(owner, month))!;
    expect(s.adjustmentsCents).toBe(-325);
    expect(s.netCents).toBe(Math.max(0, 400 - 75 - 38 - 0 - 325)); // gross - VAT - fees - refunds + adjustment, never below zero
  });

  it("is still one adjustment after any number of refreshes", async () => {
    const { gateway } = gatewayFor(scenario());
    const { service, state, clock } = setupEarnings({ gateway, mode: "TEST", views, closedMonths: closedOctober });
    for (let i = 0; i < 4; i += 1) {
      await service.refreshRevenue(owner, month);
      later(clock);
    }
    expect(state.adjustments).toHaveLength(1);
    expect(state.revenue.get(month)?.refundsCents).toBe(0);
  });

  it("leaves the closed month exactly as it was, and refreshing it is refused without a Stripe call", async () => {
    const { gateway, calls } = gatewayFor(scenario());
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views, closedMonths: closedOctober });
    const before = structuredClone(state.closed.get("2026-10"));
    await service.refreshRevenue(owner, month);
    expect(state.closed.get("2026-10")).toEqual(before);
    expect(state.revenue.has("2026-10")).toBe(false);

    const used = calls.balanceTransactions;
    expect(await service.refreshRevenue(owner, "2026-10")).toEqual({ ok: false, reason: "closed" });
    expect(calls.balanceTransactions).toBe(used);
  });
});

describe("a refund made in October but fetched after October closed", () => {
  it("lands in November as an adjustment, because October can no longer take it", async () => {
    const scenario = new Scenario().payment(octPayment).refund({ id: "r2", at: "2026-10-30T10:00:00Z", amount: 400, of: octPayment });
    const { gateway } = gatewayFor(scenario);
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views, closedMonths: closedOctober });
    await service.refreshRevenue(owner, month);
    expect(state.adjustments).toHaveLength(1);
    expect(state.adjustments[0]).toMatchObject({ month, relatesToMonth: "2026-10", stripeRef: "txn_r2", amountCents: -325 });
    expect(state.closed.get("2026-10")?.refundsCents).toBe(0);
  });

  it("is found through a run of several closed months", async () => {
    const sept: PaymentOptions = { id: "s1", at: "2026-09-10T10:00:00Z", amount: 400, fee: 38, tax: 75 };
    const scenario = new Scenario().payment(sept).refund({ id: "r3", at: "2026-09-29T10:00:00Z", amount: 400, of: sept });
    const { gateway } = gatewayFor(scenario);
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views, closedMonths: { ...closedOctober, "2026-09": {} } });
    await service.refreshRevenue(owner, month);
    expect(state.adjustments.map((a) => a.relatesToMonth)).toEqual(["2026-09"]);
  });
});

describe("when nothing is closed", () => {
  it("a refund counts in its own month's refunds and makes no adjustment (open months are not late)", async () => {
    const scenario = new Scenario().payment(octPayment).payment(novPayment).refund({ id: "r4", at: "2026-11-08T10:00:00Z", amount: 400, of: octPayment });
    const { gateway } = gatewayFor(scenario);
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    expect(state.adjustments).toEqual([]);
    expect(state.revenue.get(month)).toMatchObject({ refundsCents: 400 });
  });
});

describe("an adjustment already recorded in a month that was then closed", () => {
  it("is locked in with that month, and a later month does not add it again", async () => {
    const scenario = new Scenario().payment(octPayment).payment(novPayment).refund({ id: "r1", at: "2026-11-08T10:00:00Z", amount: 400, of: octPayment });
    const { gateway } = gatewayFor(scenario);
    const { service, state, clock } = setupEarnings({ gateway, mode: "TEST", views, closedMonths: closedOctober });
    await service.refreshRevenue(owner, month);
    await service.closeMonth(owner, month);
    expect(state.closed.get(month)?.adjustmentsCents).toBe(-325);

    // December opens: the same refund sits in November's scan window but already has its adjustment, so it is not repeated.
    clock.now = new Date("2027-01-05T10:00:00Z");
    await service.refreshRevenue(owner, "2026-12");
    expect(state.adjustments).toHaveLength(1);
  });
});
