"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { switchRevenueSource } from "@/lib/earnings/actions";
import { SWITCH_CONFIRM } from "@/lib/earnings/messages";

const button = "inline-flex min-h-11 items-center justify-center rounded-md border border-slate bg-paper px-space-4 text-label text-ink disabled:opacity-60";

/**
 * Moves an open month to the other source (spec 16). Asks first, calmly, and says which figures will no longer be used. The two sources are
 * never mixed: after the switch the month has no figures until the owner fetches them from Stripe or types them in.
 */
export function SourceSwitchButton({ month, monthLabel, to }: { month: string; monthLabel: string; to: "MANUAL" | "GATEWAY" }) {
  const router = useRouter();
  const noteId = useId();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();

  async function run() {
    setPending(true);
    setMessage(undefined);
    try {
      const result = await switchRevenueSource({ month, to, confirm: true });
      if (!result.ok) setMessage(result.message);
      else setConfirming(false);
      router.refresh();
    } catch {
      setMessage("That didn't go through. Please try again.");
    }
    setPending(false);
  }

  if (!confirming) {
    return (
      <div className="flex flex-wrap items-center gap-space-3">
        <button type="button" onClick={() => setConfirming(true)} className={button}>
          {to === "MANUAL" ? "Enter by hand instead" : "Use Stripe instead"}
        </button>
        {message && (
          <span role="alert" className="text-caption text-coral-text">
            {message}
          </span>
        )}
      </div>
    );
  }
  return (
    <div className="flex max-w-[460px] flex-col gap-space-3 rounded-lg border border-hairline bg-paper p-space-4">
      <p id={noteId} className="m-0 text-body text-ink">
        {SWITCH_CONFIRM(monthLabel, to)}
      </p>
      <div className="flex flex-wrap gap-space-2">
        <button type="button" onClick={run} disabled={pending} aria-describedby={noteId} className={`${button} bg-coral font-semibold`}>
          {to === "MANUAL" ? "Switch to hand entry" : "Switch to Stripe"}
        </button>
        <button type="button" onClick={() => setConfirming(false)} className="min-h-11 px-space-3 text-label underline">
          Cancel
        </button>
      </div>
      {message && (
        <span role="alert" className="text-caption text-coral-text">
          {message}
        </span>
      )}
    </div>
  );
}
