"use client";

import { useId, useRef, useState } from "react";
import { deleteMyAccount } from "@/lib/privacy/actions";

const button = "inline-flex min-h-11 items-center rounded-md px-space-6 text-label font-semibold focus-visible:outline-ink";

type Props = {
  /** Creators and owners cannot delete themselves here; they see how to ask Instik. */
  canDelete: boolean;
  contactEmail: string;
  hasSubscription: boolean;
};

/** "Your data" on Settings (docs/design/SettingsData.dc.html): download, and delete with a typed confirmation. */
export function DataSection({ canDelete, contactEmail, hasSubscription }: Props) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [word, setWord] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  function open() {
    setWord("");
    setError(undefined);
    const d = dialog.current;
    if (d && typeof d.showModal === "function") d.showModal();
    else d?.setAttribute("open", "");
  }
  function close() {
    const d = dialog.current;
    if (d && typeof d.close === "function") d.close();
    else d?.removeAttribute("open");
    opener.current?.focus();
  }

  async function confirm(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(undefined);
    try {
      const result = await deleteMyAccount({ confirm: word });
      // On success the action redirects, so a result here is always a refusal.
      if (result && !result.ok) setError(result.message);
    } catch (e) {
      // A redirect is thrown on purpose and must be allowed through.
      if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
      setError("Something went wrong. Nothing was deleted. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby={`${id}-h`} className="flex flex-col gap-space-6 rounded-lg bg-paper p-space-6">
      <h2 id={`${id}-h`} className="m-0 font-display text-heading text-ink">
        Your data
      </h2>

      <div className="flex flex-col gap-space-2">
        <h3 className="m-0 text-body font-bold text-ink">Download your data</h3>
        <p className="m-0 text-label font-normal text-slate">
          One file with your account, hours, rhythm, saved words, settings and subscription details. It&apos;s ready in a few seconds.
        </p>
        <a href="/api/privacy/export" download className={`${button} self-start border border-slate bg-paper text-ink no-underline hover:text-ink`}>
          Download my data (.json)
        </a>
      </div>

      {canDelete ? (
        <div className="flex flex-col gap-space-3">
          <h3 className="m-0 text-body font-bold text-ink">Delete your account</h3>
          <ul className="m-0 flex list-disc flex-col gap-space-1 pl-6 text-label font-normal text-ink">
            {hasSubscription ? <li>Your subscription is cancelled first, so you won&apos;t be charged again.</li> : null}
            <li>Your account, hours, rhythm and saved words are removed.</li>
            <li>Invoices stay with our payment provider, Stripe, because the law requires it. They are no longer linked to an Instik account.</li>
            <li>This can&apos;t be undone.</li>
          </ul>
          <button ref={opener} type="button" onClick={open} className={`${button} self-start border border-slate bg-paper text-coral-text`}>
            Delete my account…
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-space-2">
          <h3 className="m-0 text-body font-bold text-ink">Close your creator account</h3>
          <p className="m-0 text-label font-normal text-slate">
            Creator accounts are closed by Instik, so your videos, earnings and payouts are settled properly. Write to us at{" "}
            <a href={`mailto:${contactEmail}`} className="underline">
              {contactEmail}
            </a>{" "}
            and we&apos;ll take care of it.
          </p>
        </div>
      )}

      <dialog
        ref={dialog}
        aria-labelledby={`${id}-t`}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        className="m-auto w-[min(92vw,460px)] rounded-lg border-0 bg-paper p-space-6 text-ink shadow-md backdrop:bg-ink/40"
      >
        <form onSubmit={confirm} className="flex flex-col gap-space-4">
          <h2 id={`${id}-t`} className="m-0 font-display text-heading text-ink">
            Delete your account?
          </h2>
          <p className="m-0 text-label font-normal text-slate">
            {hasSubscription ? "Your subscription is cancelled now and everything listed above is removed. " : "Everything listed above is removed. "}
            You can download your data first.
          </p>
          <label htmlFor={`${id}-w`} className="flex flex-col gap-space-1 text-label text-ink">
            Type DELETE to confirm
            <input
              id={`${id}-w`}
              value={word}
              onChange={(e) => setWord(e.target.value)}
              autoComplete="off"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-e` : undefined}
              className="min-h-11 rounded-sm border border-slate bg-paper px-space-3 text-body font-normal text-ink focus-visible:outline-ink"
            />
          </label>
          {error ? (
            <p id={`${id}-e`} role="alert" className="m-0 text-label text-coral-text">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-space-3">
            <button type="submit" disabled={pending || word.trim().toLowerCase() !== "delete"} className={`${button} bg-coral text-ink disabled:cursor-not-allowed disabled:opacity-60`}>
              {pending ? "Deleting…" : "Delete my account"}
            </button>
            <button type="button" onClick={close} className={`${button} border border-slate bg-paper text-ink`}>
              Keep my account
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
