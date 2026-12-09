import { describe, expect, it } from "vitest";
import { bucketMonth, proportion, type BucketContext, type BucketResult } from "@/lib/earnings/stripe-month";
import { createStripeMonthFetcher } from "@/lib/earnings/stripe-fetch";
import { fakeStripe, Scenario, type PaymentOptions } from "../../helpers/stripe-scenarios";

// The month's figures from Stripe shapes (spec 016 US1). Scenarios are built from the recorded real shapes; see the helper.

const ctx = (over: Partial<BucketContext> = {}): BucketContext => ({ month: "2026-10", currency: "EUR", closedMonths: new Set(), alreadyAdjusted: new Set(), ...over });

async function run(scenario: Scenario, over: Partial<BucketContext> = {}, pageSize = 100): Promise<BucketResult> {
  const { client } = fakeStripe(scenario, { pageSize });
  const context = ctx(over);
  const parsed = await createStripeMonthFetcher(client).fetchMonth({ month: context.month, mode: "TEST", lateScanFrom: null });
  return bucketMonth(parsed, context);
}

const a: PaymentOptions = { id: "a", at: "2026-10-05T10:00:00Z", amount: 400, fee: 38, tax: 75 };
const b: PaymentOptions = { id: "b", at: "2026-10-12T10:00:00Z", amount: 4080, fee: 77, tax: 763 };
const c: PaymentOptions = { id: "c", at: "2026-10-20T10:00:00Z", amount: 400, fee: 38, tax: 75 };

/** The rule every month must keep: the counted lines add up exactly to the four figures. */
function expectLinesMatchFigures(result: BucketResult) {
  const counted = result.lines.filter((l) => l.status === "COUNTED");
  const sum = (kinds: string[], pick: (l: (typeof counted)[number]) => number) => counted.filter((l) => kinds.includes(l.kind)).reduce((n, l) => n + pick(l), 0);
  expect(sum(["PAYMENT"], (l) => l.grossCents)).toBe(result.figures.grossCents);
  expect(sum(["PAYMENT"], (l) => l.vatCents) - sum(["REFUND", "DISPUTE"], (l) => l.vatCents)).toBe(result.figures.vatCents);
  expect(sum(["PAYMENT", "FEE", "REFUND", "DISPUTE"], (l) => l.feeCents)).toBe(result.figures.feesCents);
  expect(sum(["REFUND", "DISPUTE"], (l) => l.grossCents)).toBe(result.figures.refundsCents);
}

describe("a normal month", () => {
  it("adds up subscription payments, their VAT and fees, plus account-level fees, and ignores payouts", async () => {
    const scenario = new Scenario().payment(a).payment(b).payment(c).fee("billing", "2026-10-30T08:00:00Z", 50).payout("po", "2026-10-28T08:00:00Z", 4000);
    const r = await run(scenario);
    expect(r.figures).toEqual({ grossCents: 4880, vatCents: 913, feesCents: 38 + 77 + 38 + 50, refundsCents: 0 });
    expect(r.lines.filter((l) => l.status === "COUNTED")).toHaveLength(4);
    expect(r.skippedCount).toBe(0);
    expectLinesMatchFigures(r);
  });

  it("leaves out a one-off charge that is not a subscription payment, and counts it for information", async () => {
    const r = await run(new Scenario().payment(a).payment({ id: "x", at: "2026-10-06T10:00:00Z", amount: 1000, fee: 59, subscription: false }));
    expect(r.figures.grossCents).toBe(400);
    expect(r.leftOutCount).toBe(1);
    expect(r.lines.find((l) => l.stripeId === "txn_x")).toMatchObject({ status: "LEFT_OUT" });
    expectLinesMatchFigures(r);
  });

  it("gives zeros for a month with no payments", async () => {
    const r = await run(new Scenario());
    expect(r.figures).toEqual({ grossCents: 0, vatCents: 0, feesCents: 0, refundsCents: 0 });
    expect(r.lines).toEqual([]);
  });

  it("never sums money in another currency: it is skipped with a reason", async () => {
    const r = await run(new Scenario().payment(a).payment({ id: "u", at: "2026-10-07T10:00:00Z", amount: 999, fee: 50, tax: 0, currency: "usd" }));
    expect(r.figures.grossCents).toBe(400);
    expect(r.skippedCount).toBe(1);
    expect(r.lines.find((l) => l.stripeId === "txn_u")).toMatchObject({ status: "SKIPPED", reason: expect.stringContaining("USD") });
  });

  it("gives the same figures when run twice, and in any page order", async () => {
    const scenario = new Scenario().payment(a).payment(b).payment(c).refund({ id: "r1", at: "2026-10-22T10:00:00Z", amount: 400, of: c });
    const first = await run(scenario);
    const second = await run(scenario);
    expect(second).toEqual(first);
    const reversed = new Scenario();
    reversed.transactions.push(...[...scenario.transactions].reverse());
    for (const [k, v] of scenario.invoicePayments) reversed.invoicePayments.set(k, v);
    expect((await run(reversed)).figures).toEqual(first.figures);
  });
});

describe("refunds", () => {
  it("a full refund returns the whole payment and exactly its whole VAT", async () => {
    const r = await run(new Scenario().payment(a).payment(c).refund({ id: "r1", at: "2026-10-22T10:00:00Z", amount: 400, of: c }));
    expect(r.figures).toEqual({ grossCents: 800, vatCents: 150 - 75, feesCents: 76, refundsCents: 400 });
    expect(r.lines.find((l) => l.kind === "REFUND")).toMatchObject({ status: "COUNTED", grossCents: 400, vatCents: 75 });
    expectLinesMatchFigures(r);
  });

  it("a partial refund returns only its share of the VAT, rounded to the cent", async () => {
    const r = await run(new Scenario().payment(b).refund({ id: "r1", at: "2026-10-15T10:00:00Z", amount: 1000, of: b }));
    expect(r.figures.refundsCents).toBe(1000);
    expect(r.figures.vatCents).toBe(763 - 187); // 1000 × 763 ÷ 4080 = 187.01
    expectLinesMatchFigures(r);
  });

  it("partial refunds of one payment never return more VAT than was collected, and the last one returns the rest", async () => {
    const r = await run(
      new Scenario().payment(b).refund({ id: "r1", at: "2026-10-15T10:00:00Z", amount: 1000, of: b }).refund({ id: "r2", at: "2026-10-16T10:00:00Z", amount: 3080, of: b }),
    );
    expect(r.figures.refundsCents).toBe(4080);
    expect(r.figures.vatCents).toBe(0);
    expectLinesMatchFigures(r);
  });

  it("a refund of a payment that was not a subscription is left out", async () => {
    const x: PaymentOptions = { id: "x", at: "2026-10-06T10:00:00Z", amount: 1000, fee: 59, subscription: false };
    const r = await run(new Scenario().payment(x).refund({ id: "r1", at: "2026-10-09T10:00:00Z", amount: 1000, of: x }));
    expect(r.figures.refundsCents).toBe(0);
    expect(r.leftOutCount).toBe(2);
  });

  it("a refund in an open month for a payment from another open month counts in the refund's own month", async () => {
    const earlier: PaymentOptions = { id: "e", at: "2026-09-10T10:00:00Z", amount: 400, fee: 38, tax: 75 };
    const r = await run(new Scenario().payment(a).payment(earlier).refund({ id: "r1", at: "2026-10-09T10:00:00Z", amount: 400, of: earlier }));
    expect(r.figures.refundsCents).toBe(400);
    expect(r.lateAdjustments).toEqual([]);
    expectLinesMatchFigures(r);
  });
});

describe("pagination", () => {
  it("reads every page, once each, and counts each transaction once", async () => {
    const scenario = new Scenario();
    for (let i = 0; i < 7; i += 1) scenario.payment({ id: `p${i}`, at: `2026-10-${String(i + 2).padStart(2, "0")}T10:00:00Z`, amount: 400, fee: 38, tax: 75 });
    const { client, calls } = fakeStripe(scenario, { pageSize: 3 });
    const parsed = await createStripeMonthFetcher(client).fetchMonth({ month: "2026-10", mode: "TEST", lateScanFrom: null });
    expect(calls.balanceTransactions).toBe(3); // 3 + 3 + 1
    expect(parsed.transactions).toHaveLength(7);
    const r = bucketMonth({ ...parsed, transactions: [...parsed.transactions, ...parsed.transactions.slice(0, 2)] }, ctx()); // overlap between pages
    expect(r.figures.grossCents).toBe(7 * 400);
    expectLinesMatchFigures(r);
  });
});

describe("the Warsaw month boundary", () => {
  it("puts 23:30 on the last evening in October and 00:30 the next morning in different months (clocks change on 25 October)", async () => {
    const lastEvening: PaymentOptions = { id: "n1", at: "2026-10-31T22:30:00Z", amount: 400, fee: 38, tax: 75 }; // 23:30 Warsaw
    const firstMorning: PaymentOptions = { id: "n2", at: "2026-10-31T23:30:00Z", amount: 400, fee: 38, tax: 75 }; // 00:30 Warsaw, 1 Nov
    const scenario = new Scenario().payment(lastEvening).payment(firstMorning);
    expect((await run(scenario, { month: "2026-10" })).figures.grossCents).toBe(400);
    expect((await run(scenario, { month: "2026-11" })).lines.map((l) => l.stripeId)).toEqual(["txn_n2"]);
  });

  it("does the same across the March clock change (summer time starts on 29 March)", async () => {
    const scenario = new Scenario()
      .payment({ id: "m1", at: "2026-03-31T21:30:00Z", amount: 400, fee: 38, tax: 75 }) // 23:30 Warsaw, 31 March
      .payment({ id: "m2", at: "2026-03-31T22:30:00Z", amount: 400, fee: 38, tax: 75 }); // 00:30 Warsaw, 1 April
    expect((await run(scenario, { month: "2026-03" })).lines.map((l) => l.stripeId)).toEqual(["txn_m1"]);
    expect((await run(scenario, { month: "2026-04" })).lines.map((l) => l.stripeId)).toEqual(["txn_m2"]);
  });

  it("the start of the month: 23:30 on 30 September is September, 00:30 on 1 October is October", async () => {
    const scenario = new Scenario()
      .payment({ id: "s1", at: "2026-09-30T21:30:00Z", amount: 400, fee: 38, tax: 75 })
      .payment({ id: "s2", at: "2026-09-30T22:30:00Z", amount: 400, fee: 38, tax: 75 });
    expect((await run(scenario, { month: "2026-10" })).lines.map((l) => l.stripeId)).toEqual(["txn_s2"]);
    expect((await run(scenario, { month: "2026-09" })).lines.map((l) => l.stripeId)).toEqual(["txn_s1"]);
  });
});

describe("proportion", () => {
  it("rounds half up with whole numbers only, even for amounts that would overflow floating point", () => {
    expect(proportion(1000, 763, 4080)).toBe(187);
    expect(proportion(1, 1, 2)).toBe(1);
    expect(proportion(999_999_999, 999_999_999, 999_999_999)).toBe(999_999_999);
    expect(proportion(5, 1, 0)).toBe(0);
  });
});
