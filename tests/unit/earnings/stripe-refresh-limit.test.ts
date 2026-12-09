import { describe, expect, it } from "vitest";
import { owner, setupEarnings } from "../../helpers/earnings-memory";
import { gatewayFor } from "../../helpers/stripe-gateway";
import { Scenario, type PaymentOptions } from "../../helpers/stripe-scenarios";

// The refresh is rate limited and safe (spec 016 US2, research R6, FR-008, FR-010, FR-011, FR-027, SC-004).

const month = "2026-11";
const a: PaymentOptions = { id: "a", at: "2026-11-05T10:00:00Z", amount: 400, fee: 38, tax: 75 };
const secondsLater = (clock: { now: Date }, s: number) => {
  clock.now = new Date(clock.now.getTime() + s * 1000);
};

describe("the cooldown", () => {
  it("a second refresh inside 30 seconds says to wait, with the seconds left, and does not call Stripe", async () => {
    const { gateway, calls } = gatewayFor(new Scenario().payment(a));
    const { service, clock } = setupEarnings({ gateway, mode: "TEST" });
    expect((await service.refreshRevenue(owner, month)).ok).toBe(true);
    const used = calls.balanceTransactions;

    secondsLater(clock, 10);
    expect(await service.refreshRevenue(owner, month)).toEqual({ ok: false, reason: "cooldown", secondsLeft: 20 });
    expect(calls.balanceTransactions).toBe(used);
  });

  it("after 30 seconds it fetches again", async () => {
    const { gateway, calls } = gatewayFor(new Scenario().payment(a));
    const { service, clock } = setupEarnings({ gateway, mode: "TEST" });
    await service.refreshRevenue(owner, month);
    const used = calls.balanceTransactions;
    secondsLater(clock, 30);
    expect((await service.refreshRevenue(owner, month)).ok).toBe(true);
    expect(calls.balanceTransactions).toBeGreaterThan(used);
  });

  it("two owners pressing refresh at the same moment fetch once and nothing is counted twice", async () => {
    const { gateway, calls } = gatewayFor(new Scenario().payment(a));
    const { service, state } = setupEarnings({ gateway, mode: "TEST" });
    const second = { ...owner, id: "boss2" };
    const [x, y] = await Promise.all([service.refreshRevenue(owner, month), service.refreshRevenue(second, month)]);
    expect([x.ok, y.ok].sort()).toEqual([false, true]);
    expect(calls.balanceTransactions).toBe(1);
    expect(state.revenue.get(month)?.grossCents).toBe(400);
    expect(state.lines.get(month)).toHaveLength(1);
  });

  it("each month has its own cooldown", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service } = setupEarnings({ gateway, mode: "TEST" });
    expect((await service.refreshRevenue(owner, month)).ok).toBe(true);
    expect((await service.refreshRevenue(owner, "2026-10")).ok).toBe(true);
  });
});

describe("a failed refresh changes nothing", () => {
  const failures: [string, unknown, string][] = [
    ["a network failure", { type: "StripeConnectionError" }, "unreachable"],
    ["Stripe asking us to slow down", { type: "StripeRateLimitError", statusCode: 429 }, "rate-limited"],
    ["a key Stripe does not accept", { type: "StripeAuthenticationError", statusCode: 401 }, "auth"],
  ];

  for (const [name, error, reason] of failures) {
    it(`${name}: the stored figures, lines and fetch time stay, and the reason is ${reason}`, async () => {
      const scenario = new Scenario().payment(a);
      let failing = false;
      const { gateway } = gatewayFor(scenario, {
        failWith: () => {
          if (failing) throw error;
          return undefined;
        },
      });
      const { service, state, clock } = setupEarnings({ gateway, mode: "TEST" });
      await service.refreshRevenue(owner, month);
      const row = structuredClone(state.revenue.get(month));
      const lines = structuredClone(state.lines.get(month));
      const changes = state.changes.length;

      failing = true;
      secondsLater(clock, 60);
      expect(await service.refreshRevenue(owner, month)).toEqual({ ok: false, reason });
      expect(state.revenue.get(month)).toEqual(row);
      expect(state.lines.get(month)).toEqual(lines);
      expect(state.changes).toHaveLength(changes);
    });
  }

  it("a page Stripe sends in an unexpected shape is refused whole", async () => {
    const scenario = new Scenario().payment(a);
    const { gateway } = gatewayFor(scenario);
    const { service, state, clock } = setupEarnings({ gateway, mode: "TEST" });
    await service.refreshRevenue(owner, month);
    const before = structuredClone(state.revenue.get(month));
    delete (scenario.transactions[0] as Record<string, unknown>).amount;
    secondsLater(clock, 60);
    expect(await service.refreshRevenue(owner, month)).toEqual({ ok: false, reason: "unexpected-shape" });
    expect(state.revenue.get(month)).toEqual(before);
  });

  it("a failed attempt still counts for the cooldown, so a broken key is not hammered", async () => {
    const { gateway, calls } = gatewayFor(new Scenario().payment(a), { failWith: () => ({ type: "StripeConnectionError" }) });
    const { service, clock } = setupEarnings({ gateway, mode: "TEST" });
    expect(await service.refreshRevenue(owner, month)).toEqual({ ok: false, reason: "unreachable" });
    const used = calls.balanceTransactions;
    secondsLater(clock, 5);
    expect(await service.refreshRevenue(owner, month)).toMatchObject({ ok: false, reason: "cooldown" });
    expect(calls.balanceTransactions).toBe(used);
  });

  it("a month with more payments than one refresh can read stops with too-large and keeps the old figures", async () => {
    const scenario = new Scenario();
    for (let i = 0; i < 1_600; i += 1) scenario.payment({ id: `p${i}`, at: "2026-11-05T10:00:00Z", amount: 400, fee: 38, tax: 75 });
    const { gateway } = gatewayFor(scenario);
    const { service, state } = setupEarnings({ gateway, mode: "TEST" });
    expect(await service.refreshRevenue(owner, month)).toEqual({ ok: false, reason: "too-large" });
    expect(state.revenue.get(month)).toBeUndefined();
  });
});

describe("secrets never leave the fetch code", () => {
  it("an error that carries a key in its message surfaces only as fixed text", async () => {
    const secret = "sk_test_51ReallySecretKeyValue";
    const { gateway } = gatewayFor(new Scenario().payment(a), {
      failWith: () => Object.assign(new Error(`Invalid API Key provided: ${secret}`), { type: "StripeAuthenticationError", statusCode: 401, headers: { authorization: `Bearer ${secret}` } }),
    });
    const error = await gateway.fetchMonth({ month, mode: "TEST", lateScanFrom: null }).catch((e: unknown) => e as Error);
    expect(error).toMatchObject({ name: "StripeFetchError", kind: "auth" });
    expect(JSON.stringify(error) + (error as Error).message + (error as Error).stack).not.toContain(secret);
  });
});

describe("a large month", () => {
  it("about 2,000 balance transactions (20 pages) refresh well under SC-004's one minute", async () => {
    const scenario = new Scenario();
    for (let i = 0; i < 1_400; i += 1) {
      scenario.payment({ id: `p${i}`, at: `2026-11-${String((i % 27) + 1).padStart(2, "0")}T10:00:00Z`, amount: 400, fee: 38, tax: 75 });
    }
    for (let i = 0; i < 600; i += 1) scenario.fee(`f${i}`, `2026-11-${String((i % 27) + 1).padStart(2, "0")}T12:00:00Z`, 1);
    const { gateway, calls } = gatewayFor(scenario);
    const { service, state } = setupEarnings({ gateway, mode: "TEST" });

    const started = Date.now();
    expect((await service.refreshRevenue(owner, month)).ok).toBe(true);
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(calls.balanceTransactions).toBe(20);
    expect(state.revenue.get(month)).toMatchObject({ grossCents: 1_400 * 400, feesCents: 1_400 * 38 + 600 });
  });
});
