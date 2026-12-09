"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { refreshRevenue } from "@/lib/earnings/actions";
import { MODE_LIVE, MODE_TEST_NOTICE, NOT_FETCHED, OTHER_MODE_FIGURES, REFRESHED, REFRESHED_NO_CHANGE, SOURCE_STRIPE } from "@/lib/earnings/messages";

const button = "inline-flex min-h-11 items-center justify-center rounded-md bg-coral px-space-6 text-label font-semibold text-ink disabled:opacity-60";

export type StripeRevenuePanelProps = {
  month: string;
  /** The site's Stripe mode. */
  mode: "LIVE" | "TEST";
  /** When the stored figures were fetched, already formatted in Warsaw time; null when this month has no Stripe figures yet. */
  fetchedAt: string | null;
  /** Lines that block closing (another currency). */
  skippedCount: number;
  /** Charges left out because they are not subscription payments (shown for information). */
  leftOutCount: number;
  canRefresh: boolean;
  /** Stripe figures are stored but were fetched in the other mode, so they are not shown until a refresh. */
  otherMode?: boolean;
};

/**
 * The Stripe side of an open month (spec 16): where the figures come from, which mode, when they were last fetched, and a Refresh button.
 * Viewing never calls Stripe; only this button does, through the owner action. The old figures stay on the page while it works.
 */
export function StripeRevenuePanel({ month, mode, fetchedAt, skippedCount, leftOutCount, canRefresh, otherMode = false }: StripeRevenuePanelProps) {
  const router = useRouter();
  const noteId = useId();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  async function refresh() {
    setPending(true);
    setMessage(undefined);
    try {
      const result = await refreshRevenue({ month });
      setMessage(result.ok ? { ok: true, text: result.changed ? REFRESHED : REFRESHED_NO_CHANGE } : { ok: false, text: result.message });
      router.refresh();
    } catch {
      setMessage({ ok: false, text: "That didn't go through. Please try again." });
    }
    setPending(false);
  }

  return (
    <section aria-label="Stripe figures for this month" className="flex flex-col gap-space-3 rounded-lg border border-hairline bg-paper p-space-6">
      <div className="flex flex-wrap items-center gap-space-3">
        <span className="inline-flex items-center rounded-pill bg-teal px-space-3 py-1 text-label font-semibold text-ink">{SOURCE_STRIPE}</span>
        <span className={`inline-flex items-center rounded-pill px-space-3 py-1 text-label font-semibold text-ink ${mode === "TEST" ? "bg-sun" : "bg-cream"}`}>
          {mode === "TEST" ? MODE_TEST_NOTICE : MODE_LIVE}
        </span>
      </div>
      <p id={noteId} className="m-0 text-body text-ink">
        {otherMode ? OTHER_MODE_FIGURES : fetchedAt ? `Last fetched ${fetchedAt} (Warsaw time).` : NOT_FETCHED}
      </p>
      {skippedCount > 0 && (
        <p role="note" className="m-0 text-body text-ink">
          {skippedCount} {skippedCount === 1 ? "payment is" : "payments are"} in another currency and {skippedCount === 1 ? "wasn't" : "weren't"} counted. This month can&apos;t be closed on Stripe figures until that is sorted out.
        </p>
      )}
      {leftOutCount > 0 && (
        <p className="m-0 text-caption text-slate">
          {leftOutCount} {leftOutCount === 1 ? "charge" : "charges"} that {leftOutCount === 1 ? "isn't" : "aren't"} subscription payments {leftOutCount === 1 ? "was" : "were"} left out.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-space-4">
        <button type="button" onClick={() => void refresh()} disabled={pending || !canRefresh} aria-busy={pending} aria-describedby={noteId} className={button}>
          {pending ? "Fetching from Stripe…" : fetchedAt ? "Refresh from Stripe" : "Fetch from Stripe"}
        </button>
        {message && (
          <span role={message.ok ? "status" : "alert"} className={`text-label ${message.ok ? "text-teal-text" : "text-coral-text"}`}>
            {message.text}
          </span>
        )}
      </div>
    </section>
  );
}
