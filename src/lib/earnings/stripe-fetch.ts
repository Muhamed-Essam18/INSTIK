import "server-only";
import { monthRange } from "@/lib/time/warsaw";
import { parseBalancePage, parseInvoiceLookup, StripeFetchError, type InvoiceInfo, type ParsedStripeMonth, type ParsedTxn } from "./stripe-schemas";
import type { StripeMode } from "./stripe-mode";

// The only file in the earnings that talks to Stripe (spec 016, research R2). It only READS: balance transactions (paged) and, for each
// payment, the invoice that paid it (for VAT and the subscription check). Every response is parsed with zod; every failure leaves this
// file as a StripeFetchError with fixed text, so no key, header or raw SDK message can reach a log or a page.

/** The two reads this file makes. The real Stripe client satisfies it; tests pass a fake that replays recorded shapes. */
export interface StripeReader {
  balanceTransactions: { list(params: Record<string, unknown>): Promise<unknown> };
  invoicePayments: { list(params: Record<string, unknown>): Promise<unknown> };
}

export type FetchMonthInput = {
  /** The open month to read, "YYYY-MM" (Warsaw). */
  month: string;
  mode: StripeMode;
  /** The first month of the run of closed months just before `month`; refunds and disputes from then on are also read. Null: none. */
  lateScanFrom: string | null;
};

export interface StripeMonthFetcher {
  fetchMonth(input: FetchMonthInput): Promise<ParsedStripeMonth>;
}

/** 50 pages of 100: a runaway month stops here and keeps the old figures. */
export const MAX_PAGES = 50;
/** Distinct payments whose invoice is looked up in one refresh. */
export const MAX_LOOKUPS = 1_500;
const CONCURRENCY = 10;
const PAGE_SIZE = 100;
const LATE_TYPES = ["refund", "payment_refund", "adjustment"] as const;

const seconds = (d: Date) => Math.floor(d.getTime() / 1000);

/** Maps anything thrown by the SDK to a fixed-text error. Only the error's class name and status are read, never its message. */
function mapError(error: unknown): StripeFetchError {
  if (error instanceof StripeFetchError) return error;
  const e = (typeof error === "object" && error !== null ? error : {}) as { type?: unknown; statusCode?: unknown };
  const status = typeof e.statusCode === "number" ? e.statusCode : 0;
  if (e.type === "StripeRateLimitError" || status === 429) return new StripeFetchError("rate-limited");
  if (e.type === "StripeAuthenticationError" || e.type === "StripePermissionError" || status === 401 || status === 403) return new StripeFetchError("auth");
  return new StripeFetchError("unreachable");
}

export function createStripeMonthFetcher(client: StripeReader): StripeMonthFetcher {
  async function listAll(params: Record<string, unknown>, budget: { pages: number }): Promise<ParsedTxn[]> {
    const out: ParsedTxn[] = [];
    let cursor: string | null = null;
    for (;;) {
      if (budget.pages >= MAX_PAGES) throw new StripeFetchError("too-large");
      budget.pages += 1;
      const raw: unknown = await client.balanceTransactions.list({ ...params, limit: PAGE_SIZE, expand: ["data.source", "data.source.charge"], ...(cursor ? { starting_after: cursor } : {}) });
      const page = parseBalancePage(raw);
      out.push(...page.transactions);
      if (!page.hasMore || page.lastId === null) return out;
      cursor = page.lastId;
    }
  }

  async function lookupInvoices(paymentIntents: string[]): Promise<Record<string, InvoiceInfo>> {
    const found: Record<string, InvoiceInfo> = {};
    let next = 0;
    const worker = async () => {
      while (next < paymentIntents.length) {
        const paymentIntent = paymentIntents[next++];
        const raw: unknown = await client.invoicePayments.list({ payment: { type: "payment_intent", payment_intent: paymentIntent }, limit: 1, expand: ["data.invoice"] });
        const info = parseInvoiceLookup(raw);
        if (info) found[paymentIntent] = info;
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, paymentIntents.length) }, worker));
    return found;
  }

  return {
    async fetchMonth({ month, mode, lateScanFrom }) {
      try {
        const range = monthRange(month);
        const budget = { pages: 0 };
        const transactions = await listAll({ created: { gte: seconds(range.start), lt: seconds(range.end) } }, budget);
        if (lateScanFrom) {
          const from = seconds(monthRange(lateScanFrom).start);
          for (const type of LATE_TYPES) transactions.push(...(await listAll({ type, created: { gte: from, lt: seconds(range.start) } }, budget)));
        }

        // The mode the objects say they are from must be the mode the site runs in (research R7).
        for (const t of transactions) {
          const live = t.source ? t.source.livemode : null;
          if (live !== null && (live ? "LIVE" : "TEST") !== mode) throw new StripeFetchError("wrong-mode");
        }

        const intents = [...new Set(transactions.flatMap((t) => (t.source?.paymentIntent ? [t.source.paymentIntent] : [])))];
        if (intents.length > MAX_LOOKUPS) throw new StripeFetchError("too-large");
        return { transactions, invoices: await lookupInvoices(intents) };
      } catch (error) {
        throw mapError(error);
      }
    },
  };
}
