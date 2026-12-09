import Link from "next/link";
import { formatDateTime, formatMoney } from "@/lib/earnings/format";
import type { RevenueLinesView } from "@/lib/earnings/service";
import { ownerEarningsPath } from "@/lib/routes";

const KIND: Record<string, string> = { PAYMENT: "Payment", REFUND: "Refund", DISPUTE: "Dispute", FEE: "Stripe fee" };
const STATUS: Record<string, string> = { COUNTED: "Counted", LATE: "Became an adjustment", SKIPPED: "Not counted", LEFT_OUT: "Left out" };

const cell = "px-space-3 py-space-2 text-body text-ink align-top";
const head = "px-space-3 py-space-2 text-left text-caption font-semibold text-slate";
const link = "inline-flex min-h-11 items-center px-space-3 text-label underline";

/**
 * The Stripe payments and refunds a month's figures are made of (spec 16), 50 a page with page links and a visible end. Shows a date, a kind,
 * amounts and a Stripe reference, and nothing about the customer. The counted lines add up to the figures above; the others say why they don't.
 */
export function RevenueLines({ month, view }: { month: string; view: RevenueLinesView }) {
  if (view.total === 0) return null;
  return (
    <section aria-labelledby="lines-heading" className="flex flex-col gap-space-3">
      <h2 id="lines-heading" className="m-0 font-display text-heading text-ink">
        The payments behind these figures
      </h2>
      <p className="m-0 text-caption text-slate">
        {view.total} {view.total === 1 ? "line" : "lines"} from Stripe. Counted lines add up to the figures above; the reference lets you find each one in Stripe.
      </p>
      <div className="overflow-x-auto rounded-lg border border-hairline bg-paper">
        <table className="w-full border-collapse">
          <caption className="sr-only">Stripe payments and refunds for this month, page {view.page} of {view.pageCount}</caption>
          <thead>
            <tr className="border-b border-hairline">
              <th scope="col" className={head}>Date (Warsaw)</th>
              <th scope="col" className={head}>Kind</th>
              <th scope="col" className={`${head} text-right`}>Amount</th>
              <th scope="col" className={`${head} text-right`}>VAT</th>
              <th scope="col" className={`${head} text-right`}>Fee</th>
              <th scope="col" className={head}>Counted?</th>
              <th scope="col" className={head}>Stripe reference</th>
            </tr>
          </thead>
          <tbody>
            {view.lines.map((l) => (
              <tr key={l.stripeId} className="border-b border-hairline last:border-b-0">
                <td className={cell}>{formatDateTime(l.occurredAt)}</td>
                <td className={cell}>{KIND[l.kind] ?? l.kind}</td>
                <td className={`${cell} text-right`}>{l.kind === "FEE" ? "" : formatMoney(l.grossCents, l.currency.toUpperCase())}</td>
                <td className={`${cell} text-right`}>{l.kind === "FEE" ? "" : formatMoney(l.vatCents, l.currency.toUpperCase())}</td>
                <td className={`${cell} text-right`}>{l.feeCents === 0 ? "" : formatMoney(l.feeCents, l.currency.toUpperCase())}</td>
                <td className={cell}>
                  {STATUS[l.status] ?? l.status}
                  {l.reason && <span className="block text-caption text-slate">{l.reason}</span>}
                </td>
                <td className={`${cell} break-all text-caption`}>{l.chargeRef ?? l.stripeId}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <nav aria-label="Pages of payments" className="flex flex-wrap items-center gap-space-3">
        {view.page > 1 ? (
          <Link href={ownerEarningsPath(month, view.page - 1)} className={link}>
            Previous
          </Link>
        ) : null}
        <span className="text-caption text-slate">
          Page {view.page} of {view.pageCount}
        </span>
        {view.page < view.pageCount ? (
          <Link href={ownerEarningsPath(month, view.page + 1)} className={link}>
            Next
          </Link>
        ) : (
          <span className="text-caption text-slate">That&apos;s the last page.</span>
        )}
      </nav>
    </section>
  );
}
