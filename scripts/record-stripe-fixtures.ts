// Records real Stripe response shapes for the earnings tests (spec 016, T001/T002).
//
// READ-ONLY: it only lists balance transactions, invoices and invoice payments; it never creates or changes anything in Stripe.
// TEST MODE ONLY: it refuses any key that does not start with sk_test_ / rk_test_.
// Personal data is removed before anything is written (customer, billing, metadata, receipts, payment method details).
//
// Run: npm run record:stripe-fixtures
// Output: tests/fixtures/stripe/recorded-*.json. The scenario fixtures used by the tests are built from these shapes in
// tests/helpers/stripe-scenarios.ts, because real refunds, month-end payments and late refunds cannot be created on demand.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Stripe from "stripe";

process.loadEnvFile?.(".env.local");

const key = process.env.STRIPE_SECRET_KEY ?? "";
if (!/^[sr]k_test_/.test(key)) {
  console.error("Refusing to run: STRIPE_SECRET_KEY must be a test-mode key (sk_test_ or rk_test_).");
  process.exit(1);
}

const PERSONAL = new Set([
  "customer",
  "customer_email",
  "customer_name",
  "customer_address",
  "customer_phone",
  "customer_shipping",
  "customer_tax_ids",
  "billing_details",
  "receipt_email",
  "receipt_url",
  "receipt_number",
  "shipping",
  "metadata",
  "payment_method",
  "payment_method_details",
  "default_payment_method",
  "hosted_invoice_url",
  "invoice_pdf",
  "email",
  "name",
]);

/** A deep copy without personal fields. */
function clean(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).filter(([k]) => !PERSONAL.has(k)).map(([k, v]) => [k, clean(v)]));
  }
  return value;
}

const out = join("tests", "fixtures", "stripe");
mkdirSync(out, { recursive: true });
const write = (name: string, data: unknown) => {
  writeFileSync(join(out, name), JSON.stringify(clean(data), (_key, v) => (typeof v === "bigint" ? v.toString() : v), 2) + "\n");
  console.log("wrote", join(out, name));
};

async function main() {
  const stripe = new Stripe(key, { maxNetworkRetries: 2 });

  // Balance transactions with the charge or refund expanded, exactly as the app will read them.
  const transactions = await stripe.balanceTransactions.list({ limit: 100, expand: ["data.source", "data.source.charge"] });
  write("recorded-balance-transactions.json", transactions);

  // Every subscription charge in that page: its invoice payment (the link from a payment intent to its invoice) and the invoice.
  const links: unknown[] = [];
  const invoices: unknown[] = [];
  for (const t of transactions.data) {
    const source = t.source as Stripe.Charge | Stripe.Refund | null;
    if (!source || typeof source === "string") continue;
    const paymentIntent = source.object === "charge" ? source.payment_intent : (source.charge as Stripe.Charge | null)?.payment_intent;
    if (typeof paymentIntent !== "string") continue;
    const payments = await stripe.invoicePayments.list({ payment: { type: "payment_intent", payment_intent: paymentIntent }, limit: 1, expand: ["data.invoice"] });
    links.push(payments);
    const invoice = payments.data[0]?.invoice;
    if (invoice && typeof invoice !== "string") invoices.push(invoice);
  }
  write("recorded-invoice-payments.json", links);
  write("recorded-invoices.json", invoices);

  console.log(`Recorded ${transactions.data.length} balance transactions, ${invoices.length} invoices.`);
}

main().catch((error) => {
  // Only the message: never the client, its key or headers.
  console.error("Recording failed:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
