import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { creatorViews, owner, setupEarnings } from "../../helpers/earnings-memory";
import { gatewayFor } from "../../helpers/stripe-gateway";
import { Scenario, type PaymentOptions } from "../../helpers/stripe-scenarios";

// Closing a Stripe month locks it with its source, mode and fetch time, and a closed month never changes (spec 016 US4 and US5, FR-017, FR-018, FR-021, FR-024).
// By the default clock (3 December 2026) November has ended.

const month = "2026-11";
const a: PaymentOptions = { id: "a", at: "2026-11-05T10:00:00Z", amount: 400, fee: 38, tax: 75 };
const views = { [month]: [creatorViews("ann", 3)] };

describe("closing a month with Stripe figures", () => {
  it("freezes the figures with their source, mode and fetch time, and the adjustments with them", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    const fetchedAt = state.revenue.get(month)!.fetchedAt;
    await service.addAdjustment(owner, { month, amountCents: -50, note: "Correction for October" });

    expect(await service.closeMonth(owner, month)).toMatchObject({ ok: true, alreadyClosed: false });
    expect(state.closed.get(month)).toMatchObject({ grossCents: 400, vatCents: 75, feesCents: 38, refundsCents: 0, adjustmentsCents: -50, source: "GATEWAY", mode: "TEST", fetchedAt });
  });

  it("the closed statement says it came from Stripe, in test mode, and when it was fetched", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    await service.closeMonth(owner, month);
    const s = (await service.getStatement(owner, month))!;
    expect(s).toMatchObject({ final: true, canRefresh: false, switchTo: null, revenue: { source: "GATEWAY", mode: "TEST", fetchedAt: state.closed.get(month)!.fetchedAt } });
  });

  it("a month closed in test mode keeps its Test mode marker even when the site now runs live", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const test = setupEarnings({ gateway, mode: "TEST", views });
    await test.service.refreshRevenue(owner, month);
    await test.service.closeMonth(owner, month);

    const live = setupEarnings({ gateway, mode: "LIVE", views });
    live.state.closed.set(month, test.state.closed.get(month)!);
    expect((await live.service.getStatement(owner, month))!.revenue).toMatchObject({ source: "GATEWAY", mode: "TEST" });
  });

  it("is refused before the month has ended, even with fetched figures", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views, now: "2026-11-20T10:00:00Z" });
    await service.refreshRevenue(owner, month);
    expect(await service.closeMonth(owner, month)).toEqual({ ok: false, reason: "not-ended" });
    expect(state.closed.has(month)).toBe(false);
  });

  it("is refused when the month has never been fetched or entered", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service } = setupEarnings({ gateway, mode: "TEST", views });
    expect(await service.closeMonth(owner, month)).toEqual({ ok: false, reason: "no-revenue" });
  });

  it("is refused while a payment was not counted (another currency), and the statement says it cannot be closed", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a).payment({ id: "usd", at: "2026-11-06T10:00:00Z", amount: 900, fee: 40, currency: "usd" }));
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    expect(await service.closeMonth(owner, month)).toEqual({ ok: false, reason: "skipped-lines" });
    expect(state.closed.has(month)).toBe(false);
    expect((await service.getStatement(owner, month))!.canClose).toBe(false);

    // The way out the page offers: switch to hand entry and close with hand figures.
    await service.switchSource(owner, { month, to: "MANUAL" });
    await service.saveRevenue(owner, { month, figures: { grossCents: 400, vatCents: 75, feesCents: 38, refundsCents: 0 }, expectedVersion: 0 });
    expect((await service.closeMonth(owner, month)).ok).toBe(true);
    expect(state.closed.get(month)).toMatchObject({ source: "MANUAL", mode: null, fetchedAt: null });
  });

  it("is refused when the figures were fetched in the other mode", async () => {
    const { gateway } = gatewayFor(new Scenario());
    const { service } = setupEarnings({ gateway, mode: "LIVE", views, revenue: { [month]: { source: "GATEWAY", mode: "TEST", fetchedAt: new Date("2026-11-30T10:00:00Z"), version: 0 } } });
    expect(await service.closeMonth(owner, month)).toEqual({ ok: false, reason: "wrong-mode" });
  });

  it("closing twice changes nothing the second time", async () => {
    const { gateway } = gatewayFor(new Scenario().payment(a));
    const { service, state } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    await service.closeMonth(owner, month);
    const frozen = structuredClone(state.closed.get(month));
    expect(await service.closeMonth(owner, month)).toMatchObject({ ok: true, alreadyClosed: true });
    expect(state.closed.get(month)).toEqual(frozen);
  });
});

describe("a closed month never changes", () => {
  it("refresh, switch and save are all refused, and Stripe is not called for it", async () => {
    const scenario = new Scenario().payment(a);
    const { gateway, calls } = gatewayFor(scenario);
    const { service, state, clock } = setupEarnings({ gateway, mode: "TEST", views });
    await service.refreshRevenue(owner, month);
    await service.closeMonth(owner, month);
    const frozen = structuredClone(state.closed.get(month));
    const row = structuredClone(state.revenue.get(month));
    const used = calls.balanceTransactions;

    // Stripe now reports more: a new payment and a refund. None of it can reach the closed month.
    scenario.payment({ id: "later", at: "2026-11-25T10:00:00Z", amount: 4080, fee: 77, tax: 763 }).refund({ id: "rl", at: "2026-11-28T10:00:00Z", amount: 400, of: a });
    clock.now = new Date(clock.now.getTime() + 3_600_000);

    expect(await service.refreshRevenue(owner, month)).toEqual({ ok: false, reason: "closed" });
    expect(await service.switchSource(owner, { month, to: "MANUAL" })).toEqual({ ok: false, reason: "closed" });
    expect(await service.saveRevenue(owner, { month, figures: { grossCents: 1, vatCents: 0, feesCents: 0, refundsCents: 0 }, expectedVersion: 0 })).toMatchObject({ ok: false, reason: "closed" });
    expect(calls.balanceTransactions).toBe(used);
    expect(state.closed.get(month)).toEqual(frozen);
    expect(state.revenue.get(month)).toEqual(row);
    expect(state.switches).toEqual([]);
  });

  it("a month closed before Stripe revenue existed (no frozen source) reads as entered by hand", async () => {
    const { service } = setupEarnings({ closedMonths: { [month]: { grossCents: 1000 } } });
    expect((await service.getStatement(owner, month))!.revenue).toMatchObject({ source: "MANUAL", mode: null, fetchedAt: null });
  });
});

describe("the Stripe migrations (database guards)", () => {
  const dir = path.join(process.cwd(), "prisma", "migrations");
  const names = readdirSync(dir);
  const tables = names.find((n) => n.endsWith("_stripe_revenue"));
  const triggers = names.find((n) => n.endsWith("_stripe_revenue_triggers"));
  const tablesSql = tables ? readFileSync(path.join(dir, tables, "migration.sql"), "utf8") : "";
  const triggersSql = triggers ? readFileSync(path.join(dir, triggers, "migration.sql"), "utf8") : "";

  it("exist, the triggers after the tables", () => {
    expect(tables).toBeDefined();
    expect(triggers).toBeDefined();
    expect(names.indexOf(triggers!)).toBeGreaterThan(names.indexOf(tables!));
  });

  it("create the new tables, columns and uniqueness", () => {
    for (const table of ["RevenueLine", "RevenueSourceSwitch"]) expect(tablesSql, table).toMatch(new RegExp(`CREATE TABLE "${table}"`));
    expect(tablesSql).toMatch(/CREATE UNIQUE INDEX "RevenueLine_mode_stripeId_key"/);
    expect(tablesSql).toMatch(/CREATE UNIQUE INDEX "RevenueAdjustment_mode_stripeRef_key"/);
    expect(tablesSql).toMatch(/ALTER TABLE "EarningsMonth"[\s\S]*"mode" "StripeMode"[\s\S]*"source" "RevenueSourceKind"/);
    expect(tablesSql).toMatch(/"lastRefreshAttemptAt" TIMESTAMP\(3\)/);
  });

  it("keep a month's source and its mode and fetch time in step, and a switch always changing the source", () => {
    expect(tablesSql).toMatch(/"MonthlyRevenue_source_fields_check"[\s\S]*'GATEWAY'[\s\S]*"mode" IS NOT NULL[\s\S]*"fetchedAt" IS NOT NULL[\s\S]*'MANUAL'[\s\S]*"mode" IS NULL/);
    expect(tablesSql).toMatch(/"fromSource" <> "toSource"/);
  });

  it("make switches append-only and a closed month's Stripe lines unchangeable", () => {
    expect(triggersSql).toMatch(/CREATE TRIGGER "RevenueSourceSwitch_append_only"[\s\S]*BEFORE UPDATE OR DELETE ON "RevenueSourceSwitch"[\s\S]*"refuse_history_change"/);
    expect(triggersSql).toMatch(/CREATE TRIGGER "RevenueLine_closed_month"[\s\S]*BEFORE INSERT OR UPDATE OR DELETE ON "RevenueLine"[\s\S]*"refuse_closed_month_change"/);
  });

  it("do not drop or rewrite anything that exists (new columns are nullable or defaulted)", () => {
    expect(tablesSql).not.toMatch(/DROP (TABLE|COLUMN)/i);
    expect(tablesSql).not.toMatch(/ALTER COLUMN/i);
  });
});
