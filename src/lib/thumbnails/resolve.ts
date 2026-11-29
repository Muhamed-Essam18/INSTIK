import { resolveSource } from "@/lib/player/source";
import { thumbnailFramePath } from "@/lib/routes";
import { effectiveMoment, resolveThumbnail, type ResolvedThumbnail } from "./rules";

// Works out the one thumbnail a video shows from its rows (spec 013). Pure, so learner reads, creator rows and owner rows share it.

export type ThumbnailRow = { slot: "CREATOR" | "OWNER" | "WAITING"; url: string };

export type ThumbnailSource = {
  id: string;
  playbackId?: string | null;
  durationSeconds?: number | null;
  thumbnailMoment?: number | null;
  thumbnailVersion?: number | null;
  thumbnails?: readonly ThumbnailRow[] | null;
};

/** Whether the video has what a frame needs: a Mux playback id (not the sample clip) and a length. */
export const hasFrame = (video: Pick<ThumbnailSource, "playbackId" | "durationSeconds">): boolean =>
  resolveSource(video.playbackId).kind === "mux" && (video.durationSeconds ?? 0) >= 1;

/**
 * The thumbnail for a video. A waiting image is dropped here as a second guard: the learner read never selects it, and this never uses it.
 * `frameSrc` is the frame address for this context: the stable path on our site for learners (the default), or a signed Mux address for
 * a creator or owner looking at a video that is not Approved yet. Pass `null` for "no frame".
 */
export function resolveForVideo(video: ThumbnailSource, frameSrc?: string | null): ResolvedThumbnail {
  const rows = video.thumbnails ?? [];
  const creator = rows.find((r) => r.slot === "CREATOR") ?? null;
  const owner = rows.find((r) => r.slot === "OWNER") ?? null;
  let frame: { src: string } | null = null;
  if (frameSrc === undefined) {
    if (hasFrame(video)) {
      const moment = effectiveMoment(video.thumbnailMoment ?? null, video.durationSeconds ?? 0);
      frame = { src: thumbnailFramePath(video.id, moment, video.thumbnailVersion ?? 0) };
    }
  } else if (frameSrc) {
    frame = { src: frameSrc };
  }
  return resolveThumbnail({ creator, owner, frame });
}
