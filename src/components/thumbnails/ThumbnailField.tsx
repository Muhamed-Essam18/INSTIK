"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Thumbnail } from "@/components/thumbnails/Thumbnail";
import type { ThumbnailImage } from "@/lib/thumbnails/types";
import { cancelWaitingThumbnail, removeCreatorThumbnail, removeOwnerThumbnail, setCreatorThumbnail, setOwnerThumbnail } from "@/lib/thumbnails/actions";
import { checkThumbnailImage, type ResolvedThumbnail } from "@/lib/thumbnails/rules";

// The creator's thumbnail controls (docs/design/CreatorUpload.dc.html and CreatorVideo.dc.html). Choosing a file checks it in the browser with
// the same rules as the server (kind messages, the old picture stays) and shows a preview; nothing is saved until the creator saves. On the
// upload screen (`deferred`) the form keeps the chosen file and saves it as soon as the draft exists; on the status page this component saves.

const MAX_PREVIEW_NAME = 40;

export type SaveState = { kind: "idle" | "saving" | "saved" | "waiting" | "failed"; message?: string };

type Props = {
  /** The owner's picture on the review page, or (default) the creator's own. */
  variant?: "creator" | "owner";
  /** The video the picture belongs to. Absent on the upload screen before the first draft save. */
  videoId?: string | null;
  /** Upload screen: report the chosen file to the form and let it do the saving. */
  deferred?: boolean;
  onChosen?: (file: File | null) => void;
  /** Deferred mode: how the form's save of the chosen file went. */
  saveState?: SaveState;
  /** The video's alternative text. */
  title?: string;
  /** What learners see now (status page). */
  shown?: ResolvedThumbnail;
  /** The creator's saved picture, and the new one waiting for review on a live video. */
  saved?: ThumbnailImage | null;
  waiting?: ThumbnailImage | null;
  /** The video is live: a new picture waits for an owner. */
  live?: boolean;
  /** An owner's note when they declined the last new picture. */
  declineNote?: string | null;
  /** Image storage is set up. */
  enabled?: boolean;
  /** An owner has paused this creator. */
  paused?: boolean;
};

type Chosen = { file: File; url: string; width: number; height: number };

const button = "inline-flex min-h-11 items-center justify-center rounded-md border border-slate bg-paper px-space-4 text-label font-semibold text-ink disabled:opacity-60";
const quiet = "inline-flex min-h-11 items-center justify-center rounded-md px-space-4 text-label font-semibold text-coral-text disabled:opacity-60";
const pill = "inline-block rounded-pill px-2.5 py-1 text-caption font-semibold text-ink";

const kb = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const shortName = (name: string) => (name.length > MAX_PREVIEW_NAME ? `${name.slice(0, MAX_PREVIEW_NAME - 1)}…` : name);

function whatShown(shown: ResolvedThumbnail | undefined): string {
  switch (shown?.kind) {
    case "creator":
      return "Your image";
    case "owner":
      return "An image from Instik";
    case "frame":
      return "A frame from your video";
    default:
      return "A plain card until your video has been processed";
  }
}

export function ThumbnailField({
  variant = "creator",
  videoId = null,
  deferred = false,
  onChosen,
  saveState,
  title = "Your video",
  shown,
  saved = null,
  waiting = null,
  live = false,
  declineNote = null,
  enabled = true,
  paused = false,
}: Props) {
  const router = useRouter();
  const owner = variant === "owner";
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string>();

  const clear = () => {
    if (chosen) URL.revokeObjectURL(chosen.url);
    setChosen(null);
    if (input.current) input.current.value = "";
    onChosen?.(null);
  };

  async function choose(file: File | undefined) {
    setError(undefined);
    setDone(undefined);
    if (!file) return;
    // The same checks as the server, on the real bytes. A refusal keeps the old picture and any earlier choice.
    const checked = checkThumbnailImage(new Uint8Array(await file.arrayBuffer()));
    if (input.current) input.current.value = "";
    if (!checked.ok) {
      setError(checked.message);
      return;
    }
    if (chosen) URL.revokeObjectURL(chosen.url);
    setChosen({ file, url: URL.createObjectURL(file), width: checked.width, height: checked.height });
    onChosen?.(file);
  }

  async function save() {
    if (!chosen || !videoId) return;
    setBusy(true);
    setError(undefined);
    const form = new FormData();
    form.set("videoId", videoId);
    form.set("image", chosen.file);
    const result = await (owner ? setOwnerThumbnail(form) : setCreatorThumbnail(form));
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone("state" in result && result.state === "waiting" ? "Saved. Your new image is waiting for review." : "Saved.");
    clear();
    router.refresh();
  }

  async function run(action: () => Promise<{ ok: true } | { ok: false; message: string }>, message: string) {
    setBusy(true);
    setError(undefined);
    const result = await action();
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(message);
    router.refresh();
  }

  const remove = () => {
    if (chosen && deferred) return clear();
    if (!videoId) return clear();
    return run(() => (owner ? removeOwnerThumbnail({ videoId }) : removeCreatorThumbnail({ videoId })), "Removed. We'll use another picture for the video.");
  };
  const takeBack = () => videoId && run(() => cancelWaitingThumbnail({ videoId }), "Your new image has been taken back.");

  const disabled = busy || paused || !enabled;
  const hasPicture = Boolean(chosen || saved || waiting);
  const status = deferred ? saveState : undefined;
  const problem = error ?? (status?.kind === "failed" ? status.message : undefined);
  const note =
    done ??
    (status?.kind === "saving"
      ? "Saving your image…"
      : status?.kind === "saved"
        ? "Your image is saved."
        : status?.kind === "waiting"
          ? "Your image is waiting for review."
          : undefined);

  return (
    <section aria-labelledby={`${inputId}-h`} className="flex flex-col gap-space-3">
      <div className="flex items-baseline gap-space-2">
        <h2 id={`${inputId}-h`} className="m-0 text-label font-semibold text-ink">
          {owner ? "Image from Instik" : "Thumbnail"}
        </h2>
        <span className="text-caption text-slate">Optional</span>
      </div>

      <div className="flex flex-wrap items-start gap-space-5">
        {videoId && !deferred && !owner ? (
          <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-space-3">
            <div className="flex items-center gap-space-3">
              <Thumbnail thumbnail={shown ?? { kind: "none" }} title={title} decorative sizes="132px" className="w-[132px] shrink-0" />
              <span className="flex flex-col gap-0.5">
                <span className="text-label font-semibold text-ink">Shown to learners</span>
                <span className="text-caption text-slate">{whatShown(shown)}</span>
              </span>
            </div>
            {waiting && (
              <div className="flex items-center gap-space-3 rounded-lg bg-cream p-space-3">
                <Thumbnail thumbnail={{ kind: "creator", src: waiting.url }} title="Your new image" decorative sizes="132px" className="w-[132px] shrink-0" />
                <span className="flex flex-col items-start gap-1.5">
                  <span className="text-label font-semibold text-ink">Your new image</span>
                  <span className={`${pill} bg-sun`}>Waiting for review</span>
                </span>
              </div>
            )}
            {(waiting || live) && (
              <p className="m-0 text-caption text-slate">Learners keep seeing the current thumbnail until Instik approves your new image.</p>
            )}
            {declineNote && (
              <p role="status" className="m-0 rounded-lg bg-cream p-space-3 text-body text-ink">
                Instik didn&apos;t use your new image: {declineNote}
              </p>
            )}
          </div>
        ) : null}

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-space-2">
          {chosen ? (
            <>
              <div className="relative aspect-video w-full max-w-[300px] overflow-hidden rounded-lg bg-cream">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of a file the creator just chose */}
                <img src={chosen.url} alt={`Preview of ${chosen.file.name}`} className="absolute inset-0 h-full w-full object-cover" />
                <span className={`${pill} absolute top-2.5 left-2.5 bg-paper`}>Preview</span>
              </div>
              <span className="text-caption text-slate">
                {shortName(chosen.file.name)} · {chosen.width}×{chosen.height} · {kb(chosen.file.size)}
              </span>
            </>
          ) : deferred && saved ? (
            <Thumbnail thumbnail={{ kind: "creator", src: saved.url }} title="Your thumbnail" className="w-full max-w-[300px]" />
          ) : null}

          <p className="m-0 text-body text-ink">
            {owner
              ? "Used when the creator has not added an image of their own. The creator's image always comes first."
              : "Show yourself or the place. Learners pick videos by the people in them, so a face works better than words."}
          </p>
          <ul className="m-0 flex list-disc flex-col gap-0.5 pl-[18px] text-caption text-slate">
            <li>16:9, at least 1280×720</li>
            <li>JPEG, PNG or WebP, up to 2 MB</li>
            <li>No large text on the image</li>
          </ul>

          <input
            ref={input}
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={disabled}
            onChange={(e) => void choose(e.target.files?.[0])}
          />
          <div className="flex flex-wrap gap-space-2">
            <label htmlFor={inputId} className={`${button} cursor-pointer ${disabled ? "opacity-60" : ""}`}>
              {hasPicture ? "Replace image" : "Choose an image"}
            </label>
            {chosen && videoId && !deferred ? (
              <>
                <button type="button" onClick={save} disabled={disabled} className="inline-flex min-h-11 items-center rounded-md bg-coral px-space-4 text-label font-semibold text-ink disabled:opacity-60">
                  {busy ? "Saving…" : "Save image"}
                </button>
                <button type="button" onClick={clear} disabled={busy} className={button}>
                  Cancel
                </button>
              </>
            ) : null}
            {chosen && deferred ? (
              <button type="button" onClick={clear} disabled={busy} className={button}>
                Cancel
              </button>
            ) : null}
            {!chosen && (saved || waiting) ? (
              <button type="button" onClick={remove} disabled={disabled} className={quiet}>
                Remove
              </button>
            ) : null}
            {!chosen && !owner && waiting && saved ? (
              <button type="button" onClick={takeBack} disabled={disabled} className={button}>
                Take back new image
              </button>
            ) : null}
          </div>

          <p className="m-0 text-caption text-slate">
            {owner ? "No image? A frame from the video is used, so it is never empty." : "No image? We'll use a frame from your video, so it's never empty."}
          </p>
          {!enabled && <p className="m-0 text-caption text-slate">Picture upload isn&apos;t set up yet. Your video will use a frame for now.</p>}
          {paused && <p className="m-0 text-caption text-slate">Your account is paused, so pictures can&apos;t be changed right now.</p>}

          {problem ? (
            <p role="alert" className="m-0 text-label text-coral-text">
              {problem}
            </p>
          ) : null}
          {note ? (
            <p role="status" className="m-0 text-label text-ink">
              {note}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
