import { describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/roles/forbidden";
import { creatorActor, learnerActor, owner, setupEarnings } from "../../helpers/earnings-memory";
import { gatewayFor } from "../../helpers/stripe-gateway";
import { Scenario, type PaymentOptions } from "../../helpers/stripe-scenarios";

// The owner can check every figure against the payments it is made of (spec 016 US2, FR-009, FR-025, FR-026, SC-003).

const month = "2026-11";
const pay = (n: number, day: number, amount = 400): PaymentOptions => ({ id: `p${n}`, at: `2026-11-${String(day).padStart(2, "0")}T10:00:00Z`, amount, fee: 38, tax: 75 });

describe("the payments behind a month's figures", () => {
  it("lists every counted line, and they add up exactly to the stored figures", async () => {
    const a = pay(1, 3);
    const b = pay(2, 9, 4080);
    const scenario = new Scenario().payment(a).payment(b).refund({ id: "r1", at: "2026-11-14T10:00:00Z", amount: 1000, of: b }).fee("bill", "2026-11-20T10:00:00Z", 50);
    const { gateway } = gatewayFor(scenario);
    const { service, state } = setupEarnings({ gateway, mode: "TEST" });
    await service.refreshRevenue(owner, month);

    const view = (await service.listRevenueLines(owner, month, 1))!;
    expect(view.total).toBe(4);
    const counted = view.lines.filter((l) => l.status === "COUNTED");
    const row = state.revenue.get(month)!;
    expect(counted.filter((l) => l.kind === "PAYMENT").reduce((n, l) => n + l.grossCents, 0)).toBe(row.grossCents);
    expect(counted.filter((l) => l.kind === "PAYMENT").reduce((n, l) => n + l.vatCents, 0) - counted.filter((l) => l.kind === "REFUND").reduce((n, l) => n + l.vatCents, 0)).toBe(row.vatCents);
    expect(counted.reduce((n, l) => n + l.feeCents, 0)).toBe(row.feesCents);
    expect(counted.filter((l) => l.kind === "REFUND").reduce((n, l) => n + l.grossCents, 0)).toBe(row.refundsCents);
  });

  it("shows 50 a page with a total, a page count and a last page, and the pages together hold every line once", async () => {
    const scenario = new Scenario();
    for (let i = 0; i < 120; i += 1) scenario.payment(pay(i, (i % 27) + 1));
    const { gateway } = gatewayFor(scenario);
    const { service } = setupEarnings({ gateway, mode: "TEST" });
    await service.refreshRevenue(owner, month);

    const pages = [await service.listRevenueLines(owner, month, 1), await service.listRevenueLines(owner, month, 2), await service.listRevenueLines(owner, month, 3)];
    expect(pages.map((p) => p!.lines.length)).toEqual([50, 50, 20]);
    expect(pages.every((p) => p!.total === 120 && p!.pageCount === 3)).toBe(true);
    const ids = pages.flatMap((p) => p!.lines.map((l) => l.stripeId));
    expect(new Set(ids).size).toBe(120);
  });

  it("a page past the end shows the last page, and a nonsense page shows the first", async () => {
    const scenario = new Scenario();
    for (let i = 0; i < 60; i += 1) scenario.payment(pay(i, (i % 27) + 1));
    const { gateway } = gatewayFor(scenario);
    const { service } = setupEarnings({ gateway, mode: "TEST" });
    await service.refreshRevenue(owner, month);
    expect((await service.listRevenueLines(owner, month, 99))!.page).toBe(2);
    expect((await service.listRevenueLines(owner, month, -4))!.page).toBe(1);
    expect((await service.listRevenueLines(owner, month, 1.5))!.page).toBe(1);
  });

  it("reports how many lines were not counted and how many were left out", async () => {
    const scenario = new Scenario()
      .payment(pay(1, 3))
      .payment({ id: "usd", at: "2026-11-04T10:00:00Z", amount: 900, fee: 40, currency: "usd" })
      .payment({ id: "once", at: "2026-11-05T10:00:00Z", amount: 1000, fee: 59, subscription: false });
    const { gateway } = gatewayFor(scenario);
    const { service } = setupEarnings({ gateway, mode: "TEST" });
    await service.refreshRevenue(owner, month);
    const view = (await service.listRevenueLines(owner, month, 1))!;
    expect(view).toMatchObject({ total: 3, skipped: 1, leftOut: 1 });
    expect(view.lines.find((l) => l.stripeId === "txn_usd")?.reason).toContain("USD");
  });

  it("a hand-entered month has no lines", async () => {
    const { service } = setupEarnings({ revenue: { [month]: {} } });
    expect((await service.listRevenueLines(owner, month, 1))!.total).toBe(0);
  });

  it("a bad month gives nothing", async () => {
    const { service } = setupEarnings({});
    expect(await service.listRevenueLines(owner, "nope", 1)).toBeNull();
  });

  it("carries no customer details: only references, dates, amounts and reasons", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(pay(1, 3)));
    const { service } = setupEarnings({ gateway, mode: "TEST" });
    await service.refreshRevenue(owner, month);
    const view = (await service.listRevenueLines(owner, month, 1))!;
    expect(Object.keys(view.lines[0]).sort()).toEqual(
      ["chargeRef", "currency", "feeCents", "grossCents", "invoiceRef", "kind", "mode", "month", "occurredAt", "reason", "status", "stripeId", "vatCents"].sort(),
    );
    expect(JSON.stringify(view)).not.toMatch(/cus_|@|email|name/i);
  });

  for (const [who, actor] of [["a creator", creatorActor()], ["a learner", learnerActor], ["a signed-out visitor", null]] as const) {
    it(`${who} is refused the list`, async () => {
      const { gateway } = gatewayFor(new Scenario().payment(pay(1, 3)));
      const { service } = setupEarnings({ gateway, mode: "TEST" });
      await service.refreshRevenue(owner, month);
      await expect(service.listRevenueLines(actor, month, 1)).rejects.toBeInstanceOf(ForbiddenError);
    });
  }
});
