import "server-only";
import { signFrameToken } from "@/lib/billing/playback";
import { resolveSource } from "@/lib/player/source";
import { effectiveMoment } from "./rules";

// The automatic frame: a single still from the video at one moment, made on demand by Mux (spec 013, research R5 and R6).

export const FRAME_WIDTH = 640;
export const FRAME_FIT = "smartcrop";
/** The frame token lives seven days; the frame address on our site is cached for a day, so it is always renewed in time. */
export const FRAME_TOKEN_SECONDS = 7 * 24 * 3600;

export type FrameVideo = {
  playbackId?: string | null;
  access: string;
  durationSeconds?: number | null;
  /** The owner's pick; null means the default moment. */
  thumbnailMoment?: number | null;
};

/**
 * The Mux frame address for a video, or null when it has no Mux playback id, no length yet, or (for a signed video) no signing key.
 * Free videos have a public playback id and need no token; every other access is signed.
 */
export function frameUrl(video: FrameVideo, now: Date = new Date()): string | null {
  const source = resolveSource(video.playbackId);
  if (source.kind !== "mux") return null;
  if (!video.durationSeconds || video.durationSeconds < 1) return null;
  const time = effectiveMoment(video.thumbnailMoment ?? null, video.durationSeconds);
  const base = `https://image.mux.com/${source.playbackId}/thumbnail.jpg`;
  const query = `time=${time}&width=${FRAME_WIDTH}&fit_mode=${FRAME_FIT}`;
  if (video.access === "free") return `${base}?${query}`;
  const token = signFrameToken(source.playbackId, { time, width: FRAME_WIDTH, fit_mode: FRAME_FIT }, FRAME_TOKEN_SECONDS, now);
  return token ? `${base}?${query}&token=${token}` : null;
}

/** The same address for an explicit second (the owner's "Show this frame" preview), clamped by the caller. */
export function frameUrlAt(video: FrameVideo, seconds: number, now: Date = new Date()): string | null {
  return frameUrl({ ...video, thumbnailMoment: seconds }, now);
}
