"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Thumbnail } from "@/components/thumbnails/Thumbnail";
import { approveWaitingThumbnail, declineWaitingThumbnail } from "@/lib/thumbnails/actions";
import { NOTE_MAX } from "@/lib/thumbnails/rules";

// The owner's list of live videos with a waiting thumbnail (spec 013, US3): current picture beside the new one, Approve, and Decline with a
// required note. Built from the owner panel's plain components; no design file, recorded in docs/design/README.md.

export type WaitingRow = {
  videoId: string;
  title: string;
  creatorName: string;
  /** The picture learners see now (the creator's or the owner's), or null when it is a frame or the plain card. */
  currentUrl: string | null;
  waitingUrl: string;
  waitingLabel: string;
};

const button = "inline-flex min-h-11 items-center justify-center rounded-md border border-slate bg-paper px-space-4 text-label font-semibold text-ink disabled:opacity-60";

function Row({ row }: { row: WaitingRow }) {
  const router = useRouter();
  const noteId = useId();
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();

  async function run(work: () => Promise<{ ok: true } | { ok: false; message: string }>) {
    setBusy(true);
    setMessage(undefined);
    const result = await work();
    setBusy(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    router.refresh();
  }

  const decline = () => {
    if (!note.trim()) {
      setMessage("Please add a short note so the creator knows why.");
      return;
    }
    void run(() => declineWaitingThumbnail({ videoId: row.videoId, note }));
  };

  return (
    <li className="flex flex-col gap-space-4 rounded-lg border border-hairline bg-paper p-space-4">
      <p className="m-0 text-label text-ink">
        <span className="font-semibold">{row.title}</span> <span className="font-normal text-slate">· {row.creatorName}</span>
      </p>
      <div className="flex flex-wrap items-start gap-space-6">
        <figure className="m-0 flex w-[240px] max-w-full flex-col gap-1">
          <Thumbnail thumbnail={row.currentUrl ? { kind: "creator", src: row.currentUrl } : { kind: "none" }} title={`Current thumbnail of ${row.title}`} sizes="240px" />
          <figcaption className="text-caption text-slate">Learners see this now{row.currentUrl ? "" : " (a frame from the video)"}</figcaption>
        </figure>
        <figure className="m-0 flex w-[240px] max-w-full flex-col gap-1">
          <Thumbnail thumbnail={{ kind: "creator", src: row.waitingUrl }} title={`New thumbnail of ${row.title}`} sizes="240px" />
          <figcaption className="text-caption text-slate">New image · {row.waitingLabel}</figcaption>
        </figure>
      </div>

      {declining ? (
        <div className="flex flex-col gap-space-2">
          <label htmlFor={noteId} className="text-label text-ink">
            Note for the creator (required)
          </label>
          <textarea
            id={noteId}
            value={note}
            maxLength={NOTE_MAX}
            rows={3}
            onChange={(e) => setNote(e.target.value)}
            className="rounded-sm border border-slate bg-paper px-space-3 py-space-3 text-body text-ink"
          />
          <div className="flex flex-wrap gap-space-2">
            <button type="button" onClick={decline} disabled={busy} className="inline-flex min-h-11 items-center rounded-md bg-coral px-space-4 text-label font-semibold text-ink disabled:opacity-60">
              Send note and decline
            </button>
            <button type="button" onClick={() => setDeclining(false)} disabled={busy} className={button}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-space-2">
          <button
            type="button"
            onClick={() => void run(() => approveWaitingThumbnail({ videoId: row.videoId }))}
            disabled={busy}
            aria-label={`Approve the new thumbnail of ${row.title}`}
            className="inline-flex min-h-11 items-center rounded-md bg-coral px-space-4 text-label font-semibold text-ink disabled:opacity-60"
          >
            Approve
          </button>
          <button type="button" onClick={() => setDeclining(true)} disabled={busy} aria-label={`Decline the new thumbnail of ${row.title}`} className={button}>
            Decline
          </button>
        </div>
      )}
      {message ? (
        <p role="alert" className="m-0 text-label text-coral-text">
          {message}
        </p>
      ) : null}
    </li>
  );
}

export function WaitingThumbnails({ items }: { items: readonly WaitingRow[] }) {
  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-hairline bg-paper p-space-6">
        <p className="m-0 text-body-lg text-ink">Nothing waiting. Every thumbnail is up to date.</p>
      </div>
    );
  }
  return (
    <ul aria-label="Thumbnails waiting for review" className="m-0 flex list-none flex-col gap-space-4 p-0">
      {items.map((row) => (
        <Row key={row.videoId} row={row} />
      ))}
    </ul>
  );
}
