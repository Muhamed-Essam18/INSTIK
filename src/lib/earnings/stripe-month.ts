import { monthKeyOf } from "@/lib/time/warsaw";
import type { InvoiceInfo, ParsedStripeMonth, ParsedTxn } from "./stripe-schemas";

// Turns one fetch of Stripe balance transactions into a month's four figures, the lines they are made of, and late-refund adjustments
// (spec 016, research R3 to R5). Pure: no Stripe SDK, no database, no clock. Integer cents only; the one proportion (the VAT part of a
// partial refund) uses BigInt so no floating-point ever touches money.

export type LineStatus = "COUNTED" | "SKIPPED" | "LEFT_OUT" | "LATE";
export type LineKind = "PAYMENT" | "REFUND" | "DISPUTE" | "FEE";

export type RevenueLineInput = {
  stripeId: string;
  chargeRef: string | null;
  invoiceRef: string | null;
  kind: LineKind;
  occurredAt: Date;
  /** Payments: what the customer paid. Refunds and disputes: the amount returned (negative when a dispute is won back). Fees: 0. */
  grossCents: number;
  /** Payments: VAT collected. Refunds and disputes: the VAT part returned (so a refund never removes its VAT twice). */
  vatCents: number;
  feeCents: number;
  currency: string;
  status: LineStatus;
  reason: string | null;
};

export type LateAdjustment = { stripeRef: string; relatesToMonth: string; amountCents: number; note: string };

export type MonthFigures = { grossCents: number; vatCents: number; feesCents: number; refundsCents: number };

export type BucketContext = {
  /** The open month being filled, "YYYY-MM" (Warsaw). */
  month: string;
  currency: string;
  /** Months already closed: refunds touching them become adjustments instead of changing this month's figures. */
  closedMonths: ReadonlySet<string>;
  /** Stripe ids of refunds that already became an adjustment (so they never become a second one). */
  alreadyAdjusted: ReadonlySet<string>;
};

export type BucketResult = {
  figures: MonthFigures;
  lines: RevenueLineInput[];
  lateAdjustments: LateAdjustment[];
  skippedCount: number;
  leftOutCount: number;
};

/** amount × part ÷ whole, rounded half up, in whole cents, with no floating point. */
export function proportion(amount: number, part: number, whole: number): number {
  if (whole <= 0) return 0;
  const a = BigInt(amount);
  const w = BigInt(whole);
  const two = BigInt(2);
  return Number((a * BigInt(part) * two + w) / (two * w));
}

const REFUND_LIKE = new Set(["refund", "dispute", "dispute_reversal"]);

type RefundState = { grossRefunded: number; taxRefunded: number };

/** The VAT part of a refund of `signed` cents (negative for a won dispute), never more than the tax not yet refunded on that invoice. */
function vatPartOf(signed: number, invoice: InvoiceInfo | undefined, state: RefundState): number {
  if (!invoice || invoice.taxCents <= 0 || invoice.totalCents <= 0) return 0;
  const magnitude = Math.abs(signed);
  if (signed < 0) return -proportion(magnitude, invoice.taxCents, invoice.totalCents);
  const remaining = invoice.taxCents - state.taxRefunded;
  const part = state.grossRefunded + magnitude >= invoice.totalCents ? remaining : Math.min(proportion(magnitude, invoice.taxCents, invoice.totalCents), remaining);
  state.grossRefunded += magnitude;
  state.taxRefunded += part;
  return part;
}

/** The VAT inside a payment: the whole invoice tax, or its share when the charge is not the whole invoice. */
const vatOfPayment = (amount: number, invoice: InvoiceInfo) => (amount === invoice.totalCents ? invoice.taxCents : proportion(amount, invoice.taxCents, invoice.totalCents));

const sameCurrency = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();

export function bucketMonth(parsed: ParsedStripeMonth, ctx: BucketContext): BucketResult {
  const figures: MonthFigures = { grossCents: 0, vatCents: 0, feesCents: 0, refundsCents: 0 };
  const lines: RevenueLineInput[] = [];
  const lateAdjustments: LateAdjustment[] = [];
  const refundState = new Map<string, RefundState>();

  // The same transaction twice (overlapping pages) counts once; order is fixed so the result never depends on page order.
  const unique = new Map<string, ParsedTxn>();
  for (const t of parsed.transactions) unique.set(t.id, t);
  const ordered = [...unique.values()].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1));

  const line = (t: ParsedTxn, kind: LineKind, over: Partial<RevenueLineInput> & Pick<RevenueLineInput, "status">): void => {
    lines.push({
      stripeId: t.id,
      chargeRef: t.source?.kind === "charge" ? t.source.id : (t.source?.kind === "refund" || t.source?.kind === "dispute" ? t.source.chargeId : null),
      invoiceRef: null,
      kind,
      occurredAt: t.createdAt,
      grossCents: 0,
      vatCents: 0,
      feeCents: 0,
      currency: t.currency,
      reason: null,
      ...over,
    });
  };

  for (const t of ordered) {
    const category = t.category;
    const isCharge = category === "charge";
    const isFee = category === "fee";
    if (!isCharge && !isFee && !REFUND_LIKE.has(category)) continue; // payouts, transfers and the like are not revenue

    const kind: LineKind = isCharge ? "PAYMENT" : isFee ? "FEE" : category === "refund" ? "REFUND" : "DISPUTE";
    if (!sameCurrency(t.currency, ctx.currency)) {
      line(t, kind, { status: "SKIPPED", reason: `In ${t.currency.toUpperCase()}, not ${ctx.currency}. Not converted.`, grossCents: Math.abs(t.amountCents) });
      continue;
    }

    const month = monthKeyOf(t.createdAt);

    if (isFee) {
      if (month !== ctx.month) continue;
      const fee = -t.amountCents;
      figures.feesCents += fee;
      line(t, "FEE", { status: "COUNTED", feeCents: fee });
      continue;
    }

    const paymentIntent = t.source ? t.source.paymentIntent : null;
    const invoice = paymentIntent ? parsed.invoices[paymentIntent] : undefined;

    if (isCharge) {
      if (month !== ctx.month) continue;
      if (!invoice || !invoice.isSubscription) {
        line(t, "PAYMENT", { status: "LEFT_OUT", reason: "Not a subscription payment.", grossCents: t.amountCents, feeCents: t.feeCents });
        continue;
      }
      if (!sameCurrency(invoice.currency, ctx.currency)) {
        line(t, "PAYMENT", { status: "SKIPPED", reason: `Invoice is in ${invoice.currency.toUpperCase()}, not ${ctx.currency}. Not converted.`, grossCents: t.amountCents, feeCents: t.feeCents });
        continue;
      }
      const vat = vatOfPayment(t.amountCents, invoice);
      figures.grossCents += t.amountCents;
      figures.vatCents += vat;
      figures.feesCents += t.feeCents;
      line(t, "PAYMENT", { status: "COUNTED", grossCents: t.amountCents, vatCents: vat, feeCents: t.feeCents, invoiceRef: invoice.invoiceId });
      continue;
    }

    // Refunds, disputes and won disputes: one signed amount, positive when money goes back to the customer.
    const signed = -t.amountCents;
    if (!invoice || !invoice.isSubscription) {
      line(t, kind, { status: "LEFT_OUT", reason: "Not for a subscription payment.", grossCents: signed });
      continue;
    }
    const key = invoice.invoiceId;
    const state = refundState.get(key) ?? { grossRefunded: 0, taxRefunded: 0 };
    refundState.set(key, state);
    const vatPart = vatPartOf(signed, invoice, state);
    const paymentMonth = t.source && t.source.kind !== "charge" && t.source.chargeCreatedAt ? monthKeyOf(t.source.chargeCreatedAt) : null;
    const late = ctx.closedMonths.has(month) || (paymentMonth !== null && ctx.closedMonths.has(paymentMonth));
    const feeOnItem = t.feeCents;

    if (late) {
      // The month it belongs to is closed and never changes: it becomes one adjustment in this open month instead (research R5).
      const related = paymentMonth !== null && ctx.closedMonths.has(paymentMonth) ? paymentMonth : month;
      const reason = `Belongs to closed month ${related}; recorded as an adjustment.`;
      line(t, kind, { status: "LATE", reason, grossCents: signed, vatCents: vatPart, feeCents: feeOnItem, invoiceRef: invoice.invoiceId });
      if (!ctx.alreadyAdjusted.has(t.id)) {
        lateAdjustments.push({
          stripeRef: t.id,
          relatesToMonth: related,
          amountCents: -(signed - vatPart),
          note: `Refund for ${related}, Stripe ${t.id}`.slice(0, 200),
        });
      }
      continue;
    }

    if (month !== ctx.month) continue; // not this month's and not late: another open month's own refresh will read it
    figures.refundsCents += signed;
    figures.vatCents -= vatPart;
    figures.feesCents += feeOnItem;
    line(t, kind, { status: "COUNTED", grossCents: signed, vatCents: vatPart, feeCents: feeOnItem, invoiceRef: invoice.invoiceId });
  }

  return {
    figures,
    lines,
    lateAdjustments,
    skippedCount: lines.filter((l) => l.status === "SKIPPED").length,
    leftOutCount: lines.filter((l) => l.status === "LEFT_OUT").length,
  };
}
