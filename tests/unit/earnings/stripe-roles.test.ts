import { describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/roles/forbidden";
import { creatorActor, learnerActor, owner, setupEarnings } from "../../helpers/earnings-memory";
import { gatewayFor } from "../../helpers/stripe-gateway";
import { Scenario } from "../../helpers/stripe-scenarios";

// Only owners may fetch, refresh or read Stripe figures; everyone else is refused before the store or Stripe is touched
// (constitution XI, spec 016 FR-025).

const month = "2026-11";

describe("Stripe revenue is owner only", () => {
  const callers: [string, Parameters<ReturnType<typeof setupEarnings>["service"]["refreshRevenue"]>[0]][] = [
    ["a creator", creatorActor("ann")],
    ["a learner", learnerActor],
    ["a signed-out visitor", null],
    ["an unknown caller", undefined],
  ];

  for (const [who, actor] of callers) {
    it(`${who} is refused when refreshing, and Stripe is never called`, async () => {
      const { gateway, calls } = gatewayFor(new Scenario());
      const { service, state } = setupEarnings({ gateway, mode: "TEST" });
      await expect(service.refreshRevenue(actor, month)).rejects.toBeInstanceOf(ForbiddenError);
      expect(calls.balanceTransactions + calls.invoicePayments).toBe(0);
      expect(state.revenue.size).toBe(0);
      expect(state.claims.size).toBe(0);
    });

    it(`${who} gets no statement, so no Stripe figures, mode or fetch time`, async () => {
      const { gateway } = gatewayFor(new Scenario());
      const { service } = setupEarnings({ gateway, mode: "TEST", revenue: { [month]: { source: "GATEWAY", mode: "TEST", fetchedAt: new Date() } as never } });
      await expect(service.getStatement(actor, month)).rejects.toBeInstanceOf(ForbiddenError);
    });
  }

  it("an owner is allowed", async () => {
    const { gateway } = gatewayFor(new Scenario());
    const { service } = setupEarnings({ gateway, mode: "TEST" });
    expect((await service.refreshRevenue(owner, month)).ok).toBe(true);
  });

  it("a creator's own dashboard never carries Stripe figures, mode, fetch time or lines", async () => {
    const { gateway } = gatewayFor(new Scenario());
    const { service } = setupEarnings({ gateway, mode: "TEST" });
    await service.refreshRevenue(owner, month);
    const text = JSON.stringify(await service.getDashboard(creatorActor("ann")));
    for (const word of ["GATEWAY", "fetchedAt", "stripe", "siteMode", "skippedCount", "txn_"]) expect(text).not.toContain(word);
  });
});
