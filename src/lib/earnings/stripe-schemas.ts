import { z } from "zod";

// Every Stripe object the earnings read is parsed here, field by field (spec 016, constitution X). Pure: no SDK, no database, no network.
// Unknown extra fields are ignored; a missing or oddly typed money field rejects the whole fetch so no figure is ever guessed.
// Field names come from the recorded fixtures in tests/fixtures/stripe (see research R2).

export type StripeFetchErrorKind = "unreachable" | "rate-limited" | "auth" | "unexpected-shape" | "wrong-mode" | "too-large";

const MESSAGES: Record<StripeFetchErrorKind, string> = {
  unreachable: "Stripe could not be reached.",
  "rate-limited": "Stripe asked us to slow down.",
  auth: "Stripe did not accept our access key.",
  "unexpected-shape": "Stripe sent something we could not read.",
  "wrong-mode": "Stripe sent figures from the other mode (test or live).",
  "too-large": "This month has more payments than one refresh can read.",
};

/** The only error the fetching code lets out. Its message is fixed text: never a key, a header or a raw SDK message. */
export class StripeFetchError extends Error {
  readonly kind: StripeFetchErrorKind;
  constructor(kind: StripeFetchErrorKind) {
    super(MESSAGES[kind]);
    this.name = "StripeFetchError";
    this.kind = kind;
  }
}

const cents = z.number().int().refine(Number.isSafeInteger);
const seconds = z.number().int().nonnegative();
const idOrObject = <T extends z.ZodTypeAny>(object: T) => z.union([z.string(), object]);

const chargeObject = z.object({
  object: z.literal("charge"),
  id: z.string(),
  created: seconds,
  currency: z.string(),
  livemode: z.boolean(),
  payment_intent: z.string().nullable(),
});

const refundObject = z.object({
  object: z.literal("refund"),
  id: z.string(),
  charge: idOrObject(chargeObject).nullable(),
  payment_intent: z.string().nullable().optional(),
});

const disputeObject = z.object({
  object: z.literal("dispute"),
  id: z.string(),
  livemode: z.boolean().optional(),
  charge: idOrObject(chargeObject).nullable(),
  payment_intent: z.string().nullable().optional(),
});

const balanceTransaction = z.object({
  id: z.string(),
  object: z.literal("balance_transaction"),
  amount: cents,
  fee: cents,
  net: cents,
  currency: z.string().min(3),
  created: seconds,
  reporting_category: z.string(),
  type: z.string(),
  source: z.unknown().optional(),
});

const list = <T extends z.ZodTypeAny>(item: T) => z.object({ object: z.literal("list"), data: z.array(item), has_more: z.boolean() });

const invoiceObject = z.object({
  id: z.string(),
  object: z.literal("invoice"),
  total: cents,
  currency: z.string(),
  total_taxes: z.array(z.object({ amount: cents })).nullable(),
  parent: z.object({ type: z.string() }).passthrough().nullable(),
});

const invoicePayment = z.object({
  object: z.literal("invoice_payment"),
  invoice: idOrObject(invoiceObject),
  payment: z.object({ type: z.string(), payment_intent: z.string().nullable().optional() }),
});

export type SourceInfo =
  | { kind: "charge"; id: string; paymentIntent: string | null; livemode: boolean }
  | { kind: "refund" | "dispute"; id: string; paymentIntent: string | null; chargeId: string | null; chargeCreatedAt: Date | null; livemode: boolean | null };

export type ParsedTxn = {
  id: string;
  category: string;
  type: string;
  amountCents: number;
  feeCents: number;
  currency: string;
  createdAt: Date;
  source: SourceInfo | null;
};

export type InvoiceInfo = { invoiceId: string; totalCents: number; taxCents: number; currency: string; isSubscription: boolean };

/** What one fetch returns, parsed: the balance transactions and, for each payment intent, the invoice it paid. */
export type ParsedStripeMonth = { transactions: ParsedTxn[]; invoices: Record<string, InvoiceInfo> };

const bad = (): never => {
  throw new StripeFetchError("unexpected-shape");
};

function sourceOf(category: string, raw: unknown): SourceInfo | null {
  if (category === "charge") {
    const c = chargeObject.safeParse(raw);
    return c.success ? { kind: "charge", id: c.data.id, paymentIntent: c.data.payment_intent, livemode: c.data.livemode } : bad();
  }
  if (category === "refund" || category === "dispute" || category === "dispute_reversal") {
    const parsed = z.union([refundObject, disputeObject]).safeParse(raw);
    if (!parsed.success) return bad();
    const s = parsed.data;
    const charge = typeof s.charge === "object" && s.charge !== null ? s.charge : null;
    const livemode = s.object === "dispute" ? (s.livemode ?? charge?.livemode ?? null) : (charge?.livemode ?? null);
    return {
      kind: s.object,
      id: s.id,
      paymentIntent: charge?.payment_intent ?? s.payment_intent ?? null,
      chargeId: typeof s.charge === "string" ? s.charge : (charge?.id ?? null),
      chargeCreatedAt: charge ? new Date(charge.created * 1000) : null,
      livemode,
    };
  }
  return null;
}

/** One page of balance transactions, parsed. `lastId` is the cursor for the next page. */
export function parseBalancePage(raw: unknown): { transactions: ParsedTxn[]; hasMore: boolean; lastId: string | null } {
  const page = list(balanceTransaction).safeParse(raw);
  if (!page.success) return bad();
  const transactions = page.data.data.map((t) => ({
    id: t.id,
    category: t.reporting_category,
    type: t.type,
    amountCents: t.amount,
    feeCents: t.fee,
    currency: t.currency.toLowerCase(),
    createdAt: new Date(t.created * 1000),
    source: sourceOf(t.reporting_category, t.source),
  }));
  return { transactions, hasMore: page.data.has_more, lastId: page.data.data.at(-1)?.id ?? null };
}

/** The invoice that paid a payment intent (from the invoice-payments list with the invoice expanded), or null when none. */
export function parseInvoiceLookup(raw: unknown): InvoiceInfo | null {
  const page = list(invoicePayment).safeParse(raw);
  if (!page.success) return bad();
  const first = page.data.data[0];
  if (!first) return null;
  if (typeof first.invoice === "string") return bad(); // the lookup always expands the invoice; a bare id means something changed
  const invoice = first.invoice;
  return {
    invoiceId: invoice.id,
    totalCents: invoice.total,
    taxCents: (invoice.total_taxes ?? []).reduce((sum, t) => sum + t.amount, 0),
    currency: invoice.currency.toLowerCase(),
    isSubscription: invoice.parent?.type === "subscription_details",
  };
}
