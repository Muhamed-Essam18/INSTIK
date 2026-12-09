import { describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/roles/forbidden";
import { creatorActor, creatorViews, learnerActor, owner, setupEarnings } from "../../helpers/earnings-memory";
import { gatewayFor } from "../../helpers/stripe-gateway";
import { Scenario, type PaymentOptions } from "../../helpers/stripe-scenarios";

// A month is entirely one source or the other; moving between them is deliberate and recorded (spec 016 US3, FR-012 to FR-016).

const month = "2026-11";
const a: PaymentOptions = { id: "a", at: "2026-11-05T10:00:00Z", amount: 400, fee: 38, tax: 75 };
const handFigures = { grossCents: 1000, vatCents: 100, feesCents: 10, refundsCents: 5 };
const views = { [month]: [creatorViews("ann", 2)] };

describe("switching a month's source", () => {
  it("from Stripe to hand: the Stripe figures and lines go, the month has no figures yet, and the discarded totals are recorded", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service, state, clock } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    const fetchedAt = state.revenue.get(month)!.fetchedAt;

    expect(await service.switchSource(owner, { month, to: "MANUAL" })).toEqual({ ok: true });
    expect(state.revenue.has(month)).toBe(false);
    expect(state.lines.has(month)).toBe(false);
    expect(state.switches).toEqual([
      {
        month,
        fromSource: "GATEWAY",
        toSource: "MANUAL",
        byId: owner.id,
        at: clock.now,
        discardedCurrency: "EUR",
        discardedGrossCents: 400,
        discardedVatCents: 75,
        discardedFeesCents: 38,
        discardedRefundsCents: 0,
        discardedMode: "TEST",
        discardedFetchedAt: fetchedAt,
      },
    ]);
    // The month reads as "not entered" until hand figures arrive: nothing from Stripe shows through.
    const s = (await service.getStatement(owner, month))!;
    expect(s.revenue).toBeNull();
    expect(s.canClose).toBe(false);
  });

  it("then hand figures can be saved, and the month reads as hand-entered with none of the Stripe numbers", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    await service.switchSource(owner, { month, to: "MANUAL" });
    await service.saveRevenue(owner, { month, figures: handFigures, expectedVersion: 0 });
    const s = (await service.getStatement(owner, month))!;
    expect(s.revenue).toMatchObject({ source: "MANUAL", ...handFigures });
    expect(s.revenue?.mode ?? null).toBeNull();
    expect(s.revenue?.fetchedAt ?? null).toBeNull();
    expect(s.canRefresh).toBe(false);
  });

  it("from hand to Stripe: the hand figures are recorded as discarded (no mode, no fetch time) and a refresh then fills the month", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views });
    await service.saveRevenue(owner, { month, figures: handFigures, expectedVersion: 0 });
    expect(await service.refreshRevenue(owner, month)).toEqual({ ok: false, reason: "manual" });

    expect(await service.switchSource(owner, { month, to: "GATEWAY" })).toEqual({ ok: true });
    expect(state.switches[0]).toMatchObject({ fromSource: "MANUAL", toSource: "GATEWAY", discardedGrossCents: 1000, discardedVatCents: 100, discardedFeesCents: 10, discardedRefundsCents: 5, discardedMode: null, discardedFetchedAt: null });

    expect((await service.refreshRevenue(owner, month)).ok).toBe(true);
    expect(state.revenue.get(month)).toMatchObject({ source: "GATEWAY", grossCents: 400 });
  });

  it("never blends the two: after a switch the other source's numbers appear nowhere in the month's figures", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    await service.switchSource(owner, { month, to: "MANUAL" });
    await service.saveRevenue(owner, { month, figures: handFigures, expectedVersion: 0 });
    const row = state.revenue.get(month)!;
    expect([row.grossCents, row.vatCents, row.feesCents, row.refundsCents]).toEqual([1000, 100, 10, 5]);
  });

  it("refuses a month that uses that source already, a month with nothing to switch, a bad month, a future month, and Stripe when it is not set up", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    expect(await service.switchSource(owner, { month, to: "GATEWAY" })).toEqual({ ok: false, reason: "same-source" });
    expect(await service.switchSource(owner, { month: "2026-10", to: "MANUAL" })).toEqual({ ok: false, reason: "no-figures" });
    expect(await service.switchSource(owner, { month: "soon", to: "MANUAL" })).toEqual({ ok: false, reason: "month" });
    expect(await service.switchSource(owner, { month: "2027-06", to: "MANUAL" })).toEqual({ ok: false, reason: "future" });
    expect(state.switches).toEqual([]);

    const noStripe = setupEarnings({ views, revenue: { [month]: {} } });
    expect(await noStripe.service.switchSource(owner, { month, to: "GATEWAY" })).toEqual({ ok: false, reason: "unavailable" });
  });

  it("a closed month cannot be switched, and keeps its figures", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    await service.closeMonth(owner, month);
    const before = structuredClone(state.revenue.get(month));
    expect(await service.switchSource(owner, { month, to: "MANUAL" })).toEqual({ ok: false, reason: "closed" });
    expect(state.revenue.get(month)).toEqual(before);
    expect(state.switches).toEqual([]);
  });

  it("figures fetched in the other mode can be set aside too, and the record says which mode they were", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service, state } = setupEarnings({ gateway, mode: "LIVE", views, revenue: { [month]: { source: "GATEWAY", mode: "TEST", fetchedAt: new Date("2026-11-30T10:00:00Z"), version: 0 } } });
    expect(await service.switchSource(owner, { month, to: "MANUAL" })).toEqual({ ok: true });
    expect(state.switches[0]).toMatchObject({ fromSource: "GATEWAY", discardedMode: "TEST" });
  });

  for (const [who, actor] of [["a creator", creatorActor()], ["a learner", learnerActor], ["a signed-out visitor", null]] as const) {
    it(`${who} is refused`, async () => {
      const { gateway } = gatewayFor(new Scenario().payment(a));
      const { service, state } = setupEarnings({ gateway, mode: "TEST", views });
      await service.refreshRevenue(owner, month);
      await expect(service.switchSource(actor, { month, to: "MANUAL" })).rejects.toBeInstanceOf(ForbiddenError);
      expect(state.revenue.has(month)).toBe(true);
    });
  }
});

describe("when Stripe cannot be reached", () => {
  it("the last good figures and their fetch time stay visible, and the month can still be moved to hand entry and closed", async () => {
    const scenario = new Scenario().payment(a);
    let failing = false;
    const { gateway } = gatewayFor(scenario, { failWith: () => (failing ? { type: "StripeConnectionError" } : undefined) });
    const { service, state, clock } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    const fetchedAt = state.revenue.get(month)!.fetchedAt;

    failing = true;
    clock.now = new Date(clock.now.getTime() + 60_000);
    expect(await service.refreshRevenue(owner, month)).toEqual({ ok: false, reason: "unreachable" });
    const s = (await service.getStatement(owner, month))!;
    expect(s.revenue).toMatchObject({ source: "GATEWAY", grossCents: 400, fetchedAt });

    await service.switchSource(owner, { month, to: "MANUAL" });
    await service.saveRevenue(owner, { month, figures: handFigures, expectedVersion: 0 });
    expect((await service.closeMonth(owner, month)).ok).toBe(true);
  });
});

describe("months before Stripe", () => {
  it("say Stripe probably has nothing when our records show no subscription before the month ended", async () => {
    const { gateway } = gatewayFor(new Scenario());
    const early = setupEarnings({ gateway, mode: "TEST", firstSubscriptionAt: "2026-11-20T00:00:00Z" });
    expect((await early.service.getStatement(owner, "2026-10"))!.noStripeSubscriptionsYet).toBe(true);
    expect((await early.service.getStatement(owner, "2026-11"))!.noStripeSubscriptionsYet).toBe(false);
    const none = setupEarnings({ gateway, mode: "TEST", firstSubscriptionAt: null });
    expect((await none.service.getStatement(owner, "2026-11"))!.noStripeSubscriptionsYet).toBe(true);
  });

  it("hand entry works for such a month with no Stripe figures, and the statement is hand-entered", async () => {
    const { gateway } = gatewayFor(new Scenario());
    const { service } = setupEarnings({ gateway, mode: "TEST", firstSubscriptionAt: "2026-11-20T00:00:00Z" });
    await service.saveRevenue(owner, { month: "2026-10", figures: handFigures, expectedVersion: 0 });
    expect((await service.getStatement(owner, "2026-10"))!.revenue).toMatchObject({ source: "MANUAL" });
  });

  it("without a Stripe key nothing about Stripe is offered", async () => {
    const { service } = setupEarnings({});
    expect(await service.getStatement(owner, month)).toMatchObject({ noStripeSubscriptionsYet: false, switchTo: null, otherModeFigures: false, canRefresh: false });
  });
});
