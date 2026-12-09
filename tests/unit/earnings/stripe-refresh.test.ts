import { describe, expect, it } from "vitest";
import { creatorViews, owner, setupEarnings } from "../../helpers/earnings-memory";
import { gatewayFor, moneyOf } from "../../helpers/stripe-gateway";
import { Scenario, type PaymentOptions } from "../../helpers/stripe-scenarios";

// An owner refresh fills an open month from Stripe (spec 016 US1, FR-001, FR-005, FR-010, SC-010). November 2026 has ended by the default clock.

const month = "2026-11";
const a: PaymentOptions = { id: "a", at: "2026-11-05T10:00:00Z", amount: 400, fee: 38, tax: 75 };
const b: PaymentOptions = { id: "b", at: "2026-11-12T10:00:00Z", amount: 4080, fee: 77, tax: 763 };
const refundOfA = { id: "r1", at: "2026-11-20T10:00:00Z", amount: 400, of: a };
const views = { [month]: [creatorViews("ann", 3), creatorViews("bob", 1)] };

describe("refreshing a month from Stripe", () => {
  it("fills gross, VAT, fees and refunds, labels them Stripe with the mode and fetch time, and keeps them", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a).payment(b).refund(refundOfA));
    const { service, state, clock } = setupEarnings({ gateway, mode: "TEST", views });

    const result = await service.refreshRevenue(owner, month);
    expect(result).toEqual({ ok: true, fetchedAt: clock.now, changed: true });

    expect(state.revenue.get(month)).toMatchObject({
      source: "GATEWAY",
      mode: "TEST",
      fetchedAt: clock.now,
      currency: "EUR",
      grossCents: 4480,
      vatCents: 838 - 75,
      feesCents: 115,
      refundsCents: 400,
    });
    // The lines behind the figures are stored with the month.
    expect(state.lines.get(month)?.filter((l) => l.status === "COUNTED")).toHaveLength(3);
  });

  it("viewing the month makes no Stripe call: the stored figures are read", async () => {
    const { gateway, calls } = gatewayFor(new Scenario().payment(a));
    const { service } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    const afterRefresh = calls.balanceTransactions + calls.invoicePayments;
    for (let i = 0; i < 3; i += 1) await service.getStatement(owner, month);
    expect(calls.balanceTransactions + calls.invoicePayments).toBe(afterRefresh);
  });

  it("the statement shows the Stripe source, mode and fetch time, and can be closed once fetched", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service, clock } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    const s = (await service.getStatement(owner, month))!;
    expect(s.revenue).toMatchObject({ source: "GATEWAY", mode: "TEST", fetchedAt: clock.now });
    expect(s).toMatchObject({ stripeConfigured: true, siteMode: "TEST", canRefresh: true, canClose: true });
  });

  it("gives the same net, pool and shares as the same four numbers typed by hand (the source never changes the earnings logic)", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a).payment(b).refund(refundOfA));
    const viaStripe = setupEarnings({ gateway, mode: "TEST", views });
    await viaStripe.service.refreshRevenue(owner, month);
    const stripeRow = viaStripe.state.revenue.get(month)!;

    const byHand = setupEarnings({
      views,
      revenue: { [month]: { grossCents: stripeRow.grossCents, vatCents: stripeRow.vatCents, feesCents: stripeRow.feesCents, refundsCents: stripeRow.refundsCents } },
    });
    expect(moneyOf((await viaStripe.service.getStatement(owner, month))!)).toEqual(moneyOf((await byHand.service.getStatement(owner, month))!));
  });

  it("a month with no payments shows zeros labelled Stripe, not hand entry", async () => {
    const { gateway } = gatewayFor(new Scenario());
    const { service } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    const s = (await service.getStatement(owner, month))!;
    expect(s.revenue).toMatchObject({ source: "GATEWAY", grossCents: 0 });
  });

  it("a second refresh replaces the figures and lines together and reports nothing changed when Stripe has nothing new", async () => {
    const scenario = new Scenario().payment(a);
    const { gateway } = gatewayFor(scenario);
    const { service, state, clock } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    clock.now = new Date(clock.now.getTime() + 60_000);
    expect(await service.refreshRevenue(owner, month)).toMatchObject({ ok: true, changed: false });

    scenario.payment(b);
    clock.now = new Date(clock.now.getTime() + 60_000);
    expect(await service.refreshRevenue(owner, month)).toMatchObject({ ok: true, changed: true });
    expect(state.revenue.get(month)).toMatchObject({ grossCents: 4480, fetchedAt: clock.now });
    expect(state.lines.get(month)).toHaveLength(2);
  });

  it("refuses a month that is hand-entered, a future month and a bad month, without calling Stripe", async () => {
    const { gateway, calls } = gatewayFor(new Scenario().payment(a));
    const { service } = setupEarnings({ gateway, mode: "TEST", views, revenue: { [month]: {} } });
    expect(await service.refreshRevenue(owner, month)).toEqual({ ok: false, reason: "manual" });
    expect(await service.refreshRevenue(owner, "2027-05")).toEqual({ ok: false, reason: "future" });
    expect(await service.refreshRevenue(owner, "soon")).toEqual({ ok: false, reason: "month" });
    expect(calls.balanceTransactions).toBe(0);
  });

  it("says Stripe is unavailable when the site has no Stripe key", async () => {
    const { service } = setupEarnings({ views });
    expect(await service.refreshRevenue(owner, month)).toEqual({ ok: false, reason: "unavailable" });
    expect((await service.getStatement(owner, month))!).toMatchObject({ stripeConfigured: false, siteMode: null, canRefresh: false });
  });

  it("hand entry is unchanged: it still saves and still reads as hand-entered", async () => {
    const { service } = setupEarnings({ views });
    await service.saveRevenue(owner, { month, figures: { grossCents: 1000, vatCents: 100, feesCents: 10, refundsCents: 0 }, expectedVersion: 0 });
    expect((await service.getStatement(owner, month))!.revenue).toMatchObject({ source: "MANUAL", grossCents: 1000 });
  });
});
