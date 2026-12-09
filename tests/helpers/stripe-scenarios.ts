import { readFileSync } from "node:fs";
import { join } from "node:path";

// Stripe scenarios for the earnings tests, built from the REAL shapes recorded by scripts/record-stripe-fixtures.ts
// (tests/fixtures/stripe/recorded-*.json). The recorded files hold one real test-mode charge, its invoice and its invoice payment;
// every scenario copies those objects and changes only what the scenario is about (amounts, dates, ids, mode). Real refunds,
// month-end payments and late refunds cannot be created on demand in a Stripe account, so they are built the same way.

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const recorded = (name: string): Json => JSON.parse(readFileSync(join("tests", "fixtures", "stripe", name), "utf8"));

const txnTemplate = recorded("recorded-balance-transactions.json").data[0] as Json;
const paymentTemplate = recorded("recorded-invoice-payments.json")[0].data[0] as Json;

const at = (iso: string) => Math.floor(Date.parse(iso) / 1000);

export type PaymentOptions = {
  /** A short label that makes the ids readable: "a" gives txn_a, ch_a, pi_a, in_a. */
  id: string;
  /** ISO instant, e.g. "2026-10-15T10:00:00Z". */
  at: string;
  amount: number;
  fee: number;
  /** VAT inside the amount (the invoice tax). Default 0. */
  tax?: number;
  currency?: string;
  /** False makes it a one-off charge, not a subscription payment. Default true. */
  subscription?: boolean;
  livemode?: boolean;
};

export type RefundOptions = { id: string; at: string; amount: number; of: PaymentOptions; fee?: number };

export class Scenario {
  readonly transactions: Json[] = [];
  readonly invoicePayments = new Map<string, Json>();

  private chargeOf(p: PaymentOptions): Json {
    return { ...txnTemplate.source, id: `ch_${p.id}`, amount: p.amount, created: at(p.at), currency: p.currency ?? "eur", livemode: p.livemode ?? false, payment_intent: `pi_${p.id}` };
  }

  payment(p: PaymentOptions): this {
    const currency = p.currency ?? "eur";
    this.transactions.push({
      ...txnTemplate,
      id: `txn_${p.id}`,
      amount: p.amount,
      fee: p.fee,
      net: p.amount - p.fee,
      currency,
      created: at(p.at),
      reporting_category: "charge",
      type: "charge",
      source: this.chargeOf(p),
    });
    const template = paymentTemplate.invoice as Json;
    this.invoicePayments.set(`pi_${p.id}`, {
      ...paymentTemplate,
      invoice: {
        ...template,
        id: `in_${p.id}`,
        total: p.amount,
        currency,
        total_taxes: [{ ...template.total_taxes[0], amount: p.tax ?? 0 }],
        parent: p.subscription === false ? null : template.parent,
      },
      payment: { type: "payment_intent", payment_intent: `pi_${p.id}` },
    });
    return this;
  }

  refund(r: RefundOptions): this {
    this.transactions.push({
      ...txnTemplate,
      id: `txn_${r.id}`,
      amount: -r.amount,
      fee: r.fee ?? 0,
      net: -r.amount - (r.fee ?? 0),
      currency: r.of.currency ?? "eur",
      created: at(r.at),
      reporting_category: "refund",
      type: "refund",
      source: { object: "refund", id: `re_${r.id}`, amount: r.amount, created: at(r.at), currency: r.of.currency ?? "eur", charge: this.chargeOf(r.of), payment_intent: `pi_${r.of.id}` },
    });
    return this;
  }

  /** An account-level Stripe fee that belongs to no charge (billing or tax fees). */
  fee(id: string, atIso: string, amount: number): this {
    this.transactions.push({ ...txnTemplate, id: `txn_${id}`, amount: -amount, fee: 0, net: -amount, created: at(atIso), reporting_category: "fee", type: "stripe_fee", source: null });
    return this;
  }

  /** A payout: appears in balance transactions but is not revenue. */
  payout(id: string, atIso: string, amount: number): this {
    this.transactions.push({ ...txnTemplate, id: `txn_${id}`, amount: -amount, fee: 0, net: -amount, created: at(atIso), reporting_category: "payout", type: "payout", source: null });
    return this;
  }
}

export type FakeStripeOptions = { pageSize?: number; failWith?: () => unknown };

/** A stand-in for the Stripe client: serves a scenario's pages by cursor and counts every call. It only knows the three reads the app uses. */
export function fakeStripe(scenario: Scenario, options: FakeStripeOptions = {}) {
  const calls = { balanceTransactions: 0, invoicePayments: 0, pages: [] as { type?: string }[] };
  const maybeFail = () => {
    const error = options.failWith?.();
    if (error) throw error;
  };
  const client = {
    balanceTransactions: {
      async list(params: { created?: { gte?: number; lt?: number }; type?: string; limit?: number; starting_after?: string }) {
        calls.balanceTransactions += 1;
        calls.pages.push({ type: params.type });
        maybeFail();
        const newestFirst = [...scenario.transactions]
          .filter((t) => (params.created?.gte === undefined || t.created >= params.created.gte) && (params.created?.lt === undefined || t.created < params.created.lt))
          .filter((t) => params.type === undefined || t.type === params.type)
          .sort((a, b) => b.created - a.created || (a.id < b.id ? 1 : -1));
        const limit = Math.min(params.limit ?? 10, options.pageSize ?? 100);
        const start = params.starting_after ? newestFirst.findIndex((t) => t.id === params.starting_after) + 1 : 0;
        const data = newestFirst.slice(start, start + limit);
        return { object: "list", url: "/v1/balance_transactions", data, has_more: start + limit < newestFirst.length };
      },
    },
    invoicePayments: {
      async list(params: { payment?: { payment_intent?: string } }) {
        calls.invoicePayments += 1;
        maybeFail();
        const found = scenario.invoicePayments.get(params.payment?.payment_intent ?? "");
        return { object: "list", url: "/v1/invoice_payments", data: found ? [found] : [], has_more: false };
      },
    },
  };
  return { client, calls };
}
