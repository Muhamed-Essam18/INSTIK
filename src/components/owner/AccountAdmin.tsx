"use client";

import { useId, useState } from "react";
import { PauseButton } from "./PauseButton";
import { deleteAccountAsOwner } from "@/lib/privacy/actions";

const button = "inline-flex min-h-11 items-center rounded-md px-space-5 text-label font-semibold focus-visible:outline-ink";

type Props = { id: string; email: string; name: string | null; role: "LEARNER" | "CREATOR"; paused: boolean; warnings: string[]; isOwnerAccount: boolean };

/** One account for an owner: download its data, pause or resume a creator, and delete it (warnings listed for creators, typed word to confirm). */
export function AccountAdmin({ id, email, name, role, paused, warnings, isOwnerAccount }: Props) {
  const uid = useId();
  const [word, setWord] = useState("");
  const [ack, setAck] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [shown, setShown] = useState<string[]>(warnings);

  async function remove(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage(undefined);
    try {
      const result = await deleteAccountAsOwner({ targetUserId: id, confirm: word, acknowledgeWarnings: ack });
      if (result && !result.ok) {
        setMessage(result.message);
        if (result.warnings) setShown(result.warnings);
      }
    } catch (e) {
      if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
      setMessage("Something went wrong. Nothing was deleted. Please try again.");
    }
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-space-6">
      <section aria-label="Account" className="flex flex-col gap-space-2 rounded-lg border border-hairline bg-paper p-space-6">
        <h2 className="m-0 font-display text-heading text-ink">{name ?? email}</h2>
        <p className="m-0 text-body text-ink">{email}</p>
        <p className="m-0 text-label font-normal text-slate">{role === "CREATOR" ? (paused ? "Creator, paused" : "Creator") : "Learner"}{isOwnerAccount ? " · on the Instik team" : ""}</p>
        <div className="flex flex-wrap items-center gap-space-3 pt-space-2">
          <a href={`/api/privacy/export?user=${encodeURIComponent(id)}`} download className={`${button} border border-slate bg-paper text-ink no-underline hover:text-ink`}>
            Download their data
          </a>
          {role === "CREATOR" ? <PauseButton creatorId={id} name={name ?? email} paused={paused} /> : null}
        </div>
      </section>

      {isOwnerAccount ? (
        <p className="m-0 text-label font-normal text-slate">This account is on the Instik team list (OWNER_EMAILS) and can&apos;t be deleted here. Remove it from the list first.</p>
      ) : (
        <form onSubmit={remove} aria-label="Delete account" className="flex flex-col gap-space-3 rounded-lg border border-hairline bg-paper p-space-6">
          <h2 className="m-0 font-display text-heading text-ink">Delete this account</h2>
          <ul className="m-0 flex list-disc flex-col gap-space-1 pl-6 text-label font-normal text-ink">
            <li>Any subscription is cancelled first. The Stripe customer and its invoices are kept.</li>
            <li>{role === "CREATOR" ? "The account stays as an empty record so earnings and payouts keep their history. Their videos come off the site and their video files are deleted." : "Their account, hours, rhythm and saved words are removed."}</li>
            <li>This can&apos;t be undone.</li>
          </ul>
          {shown.length > 0 ? (
            <div role="note" className="flex flex-col gap-space-1 rounded-md bg-sun/40 p-space-4 text-label text-ink">
              <strong>Check before you delete</strong>
              <ul className="m-0 list-disc pl-6 font-normal">
                {shown.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
              <label className="flex min-h-11 items-center gap-space-3">
                <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="size-5" />I have read this and want to continue
              </label>
            </div>
          ) : null}
          <label htmlFor={`${uid}-w`} className="flex flex-col gap-space-1 text-label text-ink">
            Type DELETE to confirm
            <input id={`${uid}-w`} value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" className="min-h-11 rounded-sm border border-slate bg-paper px-space-3 text-body font-normal text-ink focus-visible:outline-ink" />
          </label>
          {message ? (
            <p role="alert" className="m-0 text-label text-coral-text">
              {message}
            </p>
          ) : null}
          <button type="submit" disabled={pending || word.trim().toLowerCase() !== "delete"} className={`${button} self-start bg-coral text-ink disabled:cursor-not-allowed disabled:opacity-60`}>
            {pending ? "Deleting…" : "Delete account"}
          </button>
        </form>
      )}
    </div>
  );
}
