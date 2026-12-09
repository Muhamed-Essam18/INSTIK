import { describe, expect, it } from "vitest";
import { owner, setupEarnings } from "../../helpers/earnings-memory";
import { gatewayFor } from "../../helpers/stripe-gateway";
import { Scenario, type PaymentOptions } from "../../helpers/stripe-scenarios";

// Test mode and live mode are never mixed in a month's figures (spec 016 US5, FR-022 to FR-024).

const month = "2026-11";
const test: PaymentOptions = { id: "t", at: "2026-11-05T10:00:00Z", amount: 400, fee: 38, tax: 75, livemode: false };
const live: PaymentOptions = { id: "l", at: "2026-11-06T10:00:00Z", amount: 4080, fee: 77, tax: 763, livemode: true };

describe("a site running in one mode", () => {
  it("never reads the other mode's payments into the figures: a mixed account is refused whole, and nothing is stored", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(test).payment(live));
    const { service, state } = setupEarnings({ gateway, mode: "TEST" });
    expect(await service.refreshRevenue(owner, month)).toEqual({ ok: false, reason: "wrong-mode" });
    expect(state.revenue.has(month)).toBe(false);
    expect(state.lines.has(month)).toBe(false);
  });

  it("stores the mode with the figures, the lines and any late-refund adjustment", async () => {
    const earlier: PaymentOptions = { id: "o", at: "2026-10-10T10:00:00Z", amount: 400, fee: 38, tax: 75 };
    const { gateway } = gatewayFor(new Scenario().payment(test).payment(earlier).refund({ id: "r", at: "2026-11-09T10:00:00Z", amount: 400, of: earlier }));
    const { service, state } = setupEarnings({ gateway, mode: "TEST", closedMonths: { "2026-10": {} } });
    await service.refreshRevenue(owner, month);
    expect(state.revenue.get(month)?.mode).toBe("TEST");
    expect(state.lines.get(month)?.every((l) => l.mode === "TEST")).toBe(true);
    expect(state.adjustments.map((a) => a.mode)).toEqual(["TEST"]);
  });
});

describe("figures stored in one mode, a site later running in the other", () => {
  const stored = { source: "GATEWAY" as const, mode: "TEST" as const, fetchedAt: new Date("2026-11-30T10:00:00Z"), version: 0, grossCents: 99_900 };

  it("are not shown as if they belonged to the current mode, cannot be closed on, and say a refresh is needed", async () => {
    const { gateway } = gatewayFor(new Scenario().payment({ ...live, id: "l2" }));
    const { service } = setupEarnings({ gateway, mode: "LIVE", revenue: { [month]: stored } });
    const s = (await service.getStatement(owner, month))!;
    expect(s.revenue).toBeNull();
    expect(s).toMatchObject({ otherModeFigures: true, canClose: false, siteMode: "LIVE" });
    expect(await service.closeMonth(owner, month)).toEqual({ ok: false, reason: "wrong-mode" });
  });

  it("a refresh in the site's own mode replaces them completely: no test figure survives into the live month", async () => {
    const { gateway } = gatewayFor(new Scenario().payment({ ...live, id: "l2" }));
    const { service, state } = setupEarnings({ gateway, mode: "LIVE", revenue: { [month]: stored } });
    expect((await service.refreshRevenue(owner, month)).ok).toBe(true);
    expect(state.revenue.get(month)).toMatchObject({ mode: "LIVE", grossCents: 4080 });
    expect((await service.getStatement(owner, month))!.revenue).toMatchObject({ mode: "LIVE", grossCents: 4080 });
  });

  it("the other mode's figures are never read at all while the site runs in this one", async () => {
    const { gateway } = gatewayFor(new Scenario());
    const { service } = setupEarnings({ gateway, mode: "TEST", revenue: { [month]: { ...stored, mode: "LIVE" } } });
    expect((await service.getStatement(owner, month))!.revenue).toBeNull();
  });
});

describe("the mode shown on the page follows the site", () => {
  it("reports the site's mode, and none when Stripe is not set up", async () => {
    const { gateway } = gatewayFor(new Scenario());
    expect((await setupEarnings({ gateway, mode: "LIVE" }).service.getStatement(owner, month))!.siteMode).toBe("LIVE");
    expect((await setupEarnings({ gateway, mode: "TEST" }).service.getStatement(owner, month))!.siteMode).toBe("TEST");
    expect((await setupEarnings({}).service.getStatement(owner, month))!.siteMode).toBeNull();
  });
});
