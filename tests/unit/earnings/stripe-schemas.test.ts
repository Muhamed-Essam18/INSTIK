import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseBalancePage, parseInvoiceLookup, StripeFetchError } from "@/lib/earnings/stripe-schemas";
import { stripeModeFromKey } from "@/lib/earnings/stripe-mode";

// Every Stripe object is parsed field by field (spec 016, constitution X). The first group runs the RECORDED real shapes through the schemas.

const recorded = (name: string) => JSON.parse(readFileSync(`tests/fixtures/stripe/${name}`, "utf8"));
const kindOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof StripeFetchError ? e.kind : "other";
  }
  return "none";
};

describe("the recorded real Stripe shapes", () => {
  it("a recorded balance transaction page parses into whole cents, a Date and a charge source", () => {
    const page = parseBalancePage(recorded("recorded-balance-transactions.json"));
    const t = page.transactions[0];
    expect(Number.isInteger(t.amountCents) && Number.isInteger(t.feeCents)).toBe(true);
    expect(t.currency).toBe("eur");
    expect(t.createdAt).toBeInstanceOf(Date);
    expect(t.source).toMatchObject({ kind: "charge", livemode: false });
    expect(page.hasMore).toBe(false);
  });

  it("a recorded invoice payment gives the invoice's total, tax and subscription flag", () => {
    const info = parseInvoiceLookup(recorded("recorded-invoice-payments.json")[0]);
    expect(info).toMatchObject({ totalCents: 400, taxCents: 0, currency: "eur", isSubscription: true });
  });
});

describe("a page that is not what we expect is refused whole, with fixed text", () => {
  const page = () => recorded("recorded-balance-transactions.json");
  const without = (field: string) => {
    const p = page();
    delete p.data[0][field];
    return p;
  };

  it("rejects a missing amount, a fractional amount and a missing currency", () => {
    expect(kindOf(() => parseBalancePage(without("amount")))).toBe("unexpected-shape");
    const fractional = page();
    fractional.data[0].amount = 12.5;
    expect(kindOf(() => parseBalancePage(fractional))).toBe("unexpected-shape");
    expect(kindOf(() => parseBalancePage(without("currency")))).toBe("unexpected-shape");
  });

  it("rejects something that is not a list, and a charge whose expanded source is missing", () => {
    expect(kindOf(() => parseBalancePage({ object: "balance_transaction" }))).toBe("unexpected-shape");
    const noSource = page();
    noSource.data[0].source = "ch_only_an_id";
    expect(kindOf(() => parseBalancePage(noSource))).toBe("unexpected-shape");
  });

  it("an invoice payment whose invoice is not expanded is refused", () => {
    const raw = recorded("recorded-invoice-payments.json")[0];
    raw.data[0].invoice = "in_only_an_id";
    expect(kindOf(() => parseInvoiceLookup(raw))).toBe("unexpected-shape");
  });

  it("the error text is fixed and carries nothing from the response", () => {
    const raw = page();
    raw.data[0].amount = "sk_test_secret_value";
    try {
      parseBalancePage(raw);
    } catch (e) {
      expect((e as Error).message).not.toContain("sk_test");
      expect((e as Error).message).toBe("Stripe sent something we could not read.");
    }
  });

  it("no data for a payment intent is a normal answer (null), not an error", () => {
    expect(parseInvoiceLookup({ object: "list", data: [], has_more: false })).toBeNull();
  });
});

describe("the Stripe mode follows the key", () => {
  it("live keys are LIVE; test keys and a missing key are TEST", () => {
    expect(stripeModeFromKey("sk_live_abc")).toBe("LIVE");
    expect(stripeModeFromKey("rk_live_abc")).toBe("LIVE");
    expect(stripeModeFromKey("sk_test_abc")).toBe("TEST");
    expect(stripeModeFromKey("rk_test_abc")).toBe("TEST");
    expect(stripeModeFromKey(undefined)).toBe("TEST");
    expect(stripeModeFromKey("")).toBe("TEST");
  });
});
