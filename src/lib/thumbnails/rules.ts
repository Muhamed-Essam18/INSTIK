import { sniffImage } from "@/lib/creator/host-rules";
import { readImageSize } from "./image-info";

// What a video thumbnail may be, and which picture a video shows (spec 013). Pure: no database, no network, no storage.

export const MAX_BYTES = 2 * 1024 * 1024;
export const MIN_WIDTH = 1280;
export const MIN_HEIGHT = 720;
export const RATIO = 16 / 9;
export const RATIO_TOLERANCE = 0.01;
export const DEFAULT_MOMENT_FRACTION = 0.25;
export const NOTE_MAX = 500;

export const THUMBNAIL_MESSAGES = {
  empty: "That file is empty. Please choose a picture.",
  size: "That picture is over 2 MB. Please choose a smaller one.",
  type: "Please choose a JPEG, PNG or WebP picture.",
  unreadable: "We couldn't read that picture. Please try another file.",
  small: "That picture is too small. It needs to be at least 1280 by 720 pixels.",
  ratio: "That picture isn't 16:9. Please use a widescreen picture, like 1920 by 1080.",
} as const;

export type ThumbnailRefusal = keyof typeof THUMBNAIL_MESSAGES;

export type ThumbnailCheck =
  | { ok: true; ext: "jpg" | "png" | "webp"; contentType: "image/jpeg" | "image/png" | "image/webp"; width: number; height: number; bytes: number }
  | { ok: false; reason: ThumbnailRefusal; message: string };

const refuse = (reason: ThumbnailRefusal): ThumbnailCheck => ({ ok: false, reason, message: THUMBNAIL_MESSAGES[reason] });

/** Checks a picture on its real bytes, in a fixed order; the first check that fails is returned. The browser runs the same function. */
export function checkThumbnailImage(bytes: Uint8Array): ThumbnailCheck {
  if (bytes.length === 0) return refuse("empty");
  if (bytes.length > MAX_BYTES) return refuse("size");
  const kind = sniffImage(bytes);
  if (!kind) return refuse("type");
  const size = readImageSize(bytes);
  if (!size) return refuse("unreadable");
  if (size.width < MIN_WIDTH || size.height < MIN_HEIGHT) return refuse("small");
  if (Math.abs(size.width / size.height - RATIO) > RATIO * RATIO_TOLERANCE) return refuse("ratio");
  return { ok: true, ...kind, width: size.width, height: size.height, bytes: bytes.length };
}

/** The automatic frame moment: a quarter of the way in, never the very first second of a video longer than one second. */
export function defaultMoment(durationSeconds: number): number {
  const d = Math.floor(durationSeconds);
  if (!(d > 1)) return 0;
  return Math.min(Math.max(Math.round(d * DEFAULT_MOMENT_FRACTION), 1), Math.max(1, d - 1));
}

export type MomentCheck = { ok: true; seconds: number } | { ok: false; message: string };

export function checkMoment(value: unknown, durationSeconds: number): MomentCheck {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= durationSeconds) return { ok: true, seconds: value };
  return { ok: false, message: `Pick a moment inside the video (0 to ${durationSeconds} seconds).` };
}

/** The owner's moment when it is still inside the video, otherwise the default. */
export function effectiveMoment(moment: number | null | undefined, durationSeconds: number): number {
  if (typeof moment === "number" && Number.isInteger(moment) && moment >= 0 && moment <= durationSeconds) return moment;
  return defaultMoment(durationSeconds);
}

export type ResolveInput = {
  /** Slot CREATOR only; a waiting image is never passed in. */
  creator: { url: string } | null;
  owner: { url: string } | null;
  /** Null when the video has no usable playback id or duration yet. */
  frame: { src: string } | null;
};

export type ResolvedThumbnail = { kind: "creator" | "owner" | "frame"; src: string } | { kind: "none" };

/** The one rule every screen uses: the creator's image, then the owner's, then a frame of the video, then the calm placeholder. */
export function resolveThumbnail(input: ResolveInput): ResolvedThumbnail {
  if (input.creator) return { kind: "creator", src: input.creator.url };
  if (input.owner) return { kind: "owner", src: input.owner.url };
  if (input.frame) return { kind: "frame", src: input.frame.src };
  return { kind: "none" };
}
