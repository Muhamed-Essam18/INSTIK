"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { SaveStatus, type SaveState } from "@/components/owner/SaveStatus";
import { Thumbnail } from "@/components/thumbnails/Thumbnail";
import { ThumbnailField } from "@/components/thumbnails/ThumbnailField";
import { thumbnailPreviewPath } from "@/lib/routes";
import { setFrameMoment } from "@/lib/thumbnails/actions";
import { defaultMoment, type ResolvedThumbnail } from "@/lib/thumbnails/rules";
import type { ThumbnailImage } from "@/lib/thumbnails/types";

// The owner's thumbnail section on the review page (spec 013, US3): the current thumbnail, an owner image, and the moment the automatic frame
// is taken at. The frame preview goes through the preview route, so no Mux address is ever in the page.

type Props = {
  videoId: string;
  title: string;
  /** What learners will see now. */
  current: ResolvedThumbnail;
  creatorImage: ThumbnailImage | null;
  ownerImage: ThumbnailImage | null;
  /** The video's length in seconds, or null while it has not been processed. */
  durationSeconds: number | null;
  /** The owner's saved moment, or null for the default. */
  moment: number | null;
  enabled?: boolean;
};

const button = "inline-flex min-h-11 items-center justify-center rounded-md border border-slate bg-paper px-space-4 text-label font-semibold text-ink disabled:opacity-60";

function whatShown(current: ResolvedThumbnail): string {
  switch (current.kind) {
    case "creator":
      return "The creator's image";
    case "owner":
      return "Your image";
    case "frame":
      return "A frame from the video";
    default:
      return "A plain card (the video has no frame yet)";
  }
}

export function OwnerThumbnailControls({ videoId, title, current, creatorImage, ownerImage, durationSeconds, moment, enabled = true }: Props) {
  const router = useRouter();
  const momentId = useId();
  const fallback = durationSeconds ? defaultMoment(durationSeconds) : 0;
  const [value, setValue] = useState(String(moment ?? fallback));
  const [savedMoment, setSavedMoment] = useState<number | null>(moment);
  const [save, setSave] = useState<SaveState>("idle");
  const [message, setMessage] = useState<string>();
  const [previewAt, setPreviewAt] = useState<{ seconds: number; nonce: number } | null>(null);

  const parsed = value.trim() === "" ? NaN : Number(value);

  const show = () => {
    setMessage(undefined);
    if (!durationSeconds || !Number.isInteger(parsed) || parsed < 0 || parsed > durationSeconds) {
      setMessage(`Pick a moment inside the video (0 to ${durationSeconds ?? 0} seconds).`);
      return;
    }
    setPreviewAt({ seconds: parsed, nonce: Date.now() });
  };

  async function persist(seconds: number | null) {
    setMessage(undefined);
    setSave("saving");
    const result = await setFrameMoment({ videoId, seconds });
    if (!result.ok) {
      setSave("error");
      setMessage(result.message);
      return;
    }
    setSave("saved");
    setSavedMoment(result.seconds);
    if (result.seconds === null) setValue(String(fallback));
    router.refresh();
  }

  return (
    <section aria-labelledby={`${momentId}-h`} className="flex flex-col gap-space-6 rounded-lg border border-hairline bg-paper p-space-6">
      <h2 id={`${momentId}-h`} className="m-0 font-display text-heading text-ink">
        Thumbnail
      </h2>

      <div className="flex items-center gap-space-3">
        <Thumbnail thumbnail={current} title={title} decorative sizes="160px" className="w-[160px] shrink-0" />
        <span className="flex flex-col gap-0.5">
          <span className="text-label font-semibold text-ink">Learners will see</span>
          <span className="text-caption text-slate">{whatShown(current)}</span>
          {creatorImage ? <span className="text-caption text-slate">The creator added their own image, which comes first.</span> : null}
        </span>
      </div>

      <ThumbnailField variant="owner" videoId={videoId} title={title} saved={ownerImage} enabled={enabled} />

      <div className="flex flex-col gap-space-3">
        <h3 className="m-0 text-label font-semibold text-ink">Frame from the video</h3>
        {durationSeconds ? (
          <>
            <p className="m-0 text-body text-slate">
              Used when there is no image. The default is {fallback} s in{savedMoment !== null ? `; your saved pick is ${savedMoment} s` : ""}.
            </p>
            <div className="flex flex-wrap items-end gap-space-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor={momentId} className="text-label text-ink">
                  Frame at (seconds, 0 to {durationSeconds})
                </label>
                <input
                  id={momentId}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={durationSeconds}
                  step={1}
                  value={value}
                  onChange={(e) => {
                    setValue(e.target.value);
                    setSave("unsaved");
                  }}
                  className="h-12 w-32 rounded-sm border border-slate bg-paper px-space-3 text-body text-ink"
                />
              </div>
              <button type="button" onClick={show} className={button}>
                Show this frame
              </button>
              <button
                type="button"
                onClick={() => (Number.isInteger(parsed) ? void persist(parsed) : setMessage("Type a whole number of seconds."))}
                disabled={save === "saving"}
                className="inline-flex min-h-11 items-center rounded-md bg-coral px-space-4 text-label font-semibold text-ink disabled:opacity-60"
              >
                Save moment
              </button>
              <button type="button" onClick={() => void persist(null)} disabled={save === "saving" || savedMoment === null} className={button}>
                Use the default
              </button>
              <SaveStatus state={save} />
            </div>
            {message ? (
              <p role="alert" className="m-0 text-label text-coral-text">
                {message}
              </p>
            ) : null}
            {previewAt ? (
              <div className="flex flex-col gap-1">
                <div className="relative aspect-video w-full max-w-[320px] overflow-hidden rounded-lg bg-cream">
                  {/* eslint-disable-next-line @next/next/no-img-element -- the preview route redirects to Mux's own image CDN */}
                  <img
                    src={`${thumbnailPreviewPath(videoId, previewAt.seconds, previewAt.nonce)}`}
                    alt={`The video at ${previewAt.seconds} seconds`}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                </div>
                <span className="text-caption text-slate">Frame at {previewAt.seconds} s</span>
              </div>
            ) : null}
          </>
        ) : (
          <p className="m-0 text-body text-slate">The frame can be picked once the video has been processed.</p>
        )}
      </div>
    </section>
  );
}
